import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { assertCanPerform } from './authorization';
import { publishToChannel } from './channel-publishers';
import {
  refreshCloudStateFromGitHub,
  runAutomationJobsWithConfig,
} from './cloud-automation';
import { publishApprovedDraft } from './cloud-publish';
import {
  addDraftChangeRequest,
  assignDraftReviewers,
  completeGitHubAppInstall,
  createCloudSnapshot,
  createGeneratedDraft,
  getChannelDeliveryLog,
  ingestDeployEvent,
  inviteWorkspaceMember,
  prepareGitHubAppInstall,
  publishChannel,
  queueGitHubWebhookDelivery,
  recordAnalyticsEvent,
  submitDraftReview,
  subscribeToProject,
  summarizeAnalytics,
  syncCloudState,
  unsubscribeSubscriber,
  updateDraftBatch,
  updateGitHubAppOnboarding,
  updateHostedPageSettings,
  updateProjectChannelCredential,
  updateProjectChannelSettings,
  updateProjectEnvironment,
  updateProjectSetup,
  updateRepositoryConnection,
  updateViewerSession,
  updateWorkspaceMemberRole,
} from './cloud-store';
import { resolveProjectSettingsPath } from './config';
import {
  detectDeployProviderFromUrl,
  resolveDeployProvider,
} from './providers';
import { resolveGitHubServerAccessToken } from './server-github-app-auth';
import { fetchGitHubRepositories } from './server-github-repositories';
import { verifyGitHubWebhookSignature } from './server-webhooks';
import { persistCloudState } from './storage';
import type {
  CloudState,
  DeployProviderKind,
  DiscoConfig,
  DiscoFeed,
  GitHubAppOnboardingUpdate,
  HostedPageSettingsUpdate,
} from './types';
import {
  commitWriteback,
  createProjectSettingsDocument,
  ensureCleanWriteback,
  ensureWritebackBranch,
  writeProjectSettingsArtifact,
} from './writeback';

export interface DiscoCloudApiServerOptions {
  config: DiscoConfig;
  initialState: CloudState;
  seedFeed: DiscoFeed;
  repoRoot?: string;
  persistState?: (state: CloudState) => Promise<void>;
  now?: () => string;
}

export function createDiscoCloudApiServer(
  options: DiscoCloudApiServerOptions,
): Server {
  const repoRoot = options.repoRoot ?? process.cwd();
  const persistState =
    options.persistState ??
    ((state: CloudState) => persistCloudState(state, repoRoot));
  const now = options.now ?? (() => new Date().toISOString());
  let state = options.initialState;

  return createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const githubWebhookSecret = process.env.DISCO_GITHUB_WEBHOOK_SECRET;

    if (request.method === 'OPTIONS') {
      response.statusCode = 204;
      applyCorsHeaders(response);
      response.end();
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/project') {
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (request.method === 'GET' && url.pathname === '/api/jobs') {
      return sendJson(response, 200, {
        jobs: state.jobs,
        webhookDeliveries: state.webhookDeliveries,
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/viewer/session') {
      const payload = await readJson(request);
      if (!isRecord(payload)) {
        return sendJson(response, 400, {
          error: 'A valid viewer session payload is required.',
        });
      }

      state = updateViewerSession(state, {
        name: typeof payload.name === 'string' ? payload.name : undefined,
        email: typeof payload.email === 'string' ? payload.email : undefined,
        imageUrl:
          typeof payload.imageUrl === 'string' ? payload.imageUrl : undefined,
        authSubject:
          typeof payload.authSubject === 'string'
            ? payload.authSubject
            : undefined,
        role:
          typeof payload.role === 'string' && isCloudRole(payload.role)
            ? payload.role
            : undefined,
      });
      await persistState(state);
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/workspace/members'
    ) {
      const payload = await readJson(request);
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          if (!isRecord(payload)) {
            throw new Error('A valid workspace member payload is required.');
          }

          state = inviteWorkspaceMember(state, {
            name: typeof payload.name === 'string' ? payload.name : '',
            email: typeof payload.email === 'string' ? payload.email : '',
            role:
              typeof payload.role === 'string' && isCloudRole(payload.role)
                ? payload.role
                : 'viewer',
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'PATCH' &&
      url.pathname.startsWith('/api/workspace/members/')
    ) {
      const memberId = url.pathname.split('/').pop();
      const payload = await readJson(request);
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          if (!memberId || !isRecord(payload)) {
            throw new Error(
              'A valid workspace member update payload is required.',
            );
          }

          if (
            !(typeof payload.role === 'string' && isCloudRole(payload.role))
          ) {
            throw new Error('A valid workspace member role is required.');
          }

          state = updateWorkspaceMemberRole(state, memberId, payload.role);
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/webhooks/github') {
      const rawBody = await readBody(request);
      const payload = parseJsonBody(rawBody);
      if (!isRecord(payload)) {
        return sendJson(response, 400, {
          error: 'A valid GitHub webhook payload is required.',
        });
      }

      const signatureStatus = verifyGitHubWebhookSignature(
        rawBody,
        readHeaderValue(request.headers['x-hub-signature-256']),
        githubWebhookSecret,
      );
      if (signatureStatus === 'invalid') {
        return sendJson(response, 401, {
          error: 'Invalid GitHub webhook signature.',
        });
      }

      const deliveryId = resolveGitHubDeliveryId(request, payload);
      if (!deliveryId) {
        return sendJson(response, 400, {
          error: 'A GitHub delivery id is required.',
        });
      }

      const duplicate = state.webhookDeliveries.some(
        (delivery) => delivery.deliveryId === deliveryId,
      );
      const event = resolveGitHubEvent(request, payload);
      const repository = resolveGitHubRepository(payload);
      if (!duplicate) {
        state = applyGitHubWebhookStateUpdate(state, event, payload, now());
      }
      const shouldQueueJobs = shouldQueueGitHubWebhookJobs(
        state,
        event,
        repository,
      );
      state = queueGitHubWebhookDelivery(state, {
        deliveryId,
        event,
        repository,
        ref: typeof payload.ref === 'string' ? payload.ref : undefined,
        compareBaseSha:
          typeof payload.before === 'string' ? payload.before : undefined,
        compareHeadSha:
          typeof payload.after === 'string' ? payload.after : undefined,
        signatureStatus,
        receivedAt: now(),
        queueJobs: shouldQueueJobs,
        note: shouldQueueJobs
          ? undefined
          : buildGitHubWebhookDeliveryNote(state, event, repository),
      });
      await persistState(state);
      const delivery = state.webhookDeliveries.find(
        (candidate) => candidate.deliveryId === deliveryId,
      );
      return sendJson(response, 202, {
        accepted: !duplicate,
        duplicate,
        delivery,
        queuedJobs: state.jobs.filter((job) =>
          delivery?.jobIds.includes(job.id),
        ),
      });
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/projects/current/analytics'
    ) {
      return sendJson(response, 200, summarizeAnalytics(state));
    }

    if (request.method === 'POST' && url.pathname === '/api/analytics/events') {
      const payload = await readJson(request);
      if (
        !isRecord(payload) ||
        typeof payload.kind !== 'string' ||
        !isAnalyticsKind(payload.kind)
      ) {
        return sendJson(response, 400, {
          error: 'A valid analytics event kind is required.',
        });
      }

      state = recordAnalyticsEvent(state, {
        kind: payload.kind,
        channelKind:
          typeof payload.channelKind === 'string'
            ? (payload.channelKind as CloudState['project']['channels'][number]['kind'])
            : undefined,
        metadata: isRecord(payload.metadata)
          ? coerceAnalyticsMetadata(payload.metadata)
          : undefined,
        occurredAt:
          typeof payload.occurredAt === 'string'
            ? payload.occurredAt
            : undefined,
      });
      await persistState(state);
      return sendJson(response, 200, {
        analytics: summarizeAnalytics(state),
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/subscribers') {
      return sendJson(response, 200, {
        subscribers: state.project.subscribers,
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/projects/sync') {
      return handleAuthorizedMutation(
        response,
        state,
        'project.sync',
        async () => {
          const githubToken = await resolveGitHubServerAccessToken({
            installationId: state.project.githubApp.installationId,
          });
          state = githubToken
            ? await refreshCloudStateFromGitHub(state, options.config, {
                githubToken,
              })
            : syncCloudState(state, options.seedFeed);
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/projects/backfill'
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.sync',
        async () => {
          const payload = await readJson(request);
          const githubToken = await resolveGitHubServerAccessToken({
            installationId: state.project.githubApp.installationId,
          });
          if (!githubToken || state.project.repository.provider !== 'github') {
            throw new Error(
              'Connect a GitHub repository and configure GitHub server credentials before running a backfill.',
            );
          }

          const days =
            isRecord(payload) && typeof payload.days === 'number'
              ? Math.max(30, Math.min(365, Math.floor(payload.days)))
              : 180;
          const maxCount =
            isRecord(payload) && typeof payload.maxCount === 'number'
              ? Math.max(24, Math.min(500, Math.floor(payload.maxCount)))
              : 240;

          state = await refreshCloudStateFromGitHub(state, options.config, {
            githubToken,
            mode: 'backfill',
            daysOverride: days,
            maxCountOverride: maxCount,
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/projects') {
      const payload = await readJson(request);
      return handleAuthorizedMutation(
        response,
        state,
        'project.identity',
        async () => {
          if (isRecord(payload)) {
            state = {
              ...state,
              project: {
                ...state.project,
                name:
                  typeof payload.name === 'string' && payload.name.trim()
                    ? payload.name
                    : state.project.name,
                slug:
                  typeof payload.slug === 'string' && payload.slug.trim()
                    ? payload.slug
                    : state.project.slug,
              },
            };
            await persistState(state);
          }
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === `/api/projects/${state.project.id}/repository`
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          const payload = await readJson(request);
          state = updateRepositoryConnection(
            state,
            coerceRepositoryPayload(payload),
          );
          state = updateProjectSetup(state, {
            repoConnected: state.project.repository.status === 'connected',
            reviewReady: state.project.repository.status === 'connected',
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === `/api/projects/${state.project.id}/deploy`
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          const payload = await readJson(request);
          state = updateProjectEnvironment(state, coerceDeployPayload(payload));
          state = updateProjectSetup(state, {
            deployConfigured:
              state.project.environments[0]?.provider !== 'none',
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === `/api/projects/${state.project.id}/github`
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          const payload = await readJson(request);
          state = updateGitHubAppOnboarding(
            state,
            coerceGitHubAppPayload(payload),
          );
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === `/api/projects/${state.project.id}/github/install/start`
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          state = prepareGitHubAppInstall(state, {
            startedAt: now(),
          });
          await persistState(state);
          return {
            snapshot: createCloudSnapshot(state),
            installUrl: state.project.githubApp.installUrl,
          };
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname ===
        `/api/projects/${state.project.id}/github/install/callback`
    ) {
      const payload = await readJson(request);
      if (!isRecord(payload)) {
        return sendJson(response, 400, {
          error: 'A valid GitHub install callback payload is required.',
        });
      }

      state = completeGitHubAppInstall(state, {
        callbackState:
          typeof payload.state === 'string' ? payload.state : undefined,
        installationId:
          typeof payload.installationId === 'string'
            ? payload.installationId
            : typeof payload.installation_id === 'string'
              ? payload.installation_id
              : undefined,
        accountLogin:
          typeof payload.accountLogin === 'string'
            ? payload.accountLogin
            : undefined,
        accountType:
          payload.accountType === 'organization' ||
          payload.accountType === 'user'
            ? payload.accountType
            : undefined,
        completedAt:
          typeof payload.completedAt === 'string' ? payload.completedAt : now(),
      });
      await persistState(state);
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (
      request.method === 'POST' &&
      url.pathname ===
        `/api/projects/${state.project.id}/github/repositories/discover`
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          const githubToken = await resolveGitHubServerAccessToken({
            installationId: state.project.githubApp.installationId,
          });
          if (!githubToken) {
            throw new Error(
              'Configure DISCO_GITHUB_TOKEN or GitHub App server credentials before discovering repositories.',
            );
          }

          const accountLogin = state.project.githubApp.accountLogin?.trim();
          const accountType = state.project.githubApp.accountType;
          if (!accountLogin || !accountType) {
            throw new Error(
              'GitHub App onboarding must include an account login and account type before discovery can run.',
            );
          }

          const repositories = await fetchGitHubRepositories({
            accountLogin,
            accountType,
            token: githubToken,
          });
          const discoveredRepositoryNames = repositories.map(
            (repository) => repository.fullName,
          );
          const connectedRepository = repositories.find(
            (repository) =>
              repository.fullName.toLowerCase() ===
              `${state.project.repository.owner}/${state.project.repository.name}`.toLowerCase(),
          );
          state = updateGitHubAppOnboarding(state, {
            selectedRepositories:
              state.project.githubApp.repositorySelection === 'all'
                ? []
                : discoveredRepositoryNames,
            lastSyncedAt: now(),
            lastError:
              discoveredRepositoryNames.length === 0
                ? 'No repositories were returned for this GitHub App installation.'
                : '',
          });

          if (connectedRepository) {
            state = updateRepositoryConnection(state, {
              branch: connectedRepository.defaultBranch,
            });
          }

          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === `/api/projects/${state.project.id}/channels`
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          state = updateProjectSetup(state, {
            hostedConfigured: true,
            publishReady: true,
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/projects/hosted-page'
    ) {
      return handleAuthorizedMutation(
        response,
        state,
        'project.settings',
        async () => {
          const payload = await readJson(request);
          const updatedAt = now();
          const nextState = updateHostedPageSettings(
            state,
            coerceHostedSettingsPayload(payload),
          );
          const settingsDocument = createProjectSettingsDocument(
            nextState.feed,
            nextState.project,
            updatedAt,
          );
          const settingsPath = resolveProjectSettingsPath(
            options.config,
            repoRoot,
          );

          ensureCleanWriteback(repoRoot, [settingsPath]);
          ensureWritebackBranch(options.config, repoRoot);
          const writtenPath = await writeProjectSettingsArtifact(
            options.config,
            settingsDocument,
            repoRoot,
          );
          const writeback = commitWriteback(
            options.config,
            repoRoot,
            [writtenPath],
            updatedAt,
            'Update Disco hosted page settings',
          );

          state = {
            ...nextState,
            lastWriteback: writeback,
          };
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/subscribers') {
      try {
        const payload = await readJson(request);
        if (!isRecord(payload) || typeof payload.email !== 'string') {
          return sendJson(response, 400, {
            error: 'An email address is required.',
          });
        }

        const email = payload.email.trim().toLowerCase();
        if (!looksLikeEmail(email)) {
          return sendJson(response, 400, {
            error: 'Enter a valid email address.',
          });
        }

        state = subscribeToProject(
          state,
          email,
          payload.source === 'manual' ? 'manual' : 'hosted-page',
        );
        await persistState(state);
        return sendJson(response, 200, createCloudSnapshot(state));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        return sendJson(response, 400, {
          error: message,
        });
      }
    }

    if (
      request.method === 'POST' &&
      url.pathname.startsWith('/api/subscribers/') &&
      url.pathname.endsWith('/unsubscribe')
    ) {
      const [, , , subscriberId] = url.pathname.split('/');
      return handleAuthorizedMutation(
        response,
        state,
        'subscriber.manage',
        async () => {
          state = unsubscribeSubscriber(state, subscriberId);
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/jobs/run') {
      return handleAuthorizedMutation(
        response,
        state,
        'project.sync',
        async () => {
          const githubToken = await resolveGitHubServerAccessToken({
            installationId: state.project.githubApp.installationId,
          });
          state = await runAutomationJobsWithConfig(state, options.config, {
            githubToken,
            at: now(),
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/drafts/generate') {
      return handleAuthorizedMutation(
        response,
        state,
        'draft.generate',
        async () => {
          state = createGeneratedDraft(state);
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname.startsWith('/api/drafts/')) {
      const [, , , draftId, action] = url.pathname.split('/');
      if (!action && draftId) {
        return handleAuthorizedMutation(
          response,
          state,
          'draft.edit',
          async () => {
            const payload = await readJson(request);
            state = updateDraftBatch(
              state,
              draftId,
              coerceDraftUpdatePayload(payload),
              state.viewer.user.name,
            );
            await persistState(state);
            return createCloudSnapshot(state);
          },
        );
      }

      if (action === 'approve' && draftId) {
        return handleAuthorizedMutation(
          response,
          state,
          'draft.publish',
          async () => {
            const githubToken = await resolveGitHubServerAccessToken({
              installationId: state.project.githubApp.installationId,
            });
            const result = await publishApprovedDraft(
              state,
              options.config,
              draftId,
              repoRoot,
              now(),
              {
                githubToken,
              },
            );
            state = result.state;
            await persistState(state);
            return result.snapshot;
          },
        );
      }

      if (action === 'reviewers' && draftId) {
        return handleAuthorizedMutation(
          response,
          state,
          'draft.assign',
          async () => {
            const payload = await readJson(request);
            const reviewers = Array.isArray(
              (payload as Record<string, unknown>).reviewers,
            )
              ? ((payload as Record<string, unknown>).reviewers as unknown[])
                  .filter(isRecord)
                  .map((reviewer) => ({
                    reviewerId:
                      typeof reviewer.reviewerId === 'string'
                        ? reviewer.reviewerId
                        : '',
                    reviewerName:
                      typeof reviewer.reviewerName === 'string'
                        ? reviewer.reviewerName
                        : '',
                  }))
                  .filter(
                    (reviewer) => reviewer.reviewerId && reviewer.reviewerName,
                  )
              : [];
            state = assignDraftReviewers(
              state,
              draftId,
              reviewers,
              state.viewer.user.name,
            );
            await persistState(state);
            return createCloudSnapshot(state);
          },
        );
      }

      if (action === 'reviews' && draftId) {
        return handleAuthorizedMutation(
          response,
          state,
          'draft.review',
          async () => {
            const payload = await readJson(request);
            if (!isRecord(payload)) {
              throw new Error('Review payload is required.');
            }

            state = submitDraftReview(state, draftId, {
              reviewerId: state.viewer.user.id,
              reviewerName: state.viewer.user.name,
              state:
                payload.state === 'changes_requested'
                  ? 'changes_requested'
                  : 'approved',
              note: typeof payload.note === 'string' ? payload.note : undefined,
            });
            await persistState(state);
            return createCloudSnapshot(state);
          },
        );
      }

      if (action === 'change-requests' && draftId) {
        return handleAuthorizedMutation(
          response,
          state,
          'draft.review',
          async () => {
            const payload = await readJson(request);
            if (!isRecord(payload) || typeof payload.body !== 'string') {
              throw new Error('Change request body is required.');
            }

            state = addDraftChangeRequest(state, draftId, {
              author: state.viewer.user.name,
              body: payload.body,
            });
            await persistState(state);
            return createCloudSnapshot(state);
          },
        );
      }
    }

    if (
      request.method === 'POST' &&
      url.pathname.startsWith('/api/channels/') &&
      url.pathname.endsWith('/settings')
    ) {
      const [, , , channelId] = url.pathname.split('/');
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          const payload = await readJson(request);
          state = updateProjectChannelSettings(state, {
            id: channelId,
            destinationLabel:
              typeof (payload as Record<string, unknown>)?.destinationLabel ===
              'string'
                ? ((payload as Record<string, unknown>)
                    .destinationLabel as string)
                : undefined,
            publishedUrl:
              typeof (payload as Record<string, unknown>)?.publishedUrl ===
              'string'
                ? ((payload as Record<string, unknown>).publishedUrl as string)
                : undefined,
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname.startsWith('/api/channels/') &&
      url.pathname.endsWith('/credentials')
    ) {
      const [, , , channelId] = url.pathname.split('/');
      return handleAuthorizedMutation(
        response,
        state,
        'project.setup',
        async () => {
          const payload = await readJson(request);
          const clear =
            typeof (payload as Record<string, unknown>)?.clear === 'boolean'
              ? ((payload as Record<string, unknown>).clear as boolean)
              : false;
          const secretValue =
            typeof (payload as Record<string, unknown>)?.secretValue ===
            'string'
              ? ((payload as Record<string, unknown>).secretValue as string)
              : undefined;
          state = updateProjectChannelCredential(state, {
            id: channelId,
            clear,
            secretValue,
            endpointHint: clear
              ? undefined
              : secretValue
                ? 'secure credential configured'
                : undefined,
            updatedAt: now(),
            updatedBy: state.viewer.user.name,
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'GET' &&
      url.pathname.startsWith('/api/channels/') &&
      url.pathname.endsWith('/deliveries')
    ) {
      const [, , , channelId] = url.pathname.split('/');
      return sendJson(response, 200, {
        deliveries: getChannelDeliveryLog(state, channelId),
      });
    }

    if (
      request.method === 'POST' &&
      url.pathname.startsWith('/api/channels/') &&
      url.pathname.endsWith('/publish')
    ) {
      const [, , , channelId] = url.pathname.split('/');
      return handleAuthorizedMutation(
        response,
        state,
        'channel.publish',
        async () => {
          const snapshot = createCloudSnapshot(state);
          const channel = state.project.channels.find(
            (candidate) => candidate.id === channelId,
          );
          if (!channel) {
            throw new Error(`Channel ${channelId} not found.`);
          }
          const result = await publishToChannel(
            snapshot,
            channel,
            options.config,
          );
          state = publishChannel(state, channelId, now(), {
            action: 'publish',
            status: result.status,
            summary: result.summary,
            error: result.error,
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (
      request.method === 'POST' &&
      url.pathname.startsWith('/api/channels/') &&
      url.pathname.endsWith('/retry')
    ) {
      const [, , , channelId] = url.pathname.split('/');
      return handleAuthorizedMutation(
        response,
        state,
        'channel.publish',
        async () => {
          const snapshot = createCloudSnapshot(state);
          const channel = state.project.channels.find(
            (candidate) => candidate.id === channelId,
          );
          if (!channel) {
            throw new Error(`Channel ${channelId} not found.`);
          }
          const result = await publishToChannel(
            snapshot,
            channel,
            options.config,
          );
          state = publishChannel(state, channelId, now(), {
            action: 'retry',
            status: result.status,
            summary: result.summary,
            error: result.error,
          });
          await persistState(state);
          return createCloudSnapshot(state);
        },
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/deploy-events') {
      return handleAuthorizedMutation(
        response,
        state,
        'project.deploy',
        async () => {
          const payload = await readJson(request);
          const providerKind = inferDeployProviderKind(payload, options.config);
          const provider = resolveDeployProvider(providerKind);
          const events = provider.normalizeWebhookPayload
            ? await provider.normalizeWebhookPayload(payload)
            : [];

          if (events.length === 0) {
            throw new Error(
              'Deploy payload could not be normalized into a production event with a commit SHA.',
            );
          }

          for (const event of events) {
            state = ingestDeployEvent(state, {
              provider: event.provider,
              environment: event.environment,
              commitHash: event.commitHash,
              deployedAt: event.deployedAt,
              url: event.url,
            });
          }
          await persistState(state);

          return createCloudSnapshot(state);
        },
      );
    }

    return sendJson(response, 404, {
      error: 'Not found',
      path: url.pathname,
    });
  });
}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return '';
  }

  return Buffer.concat(chunks).toString('utf8');
}

async function readJson(request: IncomingMessage) {
  const rawBody = await readBody(request);
  return parseJsonBody(rawBody);
}

function sendJson(response: ServerResponse, status: number, payload: unknown) {
  response.statusCode = status;
  applyCorsHeaders(response);
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(payload));
}

async function handleAuthorizedMutation(
  response: ServerResponse,
  state: CloudState,
  capability: Parameters<typeof assertCanPerform>[1],
  run: () => Promise<unknown>,
) {
  try {
    assertCanPerform(state.viewer.membership.role, capability);
    const payload = await run();
    return sendJson(response, 200, payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const status = /cannot /i.test(message)
      ? 403
      : message.includes('not found')
        ? 404
        : 400;
    return sendJson(response, status, {
      error: message,
    });
  }
}

function applyCorsHeaders(response: ServerResponse) {
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-allow-methods', 'GET,POST,PATCH,OPTIONS');
  response.setHeader(
    'access-control-allow-headers',
    'content-type,x-github-delivery,x-github-event,x-hub-signature-256',
  );
}

function parseJsonBody(rawBody: string) {
  if (!rawBody.trim()) {
    return {};
  }

  return JSON.parse(rawBody);
}

function inferDeployProviderKind(
  payload: unknown,
  config: DiscoConfig,
): DeployProviderKind {
  if (isRecord(payload) && typeof payload.provider === 'string') {
    const provider = payload.provider.toLowerCase();
    if (
      provider === 'vercel' ||
      provider === 'render' ||
      provider === 'generic' ||
      provider === 'none'
    ) {
      return provider;
    }
  }

  if (isRecord(payload) && typeof payload.url === 'string') {
    return detectDeployProviderFromUrl(payload.url);
  }

  if (isRecord(payload) && typeof payload.type === 'string') {
    if (
      payload.type.startsWith('deployment.') ||
      payload.type.startsWith('deployment-')
    ) {
      return 'vercel';
    }

    if (payload.type.startsWith('deploy_')) {
      return 'render';
    }
  }

  return config.deploy?.provider ?? 'generic';
}

function coerceRepositoryPayload(payload: unknown) {
  if (!isRecord(payload)) {
    return {};
  }

  return {
    provider: isRepoProvider(payload.provider) ? payload.provider : undefined,
    owner: typeof payload.owner === 'string' ? payload.owner : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    branch: typeof payload.branch === 'string' ? payload.branch : undefined,
  };
}

function coerceDeployPayload(payload: unknown) {
  if (!isRecord(payload)) {
    return {};
  }

  return {
    id: typeof payload.id === 'string' ? payload.id : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    provider: isDeployProvider(payload.provider) ? payload.provider : undefined,
  };
}

function coerceGitHubAppPayload(payload: unknown): GitHubAppOnboardingUpdate {
  if (!isRecord(payload)) {
    return {};
  }

  return {
    status: isGitHubInstallStatus(payload.status) ? payload.status : undefined,
    appSlug: typeof payload.appSlug === 'string' ? payload.appSlug : undefined,
    appName: typeof payload.appName === 'string' ? payload.appName : undefined,
    installUrl:
      typeof payload.installUrl === 'string' ? payload.installUrl : undefined,
    callbackState:
      typeof payload.callbackState === 'string'
        ? payload.callbackState
        : undefined,
    installationId:
      typeof payload.installationId === 'string'
        ? payload.installationId
        : undefined,
    accountLogin:
      typeof payload.accountLogin === 'string'
        ? payload.accountLogin
        : undefined,
    accountType:
      payload.accountType === 'organization' || payload.accountType === 'user'
        ? payload.accountType
        : undefined,
    repositorySelection:
      payload.repositorySelection === 'all' ||
      payload.repositorySelection === 'selected'
        ? payload.repositorySelection
        : undefined,
    selectedRepositories: Array.isArray(payload.selectedRepositories)
      ? payload.selectedRepositories.filter(
          (value): value is string => typeof value === 'string',
        )
      : undefined,
    webhookStatus: isGitHubWebhookStatus(payload.webhookStatus)
      ? payload.webhookStatus
      : undefined,
    installStartedAt:
      typeof payload.installStartedAt === 'string'
        ? payload.installStartedAt
        : undefined,
    installedAt:
      typeof payload.installedAt === 'string' ? payload.installedAt : undefined,
    lastCallbackAt:
      typeof payload.lastCallbackAt === 'string'
        ? payload.lastCallbackAt
        : undefined,
    lastSyncedAt:
      typeof payload.lastSyncedAt === 'string'
        ? payload.lastSyncedAt
        : undefined,
    lastError:
      typeof payload.lastError === 'string' ? payload.lastError : undefined,
  };
}

function isAnalyticsKind(
  value: string,
): value is CloudState['analyticsEvents'][number]['kind'] {
  return [
    'page_view',
    'featured_link_click',
    'follow_submit',
    'subscription_success',
    'channel_publish',
    'delivery_success',
    'delivery_failure',
  ].includes(value);
}

function isCloudRole(
  value: unknown,
): value is CloudState['viewer']['membership']['role'] {
  return (
    value === 'viewer' ||
    value === 'editor' ||
    value === 'publisher' ||
    value === 'admin'
  );
}

function coerceAnalyticsMetadata(
  payload: Record<string, unknown>,
): Record<string, string | number | boolean> {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) =>
      ['string', 'number', 'boolean'].includes(typeof value),
    ) as Array<[string, string | number | boolean]>,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function looksLikeEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function resolveGitHubDeliveryId(
  request: IncomingMessage,
  payload: Record<string, unknown>,
) {
  const headerValue = readHeaderValue(request.headers['x-github-delivery']);
  if (typeof headerValue === 'string' && headerValue.trim()) {
    return headerValue;
  }

  return typeof payload.deliveryId === 'string'
    ? payload.deliveryId
    : undefined;
}

function resolveGitHubEvent(
  request: IncomingMessage,
  payload: Record<string, unknown>,
) {
  const headerValue = readHeaderValue(request.headers['x-github-event']);
  if (typeof headerValue === 'string' && headerValue.trim()) {
    return headerValue;
  }

  return typeof payload.event === 'string' ? payload.event : 'push';
}

function resolveGitHubRepository(payload: Record<string, unknown>) {
  if (
    isRecord(payload.repository) &&
    typeof payload.repository.full_name === 'string'
  ) {
    return payload.repository.full_name;
  }

  return typeof payload.repository === 'string'
    ? payload.repository
    : undefined;
}

function applyGitHubWebhookStateUpdate(
  state: CloudState,
  event: string,
  payload: Record<string, unknown>,
  receivedAt: string,
) {
  if (
    state.project.repository.provider !== 'github' ||
    (event !== 'installation' && event !== 'installation_repositories')
  ) {
    return state;
  }

  const installation = isRecord(payload.installation)
    ? payload.installation
    : undefined;
  const account =
    installation && isRecord(installation.account)
      ? installation.account
      : undefined;
  const accountType = normalizeGitHubAccountType(account?.type);
  const repositorySelection =
    installation?.repository_selection === 'all' ? 'all' : 'selected';
  const action =
    typeof payload.action === 'string' ? payload.action : undefined;
  const installationId =
    typeof installation?.id === 'number'
      ? String(installation.id)
      : typeof installation?.id === 'string'
        ? installation.id
        : undefined;

  if (event === 'installation' && action === 'deleted') {
    return updateGitHubAppOnboarding(state, {
      status: 'ready-to-install',
      installationId: '',
      selectedRepositories: [],
      webhookStatus: 'missing',
      lastSyncedAt: receivedAt,
      lastError: 'GitHub App installation was removed from this account.',
    });
  }

  const repositories =
    repositorySelection === 'all'
      ? []
      : event === 'installation_repositories'
        ? reconcileGitHubSelectedRepositories(
            state.project.githubApp.selectedRepositories,
            payload,
          )
        : extractGitHubRepositories(payload);

  return updateGitHubAppOnboarding(state, {
    status: 'installed',
    installationId,
    accountLogin:
      typeof account?.login === 'string' ? account.login : undefined,
    accountType,
    repositorySelection,
    selectedRepositories: repositories,
    webhookStatus: 'ready',
    lastSyncedAt: receivedAt,
    lastError: '',
  });
}

function shouldQueueGitHubWebhookJobs(
  state: CloudState,
  event: string,
  repository: string | undefined,
) {
  if (event !== 'push' || state.project.repository.provider !== 'github') {
    return false;
  }

  const connectedRepository =
    `${state.project.repository.owner}/${state.project.repository.name}`.toLowerCase();
  return repository?.toLowerCase() === connectedRepository;
}

function buildGitHubWebhookDeliveryNote(
  state: CloudState,
  event: string,
  repository: string | undefined,
) {
  if (event === 'installation' || event === 'installation_repositories') {
    return 'Updated GitHub App onboarding state from the installation webhook.';
  }

  if (event === 'push' && state.project.repository.provider === 'github') {
    return repository
      ? `Ignored push webhook for ${repository} because it does not match the connected Disco project repository.`
      : 'Ignored push webhook because the payload did not include a repository name.';
  }

  return 'No automation is configured for this event yet.';
}

function extractGitHubRepositories(payload: Record<string, unknown>) {
  if (!Array.isArray(payload.repositories)) {
    return [];
  }

  return payload.repositories
    .filter(isRecord)
    .map((repository) =>
      typeof repository.full_name === 'string' ? repository.full_name : '',
    )
    .filter(Boolean);
}

function reconcileGitHubSelectedRepositories(
  currentRepositories: string[],
  payload: Record<string, unknown>,
) {
  const nextRepositories = new Set(currentRepositories);
  const repositoriesAdded = Array.isArray(payload.repositories_added)
    ? payload.repositories_added
    : [];
  const repositoriesRemoved = Array.isArray(payload.repositories_removed)
    ? payload.repositories_removed
    : [];

  for (const repository of repositoriesAdded) {
    if (isRecord(repository) && typeof repository.full_name === 'string') {
      nextRepositories.add(repository.full_name);
    }
  }

  for (const repository of repositoriesRemoved) {
    if (isRecord(repository) && typeof repository.full_name === 'string') {
      nextRepositories.delete(repository.full_name);
    }
  }

  return [...nextRepositories];
}

function normalizeGitHubAccountType(value: unknown) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.toLowerCase();
  return normalized === 'organization' || normalized === 'user'
    ? normalized
    : undefined;
}

function readHeaderValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isRepoProvider(
  value: unknown,
): value is CloudState['project']['repository']['provider'] {
  return value === 'github' || value === 'gitlab' || value === 'local';
}

function isDeployProvider(
  value: unknown,
): value is CloudState['project']['environments'][number]['provider'] {
  return (
    value === 'vercel' ||
    value === 'render' ||
    value === 'generic' ||
    value === 'none'
  );
}

function isGitHubInstallStatus(
  value: unknown,
): value is NonNullable<GitHubAppOnboardingUpdate['status']> {
  return (
    value === 'not-configured' ||
    value === 'ready-to-install' ||
    value === 'installing' ||
    value === 'installed' ||
    value === 'attention'
  );
}

function isGitHubWebhookStatus(
  value: unknown,
): value is NonNullable<GitHubAppOnboardingUpdate['webhookStatus']> {
  return value === 'unknown' || value === 'ready' || value === 'missing';
}

function coerceHostedSettingsPayload(
  payload: unknown,
): HostedPageSettingsUpdate {
  if (!isRecord(payload)) {
    return {};
  }

  return {
    customDomain:
      typeof payload.customDomain === 'string'
        ? payload.customDomain
        : undefined,
    subdomain:
      typeof payload.subdomain === 'string' ? payload.subdomain : undefined,
    hero: isRecord(payload.hero)
      ? {
          eyebrow:
            typeof payload.hero.eyebrow === 'string'
              ? payload.hero.eyebrow
              : undefined,
          title:
            typeof payload.hero.title === 'string'
              ? payload.hero.title
              : undefined,
          summary:
            typeof payload.hero.summary === 'string'
              ? payload.hero.summary
              : undefined,
        }
      : undefined,
    branding: isRecord(payload.branding)
      ? {
          logoUrl:
            typeof payload.branding.logoUrl === 'string'
              ? payload.branding.logoUrl
              : undefined,
          logoAlt:
            typeof payload.branding.logoAlt === 'string'
              ? payload.branding.logoAlt
              : undefined,
          wordmark:
            typeof payload.branding.wordmark === 'string'
              ? payload.branding.wordmark
              : undefined,
          nameTreatment:
            payload.branding.nameTreatment === 'product-name' ||
            payload.branding.nameTreatment === 'wordmark' ||
            payload.branding.nameTreatment === 'logo-lockup'
              ? payload.branding.nameTreatment
              : undefined,
        }
      : undefined,
    theme: isRecord(payload.theme)
      ? {
          accentTone:
            payload.theme.accentTone === 'cyan' ||
            payload.theme.accentTone === 'lime' ||
            payload.theme.accentTone === 'peach' ||
            payload.theme.accentTone === 'rose'
              ? payload.theme.accentTone
              : undefined,
          surfaceTone:
            payload.theme.surfaceTone === 'glass' ||
            payload.theme.surfaceTone === 'ink'
              ? payload.theme.surfaceTone
              : undefined,
          density:
            payload.theme.density === 'airy' ||
            payload.theme.density === 'compact'
              ? payload.theme.density
              : undefined,
        }
      : undefined,
    content: isRecord(payload.content)
      ? {
          aboutTitle:
            typeof payload.content.aboutTitle === 'string'
              ? payload.content.aboutTitle
              : undefined,
          aboutBody:
            typeof payload.content.aboutBody === 'string'
              ? payload.content.aboutBody
              : undefined,
          featuredLinks: Array.isArray(payload.content.featuredLinks)
            ? payload.content.featuredLinks
                .filter(isRecord)
                .map((link) => ({
                  label: typeof link.label === 'string' ? link.label : '',
                  url: typeof link.url === 'string' ? link.url : '',
                }))
                .filter((link) => link.label.trim() && link.url.trim())
                .slice(0, 3)
            : undefined,
          follow: isRecord(payload.content.follow)
            ? {
                enabled:
                  typeof payload.content.follow.enabled === 'boolean'
                    ? payload.content.follow.enabled
                    : undefined,
                label:
                  typeof payload.content.follow.label === 'string'
                    ? payload.content.follow.label
                    : undefined,
                url:
                  typeof payload.content.follow.url === 'string'
                    ? payload.content.follow.url
                    : undefined,
                text:
                  typeof payload.content.follow.text === 'string'
                    ? payload.content.follow.text
                    : undefined,
                confirmationMode:
                  payload.content.follow.confirmationMode === 'none' ||
                  payload.content.follow.confirmationMode === 'email'
                    ? payload.content.follow.confirmationMode
                    : undefined,
                emailDigestDefault:
                  typeof payload.content.follow.emailDigestDefault === 'boolean'
                    ? payload.content.follow.emailDigestDefault
                    : undefined,
                placeholder:
                  typeof payload.content.follow.placeholder === 'string'
                    ? payload.content.follow.placeholder
                    : undefined,
              }
            : undefined,
        }
      : undefined,
  };
}

function coerceDraftUpdatePayload(payload: unknown) {
  if (!isRecord(payload)) {
    return {};
  }

  return {
    title: typeof payload.title === 'string' ? payload.title : undefined,
    entries: Array.isArray(payload.entries)
      ? payload.entries
          .filter(isRecord)
          .map((entry) => ({
            id: typeof entry.id === 'string' ? entry.id : '',
            title: typeof entry.title === 'string' ? entry.title : undefined,
            summary:
              typeof entry.summary === 'string' ? entry.summary : undefined,
          }))
          .filter((entry) => entry.id)
      : undefined,
  };
}

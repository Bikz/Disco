import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import path from 'node:path';
import { assertCanPerform } from '../../src/core/authorization';
import { publishApprovedDraft } from '../../src/core/cloud-publish';
import {
  type CloudSnapshot,
  createCloudSnapshot,
  updateHostedPageSettings,
} from '../../src/core/cloud-store';
import {
  DEFAULT_CONFIG,
  resolveProjectSettingsPath,
} from '../../src/core/config';
import {
  canPublishChannelKind,
  canUseAutomation,
  canUseWidget,
  validateHostedSettingsForPlan,
} from '../../src/core/entitlements';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from '../../src/core/output';
import { resolveGitHubServerAccessToken } from '../../src/core/server-github-app-auth';
import { fetchGitHubRepositories } from '../../src/core/server-github-repositories';
import { commitGitHubWriteback } from '../../src/core/server-github-writeback';
import { verifyGitHubWebhookSignature } from '../../src/core/server-webhooks';
import type {
  CloudState,
  DraftBatchUpdate,
  HostedPageSettingsUpdate,
} from '../../src/core/types';
import { createProjectSettingsDocument } from '../../src/core/writeback';
import {
  buildPublishedFeed,
  hasValidInternalWorkerSecret,
  resolveScopedProjectAccess,
} from '../../src/server/api-security';
import {
  createGitHubLogoutResponse,
  createGitHubOAuthCallbackResponse,
  createGitHubOAuthStartResponse,
} from '../../src/server/auth/github-oauth';
import { resolveHostedSession } from '../../src/server/auth/session';
import {
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  parseStripeWebhookEvent,
  resolvePlanFromPriceId,
  verifyStripeWebhookSignature,
} from '../../src/server/billing/stripe';
import {
  buildChannelCredentialLabel,
  encryptChannelCredential,
  requiresSecureChannelCredential,
  resolveChannelCredentialKind,
  summarizeChannelCredentialEndpoint,
  validateChannelCredential,
} from '../../src/server/channel-credentials';
import {
  convexMutation,
  convexQuery,
  convexRefs,
  createServerConvexClient,
} from '../../src/server/convex';
import { readDiscoServerEnv } from '../../src/server/env';
import { verifyHostedDomain } from '../../src/server/hosting/domains';
import {
  badRequest,
  html,
  json,
  notFound,
  unauthorized,
  withCors,
} from '../../src/server/http';
import { createRequestId, logError, logInfo } from '../../src/server/logging';
import {
  captureServerError,
  emitMetric,
  initializeObservability,
  withObservedOperation,
} from '../../src/server/observability';
import {
  buildWidgetLoaderScript,
  syncPublicArtifacts,
} from '../../src/server/public-artifacts';
import { buildRuntimeDiscoConfig } from '../../src/server/runtime-config';
import {
  maybeServeStaticAsset,
  serveDashboardShell,
  shouldServeDashboardShell,
} from '../../src/server/static-app';

const env = readDiscoServerEnv();
const convex = createServerConvexClient(env.convexUrl);
const MAX_REQUEST_BODY_BYTES = 1024 * 1024;
initializeObservability({
  serviceName: 'disco-api',
  environment: env.nodeEnv,
  sentryDsn: env.sentryDsn,
  otlpEndpoint: env.otelExporterOtlpEndpoint,
});

const port = Number(process.env.PORT ?? 8787);
const server = createServer(async (request, response) => {
  const startedAt = Date.now();
  const requestId = createRequestId();
  const url = new URL(
    request.url ?? '/',
    env.baseUrl || `http://localhost:${port}`,
  );

  if (request.method === 'OPTIONS') {
    const preflight = withCors(new Response(null, { status: 204 }));
    await writeWebResponse(response, preflight);
    return;
  }

  try {
    const body =
      request.method === 'GET' || request.method === 'HEAD'
        ? undefined
        : await readIncomingBody(request);
    const webRequest = new Request(url, {
      method: request.method,
      headers: request.headers as HeadersInit,
      body,
    });
    const webResponse = await withObservedOperation(
      'http.request',
      {
        request_id: requestId,
        route: url.pathname,
        method: request.method,
      },
      () => routeRequest(webRequest, url, requestId),
    );
    const responseWithCors = withCors(webResponse);
    logInfo('Handled API request.', {
      request_id: requestId,
      route: url.pathname,
      method: request.method,
      status: responseWithCors.status,
      duration_ms: Date.now() - startedAt,
    });
    emitMetric('http.request', 1, {
      request_id: requestId,
      route: url.pathname,
      method: request.method,
      status: responseWithCors.status,
    });
    await writeWebResponse(response, responseWithCors);
  } catch (error) {
    if (error instanceof RouteError) {
      emitMetric('http.request.error', 1, {
        request_id: requestId,
        route: url.pathname,
        method: request.method,
        status: error.status,
      });
      await writeWebResponse(
        response,
        withCors(json({ error: error.message }, { status: error.status })),
      );
      return;
    }
    captureServerError(error, {
      request_id: requestId,
      route: url.pathname,
      method: request.method,
    });
    logError('Disco API request failed.', error, {
      request_id: requestId,
      route: url.pathname,
      method: request.method,
      duration_ms: Date.now() - startedAt,
    });
    await writeWebResponse(
      response,
      withCors(
        json(
          { error: error instanceof Error ? error.message : 'Server error.' },
          { status: 500 },
        ),
      ),
    );
  }
});

server.listen(port, () => {
  console.log(`Disco API listening on http://localhost:${port}`);
});

async function routeRequest(request: Request, url: URL, requestId: string) {
  if (request.method === 'GET' && url.pathname === '/api/health') {
    return json({ ok: true, requestId });
  }

  if (request.method === 'GET' && url.pathname === '/api/auth/github/start') {
    const workspaceSlug = url.searchParams.get('workspaceSlug')?.trim();
    const projectSlug = url.searchParams.get('projectSlug') ?? undefined;
    const returnTo = url.searchParams.get('returnTo') ?? undefined;
    if (!workspaceSlug) {
      return badRequest(
        'GitHub sign-in requires a Disco workspace scope to continue.',
      );
    }
    return createGitHubOAuthStartResponse({
      env,
      workspaceSlug,
      projectSlug,
      returnTo,
    });
  }

  if (
    request.method === 'GET' &&
    url.pathname === '/api/auth/github/callback'
  ) {
    return createGitHubOAuthCallbackResponse({
      client: convex,
      env,
      request,
    });
  }

  if (
    (request.method === 'POST' || request.method === 'GET') &&
    url.pathname === '/api/auth/logout'
  ) {
    return createGitHubLogoutResponse({
      client: convex,
      env,
      request,
    });
  }

  if (request.method === 'GET' && url.pathname === '/api/me') {
    const session = await resolveHostedSession({
      client: convex,
      request,
      env,
    });
    if (!session) {
      return unauthorized('Sign in with GitHub to access Disco Cloud.');
    }

    return json({
      authenticated: true,
      session,
    });
  }

  if (request.method === 'GET' && url.pathname === '/api/project') {
    const session = await requireSession(request);
    const snapshot = await getScopedSnapshotOrThrow(session);
    return json(snapshot);
  }

  if (
    request.method === 'GET' &&
    url.pathname === '/api/github/installations'
  ) {
    const session = await requireSession(request);
    const installations = await convexQuery(
      convex,
      convexRefs.listGitHubInstallations,
      {
        workspaceSlug: session.workspaceSlug,
      },
    );
    return json({ installations });
  }

  if (
    request.method === 'POST' &&
    url.pathname === '/api/github/install/start'
  ) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.setup');
    const installUrl = new URL(
      'https://github.com/apps/disco-cloud/installations/new',
    );
    installUrl.searchParams.set('state', session.workspaceSlug);
    return json({ installUrl: installUrl.toString() });
  }

  if (request.method === 'POST' && url.pathname === '/api/webhooks/github') {
    const deliveryId = request.headers.get('x-github-delivery');
    const event = request.headers.get('x-github-event') ?? 'push';
    if (!deliveryId) {
      return badRequest('A GitHub delivery id is required.');
    }

    const rawPayload = await request.text();
    const signatureStatus = verifyGitHubWebhookSignature(
      rawPayload,
      request.headers.get('x-hub-signature-256') ?? undefined,
      env.githubWebhookSecret,
    );
    if (signatureStatus === 'invalid') {
      emitMetric('webhook.github.invalid_signature', 1, {
        request_id: requestId,
        delivery_id: deliveryId,
      });
      return unauthorized('GitHub webhook signature verification failed.');
    }

    const existing = await convexQuery(convex, convexRefs.getWebhookDelivery, {
      provider: 'github',
      deliveryId,
    });
    if (existing) {
      await convexMutation(convex, convexRefs.recordWebhookDelivery, {
        provider: 'github',
        workspaceId:
          typeof existing.workspaceId === 'string'
            ? existing.workspaceId
            : undefined,
        projectId:
          typeof existing.projectId === 'string'
            ? existing.projectId
            : undefined,
        deliveryId,
        event,
        repository:
          typeof existing.repository === 'string'
            ? existing.repository
            : undefined,
        ref: typeof existing.ref === 'string' ? existing.ref : undefined,
        compareBaseSha:
          typeof existing.compareBaseSha === 'string'
            ? existing.compareBaseSha
            : undefined,
        compareHeadSha:
          typeof existing.compareHeadSha === 'string'
            ? existing.compareHeadSha
            : undefined,
        receivedAt: new Date().toISOString(),
        status: 'duplicate',
        signatureStatus,
        jobIds: Array.isArray(existing.jobIds)
          ? existing.jobIds.filter(
              (value): value is string => typeof value === 'string',
            )
          : [],
        note: 'Duplicate GitHub delivery ignored.',
      });
      return json(
        {
          accepted: true,
          duplicate: true,
          delivery: existing,
          queuedJobs: [],
        },
        { status: 202 },
      );
    }

    const parsed = rawPayload.length > 0 ? JSON.parse(rawPayload) : {};
    const wrapped = isWrappedGitHubWebhookPayload(parsed) ? parsed : null;
    const payload = wrapped?.payload ?? parsed;
    const repository =
      resolveGitHubRepositoryFullName(payload) ?? wrapped?.repository;
    const workspaceSlug = wrapped?.workspaceSlug;
    const projectSlug = wrapped?.projectSlug;
    const compareBaseSha = resolveGitHubCompareBaseSha(payload);
    const compareHeadSha = resolveGitHubCompareHeadSha(payload);

    const queuedJobs: Array<{ jobId: string }> = [];
    let skippedAutomationReason: string | undefined;
    if (workspaceSlug) {
      const scopedSnapshot = projectSlug
        ? await convexQuery(convex, convexRefs.getScopedSnapshot, {
            workspaceSlug,
            projectSlug,
          })
        : null;
      if (
        (event === 'installation' || event === 'installation_repositories') &&
        payload &&
        typeof payload === 'object'
      ) {
        const installation = extractGitHubInstallationDetails(payload);
        if (installation) {
          const token = await resolveGitHubServerAccessToken({
            installationId: installation.installationId,
          });
          const repositories = token
            ? await fetchGitHubRepositories({
                accountLogin: installation.accountLogin,
                accountType: installation.accountType,
                installationId: installation.installationId,
                token,
              })
            : [];
          await convexMutation(convex, convexRefs.saveGitHubInstallation, {
            workspaceSlug,
            projectSlug,
            installationId: installation.installationId,
            accountLogin: installation.accountLogin,
            accountType: installation.accountType,
            repositorySelection: installation.repositorySelection,
            repositories,
          });
        }
      }

      if (projectSlug && event === 'push' && scopedSnapshot) {
        if (!canUseAutomation(scopedSnapshot.project.workspace.plan)) {
          skippedAutomationReason =
            'Automatic GitHub webhook processing is available on Growth and Enterprise plans.';
        } else {
          queuedJobs.push(
            await convexMutation(convex, convexRefs.enqueueJob, {
              workspaceSlug,
              projectSlug,
              kind: 'sync-project',
              payload: {
                event,
                repository,
                compareBaseSha,
                compareHeadSha,
              },
              deliveryId,
            }),
          );
          queuedJobs.push(
            await convexMutation(convex, convexRefs.enqueueJob, {
              workspaceSlug,
              projectSlug,
              kind: 'generate-draft',
              payload: {
                event,
              },
              deliveryId: `${deliveryId}:draft`,
            }),
          );
        }
      }
    }

    await convexMutation(convex, convexRefs.recordWebhookDelivery, {
      provider: 'github',
      deliveryId,
      event,
      repository,
      ref: resolveGitHubRef(payload) ?? wrapped?.ref,
      compareBaseSha,
      compareHeadSha,
      receivedAt: new Date().toISOString(),
      status: queuedJobs.length > 0 ? 'queued' : 'received',
      signatureStatus,
      jobIds: queuedJobs.map((job) => job.jobId),
      note:
        queuedJobs.length > 0
          ? `Queued ${queuedJobs.length} worker job${queuedJobs.length === 1 ? '' : 's'}.`
          : skippedAutomationReason
            ? skippedAutomationReason
            : 'Stored webhook delivery without an attached Disco project scope.',
    });

    return json(
      {
        accepted: true,
        duplicate: false,
        queuedJobs,
      },
      { status: 202 },
    );
  }

  if (request.method === 'POST' && url.pathname === '/api/webhooks/stripe') {
    if (!env.stripeWebhookSecret) {
      return badRequest('Stripe webhook handling is not configured.');
    }

    const payload = await request.text();
    try {
      verifyStripeWebhookSignature({
        payload,
        signatureHeader: request.headers.get('stripe-signature'),
        webhookSecret: env.stripeWebhookSecret,
      });
    } catch (error) {
      emitMetric('webhook.stripe.invalid_signature', 1, {
        request_id: requestId,
      });
      throw error;
    }

    const event = parseStripeWebhookEvent(payload);
    const object = event.data.object;
    const workspaceSlug = resolveStripeWorkspaceSlug(object);
    const kind = mapStripeEventKind(event.type);

    await convexMutation(convex, convexRefs.recordBillingEvent, {
      externalEventId: event.id,
      kind,
      status: 'received',
      occurredAt: new Date(event.created * 1000).toISOString(),
    });

    if (workspaceSlug) {
      const priceId = resolveStripePriceId(object);
      if (priceId) {
        await convexMutation(convex, convexRefs.saveBillingState, {
          workspaceSlug,
          customerId: resolveStripeCustomerId(object) ?? '',
          subscriptionId: resolveStripeSubscriptionId(object),
          priceId,
          status: resolveStripeStatus(object),
          plan: resolvePlanFromPriceId(priceId, {
            starter: env.stripePriceIdStarter,
            growth: env.stripePriceIdGrowth,
            enterprise: env.stripePriceIdEnterprise,
          }),
        });
      }
    }

    await convexMutation(convex, convexRefs.recordBillingEvent, {
      externalEventId: event.id,
      kind,
      status: 'processed',
      occurredAt: new Date(event.created * 1000).toISOString(),
      processedAt: new Date().toISOString(),
    });
    emitMetric('billing.stripe.webhook.processed', 1, {
      request_id: requestId,
      stripe_event_type: event.type,
      workspace_slug: workspaceSlug,
    });

    return json({ accepted: true }, { status: 202 });
  }

  if (
    request.method === 'POST' &&
    url.pathname === '/api/internal/jobs/claim'
  ) {
    requireInternalWorker(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workerId?: string;
    };
    const job = await convexMutation(convex, convexRefs.claimJob, {
      workerId: payload.workerId ?? `worker_${requestId}`,
    });
    return json({ job });
  }

  const heartbeatMatch = url.pathname.match(
    /^\/api\/internal\/jobs\/([^/]+)\/heartbeat$/u,
  );
  if (request.method === 'POST' && heartbeatMatch) {
    requireInternalWorker(request);
    const payload = (await request.json()) as { workerId: string };
    return json(
      await convexMutation(convex, convexRefs.heartbeatJob, {
        jobId: heartbeatMatch[1] ?? '',
        workerId: payload.workerId,
      }),
    );
  }

  const completeMatch = url.pathname.match(
    /^\/api\/internal\/jobs\/([^/]+)\/complete$/u,
  );
  if (request.method === 'POST' && completeMatch) {
    requireInternalWorker(request);
    const payload = (await request.json()) as {
      workerId: string;
      result?: Record<string, unknown>;
    };
    return json(
      await convexMutation(convex, convexRefs.completeJob, {
        jobId: completeMatch[1] ?? '',
        workerId: payload.workerId,
        result: payload.result,
      }),
    );
  }

  const failMatch = url.pathname.match(
    /^\/api\/internal\/jobs\/([^/]+)\/fail$/u,
  );
  if (request.method === 'POST' && failMatch) {
    requireInternalWorker(request);
    const payload = (await request.json()) as {
      workerId: string;
      error: string;
    };
    return json(
      await convexMutation(convex, convexRefs.failJob, {
        jobId: failMatch[1] ?? '',
        workerId: payload.workerId,
        error: payload.error,
      }),
    );
  }

  const projectMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)$/u,
  );
  if (request.method === 'GET' && projectMatch) {
    const session = await requireSession(request);
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      decodeURIComponent(projectMatch[1] ?? ''),
      decodeURIComponent(projectMatch[2] ?? ''),
    );
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return notFound('Project not found.');
    }
    return json(snapshot);
  }

  const syncMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)\/sync$/u,
  );
  if (request.method === 'POST' && syncMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.sync');
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      decodeURIComponent(syncMatch[1] ?? ''),
      decodeURIComponent(syncMatch[2] ?? ''),
    );
    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'sync-project',
    });
    return json({ queued: true, job }, { status: 202 });
  }

  if (request.method === 'POST' && url.pathname === '/api/projects/sync') {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.sync');
    if (!session.projectSlug) {
      throw new RouteError(400, 'Sync requires an active Disco project scope.');
    }

    await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug: session.workspaceSlug,
      projectSlug: session.projectSlug,
      kind: 'sync-project',
    });

    return json(await getScopedSnapshotOrThrow(session), { status: 202 });
  }

  const generateMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)\/drafts\/generate$/u,
  );
  if (request.method === 'POST' && generateMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'draft.generate');
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      decodeURIComponent(generateMatch[1] ?? ''),
      decodeURIComponent(generateMatch[2] ?? ''),
    );
    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'generate-draft',
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const backfillMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)\/backfill$/u,
  );
  if (request.method === 'POST' && backfillMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.sync');
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      decodeURIComponent(backfillMatch[1] ?? ''),
      decodeURIComponent(backfillMatch[2] ?? ''),
    );
    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'backfill-project',
    });
    return json({ queued: true, job }, { status: 202 });
  }

  if (request.method === 'POST' && url.pathname === '/api/projects/backfill') {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.sync');
    if (!session.projectSlug) {
      throw new RouteError(
        400,
        'Backfill requires an active Disco project scope.',
      );
    }
    const snapshot = await getScopedSnapshotOrThrow(session);
    if (!canUseAutomation(snapshot.project.workspace.plan)) {
      throw new RouteError(
        403,
        'Historical backfill is available on Disco Growth and Enterprise plans.',
      );
    }

    await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug: session.workspaceSlug,
      projectSlug: session.projectSlug,
      kind: 'backfill-project',
    });

    return json(snapshot, { status: 202 });
  }

  if (
    request.method === 'POST' &&
    url.pathname === '/api/projects/hosted-page'
  ) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.settings');
    const snapshot = await getScopedSnapshotOrThrow(session);
    const payload = (await request
      .json()
      .catch(() => ({}))) as HostedPageSettingsUpdate;
    validateHostedSettingsForPlan(snapshot.project.workspace.plan, payload);

    const nextState = updateHostedPageSettings(
      snapshotToState(snapshot),
      payload,
    );
    const updatedAt = new Date().toISOString();
    let nextSnapshot = createCloudSnapshot(
      {
        ...nextState,
        metadata: {
          ...nextState.metadata,
        },
      },
      snapshot.auth,
    );

    if (snapshot.project.repository.provider === 'github') {
      const installationId = snapshot.project.githubApp.installationId;
      if (!installationId) {
        throw new RouteError(
          400,
          'GitHub App installation is required before saving hosted settings.',
        );
      }
      const githubToken = await resolveGitHubServerAccessToken({
        installationId,
      });
      if (!githubToken) {
        throw new RouteError(
          400,
          'A GitHub installation token could not be created for hosted settings writeback.',
        );
      }

      const config = buildRuntimeDiscoConfig(nextSnapshot, {
        baseUrl: env.baseUrl,
      });
      const settingsDocument = createProjectSettingsDocument(
        nextSnapshot.feed,
        nextSnapshot.project,
        updatedAt,
      );
      const settingsPath = resolveProjectSettingsPath(config, process.cwd());
      const writeback = await commitGitHubWriteback({
        repository: {
          owner: nextSnapshot.project.repository.owner,
          name: nextSnapshot.project.repository.name,
          baseBranch: nextSnapshot.project.repository.branch,
          branch:
            config.review?.writebackBranch ??
            DEFAULT_CONFIG.review?.writebackBranch ??
            'disco/published-changelog',
          repositoryUrl: config.repo?.repositoryUrl,
        },
        files: [
          {
            path: path.relative(process.cwd(), settingsPath),
            content: JSON.stringify(settingsDocument, null, 2),
          },
        ],
        publishedAt: updatedAt,
        token: githubToken,
        fetchImpl: fetch,
        strategy:
          config.review?.writebackStrategy ??
          DEFAULT_CONFIG.review?.writebackStrategy,
        commitMessage: 'Update Disco hosted page settings',
      });
      nextSnapshot = {
        ...nextSnapshot,
        writeback,
      };
    }

    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: nextSnapshot,
    });
    await syncPublicArtifacts(convex, nextSnapshot, env.baseUrl);
    return json(nextSnapshot);
  }

  if (
    request.method === 'POST' &&
    url.pathname === '/api/projects/hosted-page/verify'
  ) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.settings');
    const snapshot = await getScopedSnapshotOrThrow(session);
    const hostedChannel = snapshot.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const customDomain = hostedChannel?.customDomain?.trim();
    if (!customDomain) {
      throw new RouteError(
        400,
        'Add a custom domain before verifying hosted DNS.',
      );
    }

    const expectedTargetHost =
      env.hostedDomainTarget ?? new URL(env.baseUrl).hostname;
    const verification = await verifyHostedDomain(
      customDomain,
      expectedTargetHost,
    );
    const nextState = updateHostedPageSettings(snapshotToState(snapshot), {
      domainStatus: verification.status,
    });
    const nextSnapshot = createCloudSnapshot(
      {
        ...nextState,
        metadata: {
          ...nextState.metadata,
        },
      },
      snapshot.auth,
    );

    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: nextSnapshot,
    });
    await syncPublicArtifacts(convex, nextSnapshot, env.baseUrl);
    emitMetric('hosted.domain_verification', 1, {
      request_id: requestId,
      workspace_slug: snapshot.viewer.workspace.slug,
      project_slug: snapshot.project.slug,
      domain_status: verification.status,
    });
    return json(nextSnapshot);
  }

  const repoDiscoverMatch = url.pathname.match(
    /^\/api\/projects\/([^/]+)\/github\/repositories\/discover$/u,
  );
  if (request.method === 'POST' && repoDiscoverMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.setup');
    const snapshot = await getScopedSnapshotOrThrow(session);
    const projectId = decodeURIComponent(repoDiscoverMatch[1] ?? '');
    if (snapshot.project.id !== projectId) {
      throw new RouteError(404, 'Project not found for the current session.');
    }

    const installationId = snapshot.project.githubApp.installationId;
    if (!installationId) {
      throw new RouteError(
        400,
        'Install the Disco GitHub App before discovering repositories.',
      );
    }

    const token = await resolveGitHubServerAccessToken({ installationId });
    if (!token) {
      throw new RouteError(
        400,
        'A GitHub installation token could not be created for this workspace.',
      );
    }

    const repositories = await fetchGitHubRepositories({
      accountLogin: snapshot.project.githubApp.accountLogin ?? '',
      accountType: snapshot.project.githubApp.accountType ?? 'organization',
      installationId,
      token,
    });
    await convexMutation(convex, convexRefs.saveGitHubInstallation, {
      workspaceSlug: snapshot.viewer.workspace.slug,
      projectSlug: snapshot.project.slug,
      installationId,
      accountLogin: snapshot.project.githubApp.accountLogin ?? '',
      accountType: snapshot.project.githubApp.accountType ?? 'organization',
      repositorySelection:
        snapshot.project.githubApp.repositorySelection ?? 'selected',
      repositories,
    });

    return json(await getScopedSnapshotOrThrow(session));
  }

  const draftMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)$/u);
  if ((request.method === 'PATCH' || request.method === 'POST') && draftMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'draft.edit');
    const payload = (await request
      .json()
      .catch(() => ({}))) as DraftBatchUpdate & {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest(
        'Draft editing requires a scoped workspace and project.',
      );
    }

    return json(
      await convexMutation(convex, convexRefs.updateDraft, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(draftMatch[1] ?? ''),
        updates: payload,
      }),
    );
  }

  const reviewersMatch = url.pathname.match(
    /^\/api\/drafts\/([^/]+)\/reviewers$/u,
  );
  if (request.method === 'POST' && reviewersMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'draft.assign');
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
      reviewers?: Array<{ reviewerId: string; reviewerName: string }>;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest(
        'Reviewer assignment requires a scoped workspace and project.',
      );
    }

    return json(
      await convexMutation(convex, convexRefs.assignReviewers, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(reviewersMatch[1] ?? ''),
        reviewers: payload.reviewers ?? [],
      }),
    );
  }

  const reviewsMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)\/reviews$/u);
  if (request.method === 'POST' && reviewsMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'draft.review');
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
      reviewerId?: string;
      reviewerName?: string;
      state?: 'approved' | 'changes_requested';
      note?: string;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Review submission requires a scoped project.');
    }

    return json(
      await convexMutation(convex, convexRefs.submitReview, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(reviewsMatch[1] ?? ''),
        reviewerId: payload.reviewerId ?? session.userId,
        reviewerName: payload.reviewerName ?? session.user.name,
        state: payload.state ?? 'approved',
        note: payload.note,
      }),
    );
  }

  const approveMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)\/approve$/u);
  if (request.method === 'POST' && approveMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'draft.publish');
    const snapshot = await getScopedSnapshotOrThrow(session);
    const draftId = decodeURIComponent(approveMatch[1] ?? '');
    const draft = snapshot.project.drafts.find(
      (candidate) => candidate.id === draftId,
    );
    if (!draft) {
      throw new RouteError(404, 'Draft not found.');
    }

    let githubToken: string | undefined;
    if (snapshot.project.repository.provider === 'github') {
      const installationId = snapshot.project.githubApp.installationId;
      if (!installationId) {
        throw new RouteError(
          400,
          'GitHub App installation is required before publishing Disco artifacts.',
        );
      }
      githubToken = await resolveGitHubServerAccessToken({ installationId });
      if (!githubToken) {
        throw new RouteError(
          400,
          'A GitHub installation token could not be created for this publish.',
        );
      }
    }

    const publishedAt = new Date().toISOString();
    const result = await publishApprovedDraft(
      snapshotToState(snapshot),
      buildRuntimeDiscoConfig(snapshot, {
        baseUrl: env.baseUrl,
      }),
      draftId,
      process.cwd(),
      publishedAt,
      {
        githubToken,
        fetchImpl: fetch,
      },
    );
    const nextSnapshot = createCloudSnapshot(result.state, snapshot.auth);
    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: nextSnapshot,
    });
    await syncPublicArtifacts(convex, nextSnapshot, env.baseUrl);
    return json(nextSnapshot);
  }

  const publishMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)\/publish$/u);
  if (request.method === 'POST' && publishMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'draft.publish');
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Draft publishing requires a scoped project.');
    }

    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'publish-draft',
      payload: {
        draftId: decodeURIComponent(publishMatch[1] ?? ''),
      },
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const channelCredentialMatch = url.pathname.match(
    /^\/api\/channels\/([^/]+)\/credentials$/u,
  );
  if (request.method === 'POST' && channelCredentialMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'project.setup');
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
      secretValue?: string;
      clear?: boolean;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Channel credentials require a scoped project.');
    }

    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    const channelId = decodeURIComponent(channelCredentialMatch[1] ?? '');
    const channel = snapshot?.project.channels.find(
      (candidate) => candidate.id === channelId,
    );
    if (!snapshot || !channel) {
      throw new RouteError(404, 'Channel not found.');
    }
    if (!requiresSecureChannelCredential(channel.kind)) {
      throw new RouteError(
        400,
        `${channel.label} does not use a secure credential in this runtime.`,
      );
    }

    const updatedAt = new Date().toISOString();
    if (payload.clear) {
      return json(
        await convexMutation(convex, convexRefs.upsertChannelCredential, {
          workspaceSlug,
          projectSlug,
          channelId,
          channelKind: channel.kind,
          credentialKind: resolveChannelCredentialKind(channel.kind),
          clear: true,
          updatedAt,
          updatedByLabel: session.user.name,
          status: 'missing',
        }),
      );
    }

    const validatedSecret = validateChannelCredential(
      channel.kind,
      payload.secretValue ?? '',
    );
    const endpointHint = summarizeChannelCredentialEndpoint(
      channel.kind,
      validatedSecret,
    );
    return json(
      await convexMutation(convex, convexRefs.upsertChannelCredential, {
        workspaceSlug,
        projectSlug,
        channelId,
        channelKind: channel.kind,
        credentialKind: resolveChannelCredentialKind(channel.kind),
        encryptedValue: encryptChannelCredential(
          validatedSecret,
          env.channelCredentialsSecret ?? env.sessionSecret,
        ),
        endpointHint,
        credentialLabel: buildChannelCredentialLabel(channel.kind),
        updatedAt,
        updatedByLabel: session.user.name,
        status: 'configured',
      }),
    );
  }

  const channelPublishMatch = url.pathname.match(
    /^\/api\/channels\/([^/]+)\/publish$/u,
  );
  if (request.method === 'POST' && channelPublishMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'channel.publish');
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Channel publishing requires a scoped project.');
    }
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    const channel = snapshot?.project.channels.find(
      (candidate) =>
        candidate.id === decodeURIComponent(channelPublishMatch[1] ?? ''),
    );
    if (!snapshot || !channel) {
      throw new RouteError(404, 'Channel not found.');
    }
    if (!canPublishChannelKind(snapshot.project.workspace.plan, channel.kind)) {
      throw new RouteError(
        403,
        `${channel.label} is not available on the ${snapshot.project.workspace.plan} plan.`,
      );
    }

    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'deliver-channel',
      payload: {
        channelId: decodeURIComponent(channelPublishMatch[1] ?? ''),
        action: 'publish',
      },
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const channelRetryMatch = url.pathname.match(
    /^\/api\/channels\/([^/]+)\/retry$/u,
  );
  if (request.method === 'POST' && channelRetryMatch) {
    const session = await requireSession(request);
    assertCanPerform(session.role, 'channel.publish');
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const { workspaceSlug, projectSlug } = requireScopedProject(
      session,
      payload.workspaceSlug,
      payload.projectSlug,
    );
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Channel retry requires a scoped project.');
    }
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    const channel = snapshot?.project.channels.find(
      (candidate) =>
        candidate.id === decodeURIComponent(channelRetryMatch[1] ?? ''),
    );
    if (!snapshot || !channel) {
      throw new RouteError(404, 'Channel not found.');
    }
    if (!canPublishChannelKind(snapshot.project.workspace.plan, channel.kind)) {
      throw new RouteError(
        403,
        `${channel.label} is not available on the ${snapshot.project.workspace.plan} plan.`,
      );
    }

    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'deliver-channel',
      payload: {
        channelId: decodeURIComponent(channelRetryMatch[1] ?? ''),
        action: 'retry',
      },
    });
    return json({ queued: true, job }, { status: 202 });
  }

  if (request.method === 'POST' && url.pathname === '/api/billing/checkout') {
    const session = await requireWorkspaceAdmin(request);
    const payload = (await request.json().catch(() => ({}))) as {
      plan?: 'starter' | 'growth' | 'enterprise';
    };
    const plan = payload.plan ?? 'growth';
    const priceId = resolvePlanPriceId(plan);
    if (!env.stripeSecretKey || !priceId) {
      return badRequest('Stripe billing is not configured.');
    }

    const billing = await convexQuery(convex, convexRefs.getWorkspaceBilling, {
      workspaceSlug: session.workspaceSlug,
    });
    const url = await createStripeCheckoutSession({
      secretKey: env.stripeSecretKey,
      priceId,
      plan,
      workspaceSlug: session.workspaceSlug,
      customerEmail: session.user.email,
      existingCustomerId: billing?.customerId,
      baseUrl: env.baseUrl,
    });
    return json({ url }, { status: 200 });
  }

  if (request.method === 'POST' && url.pathname === '/api/billing/portal') {
    const session = await requireWorkspaceAdmin(request);
    if (!env.stripeSecretKey) {
      return badRequest('Stripe billing is not configured.');
    }

    const billing = await convexQuery(convex, convexRefs.getWorkspaceBilling, {
      workspaceSlug: session.workspaceSlug,
    });
    if (!billing?.customerId) {
      return badRequest('No Stripe customer is connected to this workspace.');
    }

    const url = await createStripeBillingPortalSession({
      secretKey: env.stripeSecretKey,
      customerId: billing.customerId,
      baseUrl: env.baseUrl,
      workspaceSlug: session.workspaceSlug,
    });
    return json({ url }, { status: 200 });
  }

  const host = request.headers.get('host')?.split(':')[0];
  if (request.method === 'GET' && url.pathname === '/' && host) {
    const resolved = await convexQuery(convex, convexRefs.resolvePublicHost, {
      host,
    });
    if (resolved) {
      const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
        workspaceSlug: resolved.workspaceSlug,
        projectSlug: resolved.projectSlug,
      });
      if (snapshot) {
        const publishedFeed = buildPublishedFeed(snapshot);
        const hostedChannel = snapshot.project.channels.find(
          (channel) => channel.kind === 'hosted-page',
        );
        const hosted = buildHostedSurfaceModel(
          publishedFeed,
          undefined,
          hostedChannel,
        );
        return html(
          renderHostedHtml(
            publishedFeed,
            hosted.hero.title,
            hosted.hero.summary,
            `/public/${resolved.workspaceSlug}/${resolved.projectSlug}/feed.json`,
          ),
        );
      }
    }
  }

  const changelogMatch = url.pathname.match(/^\/changelog\/([^/]+)\/([^/]+)$/u);
  if (request.method === 'GET' && changelogMatch) {
    const workspaceSlug = decodeURIComponent(changelogMatch[1] ?? '');
    const projectSlug = decodeURIComponent(changelogMatch[2] ?? '');
    const artifact = await convexQuery(convex, convexRefs.getPublicArtifact, {
      workspaceSlug,
      projectSlug,
      artifactKind: 'page',
    });
    if (!artifact) {
      return html('<h1>Not found</h1>', { status: 404 });
    }
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return html('<h1>Not found</h1>', { status: 404 });
    }

    const publishedFeed = buildPublishedFeed(snapshot);
    const hostedChannel = snapshot.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const hosted = buildHostedSurfaceModel(
      publishedFeed,
      undefined,
      hostedChannel,
    );

    return html(
      renderHostedHtml(
        publishedFeed,
        hosted.hero.title,
        hosted.hero.summary,
        `/public/${workspaceSlug}/${projectSlug}/feed.json`,
      ),
    );
  }

  const feedMatch = url.pathname.match(
    /^\/public\/([^/]+)\/([^/]+)\/feed\.json$/u,
  );
  if (request.method === 'GET' && feedMatch) {
    const workspaceSlug = decodeURIComponent(feedMatch[1] ?? '');
    const projectSlug = decodeURIComponent(feedMatch[2] ?? '');
    const artifact = await convexQuery(convex, convexRefs.getPublicArtifact, {
      workspaceSlug,
      projectSlug,
      artifactKind: 'feed',
    });
    if (!artifact) {
      return notFound('Feed not found.');
    }
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return notFound('Feed not found.');
    }
    return json(buildPublishedFeed(snapshot), {
      headers: { 'cache-control': 'public, max-age=60, s-maxage=300' },
    });
  }

  const widgetMatch = url.pathname.match(
    /^\/public\/([^/]+)\/([^/]+)\/widget\.json$/u,
  );
  if (request.method === 'GET' && widgetMatch) {
    const workspaceSlug = decodeURIComponent(widgetMatch[1] ?? '');
    const projectSlug = decodeURIComponent(widgetMatch[2] ?? '');
    const artifact = await convexQuery(convex, convexRefs.getPublicArtifact, {
      workspaceSlug,
      projectSlug,
      artifactKind: 'widget',
    });
    if (!artifact) {
      return notFound('Widget data not found.');
    }
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return notFound('Widget data not found.');
    }
    if (!canUseWidget(snapshot.project.workspace.plan)) {
      return notFound(
        'The Disco widget is available on Growth and Enterprise plans.',
      );
    }
    const widget = buildWidgetSurfaceModel(buildPublishedFeed(snapshot));
    return json(widget, {
      headers: { 'cache-control': 'public, max-age=60, s-maxage=300' },
    });
  }

  if (request.method === 'GET' && url.pathname === '/widget.js') {
    return new Response(buildWidgetLoaderScript(env.baseUrl), {
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    });
  }

  if (request.method === 'GET') {
    const assetResponse = await maybeServeStaticAsset(url.pathname);
    if (assetResponse) {
      return assetResponse;
    }

    if (shouldServeDashboardShell(url.pathname)) {
      return serveDashboardShell();
    }
  }

  return notFound();
}

async function requireSession(request: Request) {
  const session = await resolveHostedSession({ client: convex, request, env });
  if (!session) {
    throw new RouteError(401, 'Hosted sign-in is required.');
  }
  return session;
}

async function requireWorkspaceAdmin(request: Request) {
  const session = await requireSession(request);
  if (session.role !== 'admin') {
    throw new RouteError(
      403,
      'Only Disco workspace admins can manage billing.',
    );
  }
  return session;
}

async function getScopedSnapshotOrThrow(session: {
  workspaceSlug: string;
  projectSlug?: string;
}) {
  if (!session.projectSlug) {
    throw new RouteError(400, 'This action requires an active Disco project.');
  }
  const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
    workspaceSlug: session.workspaceSlug,
    projectSlug: session.projectSlug,
  });
  if (!snapshot) {
    throw new RouteError(404, 'Disco project snapshot not found.');
  }
  return snapshot;
}

function snapshotToState(snapshot: CloudSnapshot): CloudState {
  return {
    feed: snapshot.feed,
    project: snapshot.project,
    viewer: snapshot.viewer,
    approvedEntries: snapshot.approvedEntries,
    webhookDeliveries: snapshot.webhookDeliveries,
    jobs: snapshot.jobs,
    analyticsEvents: [],
    lastWriteback: snapshot.writeback,
    metadata: {
      stateVersion: snapshot.metadata?.stateVersion ?? 1,
      lastPublishAt:
        snapshot.metadata?.lastPublishAt ??
        snapshot.writeback?.publishedAt ??
        snapshot.feed.project.publishedAt,
      lastGitHubSyncAt: snapshot.metadata?.lastGitHubSyncAt,
      lastGitHubSyncHeadSha: snapshot.metadata?.lastGitHubSyncHeadSha,
    },
  };
}

class RouteError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function renderHostedHtml(
  feed: CloudState['feed'],
  title: string,
  summary: string,
  feedUrl: string,
) {
  const entriesMarkup =
    feed.entries.length > 0
      ? feed.entries
          .slice(0, 20)
          .map(
            (entry) => `<article class="entry">
        <div class="entry__meta">${escapeHtml(entry.dayTitle ?? entry.shippedAt.slice(0, 10))}</div>
        <h2>${escapeHtml(entry.title)}</h2>
        <p>${escapeHtml(entry.summary)}</p>
      </article>`,
          )
          .join('\n')
      : '<div class="card"><strong>No published updates yet.</strong><p>This changelog will populate after the first approved Disco publish.</p></div>';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} · ${escapeHtml(feed.project.name)}</title>
    <meta name="description" content="${escapeHtml(summary)}" />
    <style>
      body { font-family: ui-sans-serif, system-ui, sans-serif; background: #08141b; color: #f5fbff; margin: 0; padding: 48px 24px; }
      main { max-width: 820px; margin: 0 auto; }
      a { color: #7fe7ff; }
      .eyebrow { text-transform: uppercase; letter-spacing: 0.12em; font-size: 12px; opacity: 0.7; }
      .card { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.08); border-radius: 20px; padding: 24px; margin-top: 24px; }
      .entries { display: grid; gap: 16px; margin-top: 24px; }
      .entry { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 18px; padding: 20px; }
      .entry__meta { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.7; margin-bottom: 8px; }
      h2 { margin: 0 0 10px; font-size: 20px; }
      p { line-height: 1.6; }
    </style>
  </head>
  <body>
    <main>
      <div class="eyebrow">Disco hosted changelog</div>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(summary)}</p>
      <div class="card">
        <strong>Public feed</strong>
        <p><a href="${feedUrl}">${feedUrl}</a></p>
      </div>
      <section class="entries">${entriesMarkup}</section>
    </main>
  </body>
</html>`;
}

function requireScopedProject(
  session: {
    workspaceSlug: string;
    projectSlug?: string;
  },
  workspaceSlug?: string,
  projectSlug?: string,
) {
  try {
    return resolveScopedProjectAccess(session, workspaceSlug, projectSlug);
  } catch (error) {
    throw new RouteError(
      403,
      error instanceof Error
        ? error.message
        : 'This Disco session cannot access that workspace.',
    );
  }
}

function requireInternalWorker(request: Request) {
  const expected =
    env.internalApiSecret ??
    (env.nodeEnv === 'production' ? undefined : env.sessionSecret);
  if (!expected) {
    throw new RouteError(
      503,
      'Internal Disco worker authentication is not configured.',
    );
  }
  if (!hasValidInternalWorkerSecret(request, expected)) {
    throw new RouteError(401, 'Internal Disco worker authentication failed.');
  }
}

function isWrappedGitHubWebhookPayload(value: unknown): value is {
  workspaceSlug?: string;
  projectSlug?: string;
  repository?: string;
  ref?: string;
  payload?: Record<string, unknown>;
} {
  return Boolean(value && typeof value === 'object' && 'payload' in value);
}

function resolveGitHubRepositoryFullName(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const repository = (payload as { repository?: { full_name?: string } })
    .repository;
  return typeof repository?.full_name === 'string'
    ? repository.full_name
    : undefined;
}

function resolveGitHubRef(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const ref = (payload as { ref?: string }).ref;
  return typeof ref === 'string' ? ref : undefined;
}

function resolveGitHubCompareBaseSha(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const before = (payload as { before?: string }).before;
  return typeof before === 'string' ? before : undefined;
}

function resolveGitHubCompareHeadSha(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const after = (payload as { after?: string }).after;
  return typeof after === 'string' ? after : undefined;
}

function extractGitHubInstallationDetails(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const installation = (
    payload as {
      installation?: {
        id?: number | string;
        account?: { login?: string; type?: string };
        repository_selection?: 'selected' | 'all';
      };
    }
  ).installation;
  const accountLogin = installation?.account?.login;
  const accountType = installation?.account?.type;
  const installationId =
    typeof installation?.id === 'number' || typeof installation?.id === 'string'
      ? String(installation.id)
      : undefined;

  if (
    !installationId ||
    typeof accountLogin !== 'string' ||
    (accountType !== 'User' && accountType !== 'Organization')
  ) {
    return undefined;
  }

  return {
    installationId,
    accountLogin,
    accountType:
      accountType === 'Organization'
        ? ('organization' as const)
        : ('user' as const),
    repositorySelection: installation?.repository_selection ?? 'selected',
  };
}

function resolvePlanPriceId(plan: 'starter' | 'growth' | 'enterprise') {
  if (plan === 'enterprise') {
    return env.stripePriceIdEnterprise;
  }
  if (plan === 'growth') {
    return env.stripePriceIdGrowth;
  }
  return env.stripePriceIdStarter;
}

function resolveStripeWorkspaceSlug(object: Record<string, unknown>) {
  const metadata = readStripeMetadata(object);
  return metadata.workspaceSlug;
}

function resolveStripePriceId(object: Record<string, unknown>) {
  const metadata = readStripeMetadata(object);
  if (metadata.priceId) {
    return metadata.priceId;
  }

  const items = ((
    object.items as { data?: Array<Record<string, unknown>> } | undefined
  )?.data ?? []) as Array<Record<string, unknown>>;
  const price = items[0]?.price as { id?: string } | undefined;
  return price?.id;
}

function resolveStripeCustomerId(object: Record<string, unknown>) {
  const customer = object.customer;
  return typeof customer === 'string' ? customer : undefined;
}

function resolveStripeSubscriptionId(object: Record<string, unknown>) {
  const subscription = object.subscription ?? object.id;
  return typeof subscription === 'string' ? subscription : undefined;
}

function resolveStripeStatus(object: Record<string, unknown>) {
  const status = object.status;
  return typeof status === 'string' ? status : 'active';
}

function mapStripeEventKind(eventType: string) {
  switch (eventType) {
    case 'checkout.session.completed':
      return 'checkout_completed' as const;
    case 'customer.updated':
      return 'customer_updated' as const;
    case 'customer.subscription.created':
      return 'subscription_created' as const;
    case 'customer.subscription.updated':
      return 'subscription_updated' as const;
    case 'customer.subscription.deleted':
      return 'subscription_deleted' as const;
    case 'invoice.paid':
      return 'invoice_paid' as const;
    default:
      return 'invoice_payment_failed' as const;
  }
}

function readStripeMetadata(object: Record<string, unknown>) {
  const metadata =
    (object.metadata as Record<string, unknown> | undefined) ?? {};
  return {
    workspaceSlug:
      typeof metadata.workspaceSlug === 'string'
        ? metadata.workspaceSlug
        : undefined,
    priceId:
      typeof metadata.priceId === 'string' ? metadata.priceId : undefined,
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function readIncomingBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.byteLength;
    if (totalBytes > MAX_REQUEST_BODY_BYTES) {
      throw new RouteError(
        413,
        'Request body exceeds the maximum size Disco accepts.',
      );
    }
    chunks.push(buffer);
  }

  if (chunks.length === 0) {
    return undefined;
  }

  return Buffer.concat(chunks);
}

async function writeWebResponse(
  response: ServerResponse,
  webResponse: Response,
) {
  response.statusCode = webResponse.status;
  const setCookies = webResponse.headers.getSetCookie?.();
  if (Array.isArray(setCookies) && setCookies.length > 0) {
    response.setHeader('set-cookie', setCookies);
  }
  webResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie' && Array.isArray(setCookies)) {
      return;
    }
    response.setHeader(key, value);
  });
  const body = await webResponse.arrayBuffer();
  response.end(Buffer.from(body));
}

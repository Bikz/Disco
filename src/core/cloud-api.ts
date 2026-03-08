import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { publishApprovedDraft } from './cloud-publish';
import {
  createCloudSnapshot,
  createGeneratedDraft,
  ingestDeployEvent,
  publishChannel,
  subscribeToProject,
  syncCloudState,
  updateDraftBatch,
  updateHostedPageSettings,
} from './cloud-store';
import { resolveProjectSettingsPath } from './config';
import {
  detectDeployProviderFromUrl,
  resolveDeployProvider,
} from './providers';
import { persistCloudState } from './storage';
import type {
  CloudState,
  DeployProviderKind,
  DiscoConfig,
  DiscoFeed,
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

    if (request.method === 'OPTIONS') {
      response.statusCode = 204;
      applyCorsHeaders(response);
      response.end();
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/project') {
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (request.method === 'POST' && url.pathname === '/api/projects/sync') {
      state = syncCloudState(state, options.seedFeed);
      await persistState(state);
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/projects/hosted-page'
    ) {
      try {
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
        return sendJson(response, 200, createCloudSnapshot(state));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        return sendJson(response, 400, {
          error: message,
        });
      }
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

    if (request.method === 'POST' && url.pathname === '/api/drafts/generate') {
      state = createGeneratedDraft(state);
      await persistState(state);
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (request.method === 'POST' && url.pathname.startsWith('/api/drafts/')) {
      const [, , , draftId, action] = url.pathname.split('/');
      if (!action && draftId) {
        try {
          const payload = await readJson(request);
          state = updateDraftBatch(
            state,
            draftId,
            coerceDraftUpdatePayload(payload),
          );
          await persistState(state);
          return sendJson(response, 200, createCloudSnapshot(state));
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown error';
          const status = message.includes('not found') ? 404 : 400;
          return sendJson(response, status, {
            error: message,
          });
        }
      }

      if (action === 'approve' && draftId) {
        try {
          const result = await publishApprovedDraft(
            state,
            options.config,
            draftId,
            repoRoot,
            now(),
          );
          state = result.state;
          await persistState(state);
          return sendJson(response, 200, result.snapshot);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown error';
          const status = message.includes('not found') ? 404 : 400;
          return sendJson(response, status, {
            error: message,
          });
        }
      }
    }

    if (
      request.method === 'POST' &&
      url.pathname.startsWith('/api/channels/') &&
      url.pathname.endsWith('/publish')
    ) {
      const [, , , channelId] = url.pathname.split('/');
      try {
        state = publishChannel(state, channelId, now());
        await persistState(state);
        return sendJson(response, 200, createCloudSnapshot(state));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        const status = message.includes('not found') ? 404 : 400;
        return sendJson(response, status, {
          error: message,
        });
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/deploy-events') {
      const payload = await readJson(request);
      const providerKind = inferDeployProviderKind(payload, options.config);
      const provider = resolveDeployProvider(providerKind);
      const events = provider.normalizeWebhookPayload
        ? await provider.normalizeWebhookPayload(payload)
        : [];

      if (events.length === 0) {
        return sendJson(response, 400, {
          error:
            'Deploy payload could not be normalized into a production event with a commit SHA.',
        });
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

      return sendJson(response, 200, createCloudSnapshot(state));
    }

    return sendJson(response, 404, {
      error: 'Not found',
      path: url.pathname,
    });
  });
}

async function readJson(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function sendJson(response: ServerResponse, status: number, payload: unknown) {
  response.statusCode = status;
  applyCorsHeaders(response);
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(payload));
}

function applyCorsHeaders(response: ServerResponse) {
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  response.setHeader('access-control-allow-headers', 'content-type');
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function looksLikeEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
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

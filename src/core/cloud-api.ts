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
  syncCloudState,
} from './cloud-store';
import { persistCloudState } from './storage';
import type {
  CloudState,
  DeployProviderKind,
  DiscoConfig,
  DiscoFeed,
} from './types';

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

    if (request.method === 'POST' && url.pathname === '/api/drafts/generate') {
      state = createGeneratedDraft(state);
      await persistState(state);
      return sendJson(response, 200, createCloudSnapshot(state));
    }

    if (request.method === 'POST' && url.pathname.startsWith('/api/drafts/')) {
      const [, , , draftId, action] = url.pathname.split('/');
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

    if (request.method === 'POST' && url.pathname === '/api/deploy-events') {
      const payload = (await readJson(request)) as {
        provider?: DeployProviderKind;
        environment?: string;
        commitHash?: string;
        deployedAt?: string;
        url?: string;
      };

      state = ingestDeployEvent(state, {
        provider: payload.provider ?? 'generic',
        environment: payload.environment ?? 'production',
        commitHash:
          payload.commitHash ??
          state.feed.entries[0]?.sources[0]?.hash ??
          'unknown',
        deployedAt: payload.deployedAt ?? now(),
        url: payload.url,
      });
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

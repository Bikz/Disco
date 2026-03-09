import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { runHostedSmokeChecks } from './smoke';

describe('runHostedSmokeChecks', () => {
  test('checks health, auth redirect, widget loader, and public surfaces', async () => {
    const result = await runHostedSmokeChecks({
      baseUrl: 'https://disco.test',
      workspaceSlug: 'acme',
      projectSlug: 'launches',
      fetchImpl: (async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.endsWith('/api/health')) {
          return new Response(
            JSON.stringify({
              ok: true,
              requestId: 'req_123',
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          );
        }

        if (url.includes('/api/auth/github/start')) {
          assert.equal(init?.redirect, 'manual');
          return new Response(null, {
            status: 302,
            headers: {
              location: 'https://github.com/login/oauth/authorize',
            },
          });
        }

        if (url.endsWith('/widget.js')) {
          return new Response(
            'const workspace = script.dataset.discoWorkspace; const project = script.dataset.discoProject;',
            {
              status: 200,
              headers: { 'content-type': 'application/javascript' },
            },
          );
        }

        if (url.endsWith('/changelog/acme/launches')) {
          return new Response('<!doctype html><html><body>ok</body></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' },
          });
        }

        if (url.endsWith('/public/acme/launches/feed.json')) {
          return new Response(
            JSON.stringify({
              project: { name: 'Acme' },
              entries: [],
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          );
        }

        throw new Error(`Unexpected smoke URL: ${url}`);
      }) as typeof fetch,
    });

    assert.equal(
      result.checks.every((check) => check.ok),
      true,
    );
    assert.equal(result.checks.length, 5);
  });
});

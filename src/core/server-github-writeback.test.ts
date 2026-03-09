import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { commitGitHubWriteback } from './server-github-writeback';

describe('server-github-writeback', () => {
  test('creates a branch, commits files, and returns hosted writeback metadata', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fetchImpl: typeof fetch = (async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({
        url,
        method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      if (url.endsWith('/git/ref/heads/disco%2Fpublished-changelog')) {
        return new Response('{}', { status: 404 });
      }

      if (url.endsWith('/git/ref/heads/main')) {
        return new Response(
          JSON.stringify({
            object: {
              sha: 'base-sha',
            },
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/git/refs')) {
        return new Response(JSON.stringify({}), { status: 201 });
      }

      if (url.endsWith('/git/commits/base-sha')) {
        return new Response(
          JSON.stringify({
            tree: {
              sha: 'base-tree',
            },
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/git/trees')) {
        return new Response(
          JSON.stringify({
            sha: 'tree-sha',
          }),
          { status: 201 },
        );
      }

      if (url.endsWith('/git/commits')) {
        return new Response(
          JSON.stringify({
            sha: 'commit-sha',
          }),
          { status: 201 },
        );
      }

      if (url.endsWith('/git/refs/heads/disco%2Fpublished-changelog')) {
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected GitHub call: ${method} ${url}`);
    }) as typeof fetch;

    const result = await commitGitHubWriteback({
      repository: {
        owner: 'acme',
        name: 'platform',
        baseBranch: 'main',
        branch: 'disco/published-changelog',
        repositoryUrl: 'https://github.com/acme/platform',
      },
      files: [
        {
          path: 'output/changelog-feed.json',
          content: '{"hello":"world"}',
        },
      ],
      publishedAt: '2026-03-08T22:00:00.000Z',
      token: 'github-token',
      fetchImpl,
    });

    assert.equal(result.strategy, 'commit');
    assert.equal(result.branch, 'disco/published-changelog');
    assert.equal(result.commitSha, 'commit-sha');
    assert.equal(
      result.branchUrl,
      'https://github.com/acme/platform/tree/disco%2Fpublished-changelog',
    );
    assert.equal(
      result.commitUrl,
      'https://github.com/acme/platform/commit/commit-sha',
    );
    assert.deepEqual(result.writtenPaths, ['output/changelog-feed.json']);
    assert.equal(
      calls.some(
        (call) =>
          call.url.endsWith('/git/trees') &&
          call.body?.includes('output/changelog-feed.json'),
      ),
      true,
    );
  });
});

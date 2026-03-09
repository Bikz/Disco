import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { commitGitHubWriteback } from './server-github-writeback';

describe('server-github-writeback', () => {
  test('creates a branch, commits files, and returns hosted writeback metadata', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    let branchLookups = 0;
    const fetchImpl: typeof fetch = (async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({
        url,
        method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      if (
        url.endsWith('/git/ref/heads/disco%2Fpublished-changelog') &&
        method === 'GET'
      ) {
        branchLookups += 1;
        if (branchLookups === 1) {
          return new Response('{}', { status: 404 });
        }

        return new Response(
          JSON.stringify({
            object: {
              sha: 'base-sha',
            },
          }),
          { status: 200 },
        );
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

  test('creates a pull request when PR-mode writeback is configured', async () => {
    let branchLookups = 0;
    const fetchImpl: typeof fetch = (async (input, init) => {
      const url = String(input);

      if (
        url.endsWith('/git/ref/heads/disco%2Fpublished-changelog') &&
        (init?.method ?? 'GET') === 'GET'
      ) {
        branchLookups += 1;
        if (branchLookups === 1) {
          return new Response('{}', { status: 404 });
        }

        return new Response(
          JSON.stringify({
            object: {
              sha: 'base-sha',
            },
          }),
          { status: 200 },
        );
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

      if (
        url.endsWith('/git/refs/heads/disco%2Fpublished-changelog') &&
        init?.method === 'PATCH'
      ) {
        return new Response(null, { status: 204 });
      }

      if (url.endsWith('/pulls') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            number: 42,
            html_url: 'https://github.com/acme/platform/pull/42',
          }),
          { status: 201 },
        );
      }

      throw new Error(`Unexpected GitHub call: ${String(init?.method)} ${url}`);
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
      strategy: 'pull-request',
    });

    assert.equal(result.strategy, 'pull-request');
    assert.equal(result.pullRequestNumber, 42);
    assert.equal(
      result.pullRequestUrl,
      'https://github.com/acme/platform/pull/42',
    );
  });

  test('throws an actionable error when the remote writeback branch changed', async () => {
    const fetchImpl: typeof fetch = (async (input, init) => {
      const url = String(input);

      if (url.endsWith('/git/ref/heads/disco%2Fpublished-changelog')) {
        return new Response(
          JSON.stringify({
            object: {
              sha: 'base-sha',
            },
          }),
          { status: 200 },
        );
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

      if (
        url.endsWith('/git/refs/heads/disco%2Fpublished-changelog') &&
        init?.method === 'PATCH'
      ) {
        return new Response(
          JSON.stringify({ message: 'Update is not a fast forward' }),
          { status: 422 },
        );
      }

      throw new Error(`Unexpected GitHub call: ${String(init?.method)} ${url}`);
    }) as typeof fetch;

    await assert.rejects(
      () =>
        commitGitHubWriteback({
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
        }),
      /changed remotely before Disco could publish/i,
    );
  });
});

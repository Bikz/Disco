import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  fetchGitHubBranchHeadSha,
  fetchGitHubComparedCommits,
  fetchGitHubRepoCommits,
} from './server-github';

describe('server-github', () => {
  test('loads GitHub commits and normalizes them into repo records', async () => {
    const fetchCalls: string[] = [];
    const fetchImpl: typeof fetch = (async (input) => {
      const url = String(input);
      fetchCalls.push(url);

      if (url.includes('/commits?')) {
        return new Response(
          JSON.stringify([
            {
              sha: 'abc123',
            },
          ]),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          sha: 'abc123',
          author: {
            login: 'bikram',
          },
          commit: {
            author: {
              name: 'Bikram',
              date: '2026-03-08T18:00:00.000Z',
            },
            message:
              'feat(widget): improve changelog widget\n\nCustomers can see updates in-product.',
          },
          files: [
            {
              filename: 'src/widget.tsx',
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const commits = await fetchGitHubRepoCommits(
      {
        owner: 'acme',
        name: 'platform',
        branch: 'main',
      },
      {
        days: 30,
        maxCount: 5,
        token: 'github-token',
        fetchImpl,
        now: new Date('2026-03-08T20:00:00.000Z'),
      },
    );

    assert.equal(fetchCalls.length, 2);
    assert.equal(commits.length, 1);
    assert.equal(commits[0]?.hash, 'abc123');
    assert.equal(commits[0]?.subject, 'feat(widget): improve changelog widget');
    assert.equal(commits[0]?.type, 'feat');
    assert.equal(commits[0]?.scope, 'widget');
    assert.equal(commits[0]?.author, 'bikram');
    assert.deepEqual(commits[0]?.files, ['src/widget.tsx']);
  });

  test('loads compared GitHub commits between two webhook shas', async () => {
    const fetchCalls: string[] = [];
    const fetchImpl: typeof fetch = (async (input) => {
      const url = String(input);
      fetchCalls.push(url);

      if (url.includes('/compare/base123...head456')) {
        return new Response(
          JSON.stringify({
            commits: [
              {
                sha: 'head456',
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          sha: 'head456',
          author: {
            login: 'bikram',
          },
          commit: {
            author: {
              name: 'Bikram',
              date: '2026-03-08T18:30:00.000Z',
            },
            message: 'fix: ship compare-range sync',
          },
          files: [
            {
              filename: 'src/core/server-github.ts',
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const commits = await fetchGitHubComparedCommits(
      {
        owner: 'acme',
        name: 'platform',
        branch: 'main',
      },
      {
        baseSha: 'base123',
        headSha: 'head456',
        token: 'github-token',
        fetchImpl,
      },
    );

    assert.equal(fetchCalls.length, 2);
    assert.equal(commits[0]?.hash, 'head456');
    assert.equal(commits[0]?.subject, 'fix: ship compare-range sync');
    assert.deepEqual(commits[0]?.files, ['src/core/server-github.ts']);
  });

  test('retries transient GitHub compare failures and reuses duplicate commit details', async () => {
    const fetchCalls: string[] = [];
    let compareAttempts = 0;
    const fetchImpl: typeof fetch = (async (input) => {
      const url = String(input);
      fetchCalls.push(url);

      if (url.includes('/compare/base123...head456')) {
        compareAttempts += 1;
        if (compareAttempts === 1) {
          return new Response('slow down', {
            status: 429,
            headers: {
              'retry-after': '0',
            },
          });
        }

        return new Response(
          JSON.stringify({
            commits: [{ sha: 'head456' }, { sha: 'head456' }],
          }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          sha: 'head456',
          author: {
            login: 'bikram',
          },
          commit: {
            author: {
              name: 'Bikram',
              date: '2026-03-08T18:30:00.000Z',
            },
            message: 'fix: ship compare-range sync',
          },
          files: [
            {
              filename: 'src/core/server-github.ts',
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const commits = await fetchGitHubComparedCommits(
      {
        owner: 'acme',
        name: 'platform',
        branch: 'main',
      },
      {
        baseSha: 'base123',
        headSha: 'head456',
        token: 'github-token',
        fetchImpl,
      },
    );

    assert.equal(compareAttempts, 2);
    assert.equal(commits.length, 2);
    assert.equal(
      fetchCalls.filter((url) => url.endsWith('/commits/head456')).length,
      1,
    );
  });

  test('loads the latest branch head sha without fetching commit details', async () => {
    const fetchCalls: string[] = [];
    const fetchImpl: typeof fetch = (async (input) => {
      const url = String(input);
      fetchCalls.push(url);
      return new Response(
        JSON.stringify([
          {
            sha: 'head789',
          },
        ]),
        { status: 200 },
      );
    }) as typeof fetch;

    const headSha = await fetchGitHubBranchHeadSha(
      {
        owner: 'acme',
        name: 'platform',
        branch: 'main',
      },
      {
        token: 'github-token',
        fetchImpl,
      },
    );

    assert.equal(fetchCalls.length, 1);
    assert.equal(headSha, 'head789');
  });

  test('paginates GitHub commit listing for deeper backfills', async () => {
    const fetchCalls: string[] = [];
    const fetchImpl: typeof fetch = (async (input) => {
      const url = String(input);
      fetchCalls.push(url);

      if (url.endsWith('page=1')) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 100 }, (_, index) => ({
              sha: `commit-${index + 1}`,
            })),
          ),
          { status: 200 },
        );
      }

      if (url.endsWith('page=2')) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 20 }, (_, index) => ({
              sha: `commit-${index + 101}`,
            })),
          ),
          { status: 200 },
        );
      }

      const sha = url.split('/commits/')[1];
      return new Response(
        JSON.stringify({
          sha,
          author: {
            login: 'bikram',
          },
          commit: {
            author: {
              name: 'Bikram',
              date: '2026-03-08T18:00:00.000Z',
            },
            message: `feat: ${sha}`,
          },
          files: [
            {
              filename: 'src/pagination.ts',
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const commits = await fetchGitHubRepoCommits(
      {
        owner: 'acme',
        name: 'platform',
        branch: 'main',
      },
      {
        days: 180,
        maxCount: 120,
        token: 'github-token',
        fetchImpl,
        now: new Date('2026-03-08T20:00:00.000Z'),
      },
    );

    assert.equal(
      fetchCalls.filter((url) => url.includes('/commits?')).length,
      2,
    );
    assert.equal(commits.length, 120);
    assert.equal(
      commits.some((commit) => commit.hash === 'commit-120'),
      true,
    );
  });
});

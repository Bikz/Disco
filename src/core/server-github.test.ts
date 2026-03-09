import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { fetchGitHubRepoCommits } from './server-github';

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
});

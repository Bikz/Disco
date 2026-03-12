import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import { attachPullRequestLinks, buildPullRequestUrl } from './pull-requests';
import type { RepoCommitRecord, RepoPullRequestRecord } from './types';

const commits: RepoCommitRecord[] = [
  {
    hash: 'pr11111111111',
    subject: 'feat: launch public changelog page',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T12:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
  {
    hash: 'pr22222222222',
    subject: 'fix: polish embedded widget state',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T10:00:00.000Z',
    files: ['src/components/widget.tsx'],
    type: 'fix',
    scope: null,
  },
];

describe('pull request enrichment', () => {
  test('builds provider-specific pull request URLs', () => {
    assert.equal(
      buildPullRequestUrl('github', 'https://github.com/acme/app', '42'),
      'https://github.com/acme/app/pull/42',
    );
    assert.equal(
      buildPullRequestUrl('gitlab', 'https://gitlab.com/acme/app', '42'),
      'https://gitlab.com/acme/app/-/merge_requests/42',
    );
    assert.equal(
      buildPullRequestUrl('local', 'https://github.com/acme/app', '42'),
      undefined,
    );
  });

  test('attaches GitHub pull request links to deploy entries', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      repo: {
        provider: 'github',
        repositoryUrl: 'https://github.com/acme/app.git',
      },
    });
    const entries = bundleCommits(commits, config);
    const pullRequests: RepoPullRequestRecord[] = [
      {
        id: '42',
        title: 'Launch public changelog',
        commitHashes: ['pr11111111111'],
      },
    ];

    const enriched = attachPullRequestLinks(entries, pullRequests, config);

    assert.equal(
      enriched[0]?.links?.pullRequestUrl,
      'https://github.com/acme/app/pull/42',
    );
    assert.equal(enriched[1]?.links?.pullRequestUrl, undefined);
  });

  test('matches weekly entries through source commit hashes', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      bundling: {
        mode: 'weekly',
      },
      repo: {
        provider: 'gitlab',
        repositoryUrl: 'https://gitlab.com/acme/app.git',
      },
    });
    const entries = bundleCommits(commits, config);
    const pullRequests: RepoPullRequestRecord[] = [
      {
        id: '77',
        title: 'Polish widget state',
        commitHashes: ['pr22222222222'],
      },
    ];

    const [entry] = attachPullRequestLinks(entries, pullRequests, config);

    assert.equal(
      entry?.links?.pullRequestUrl,
      'https://gitlab.com/acme/app/-/merge_requests/77',
    );
  });
});

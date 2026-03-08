import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import { bundleCommits, getDayKey, inferShippingIntensity } from './generation';
import type { RepoCommitRecord } from './types';

const baseCommit: RepoCommitRecord = {
  hash: 'abc1234567890',
  subject: 'feat: add customer changelog page',
  body: '',
  author: 'Disco',
  committedAt: '2026-03-08T12:00:00.000Z',
  files: ['src/app/changelog/page.tsx'],
  type: 'feat',
  scope: null,
};

describe('generation', () => {
  test('bundles deploy entries with deploy metadata and links', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      siteUrl: 'https://acme.test',
      repo: {
        repositoryUrl: 'https://github.com/acme/app.git',
      },
      deploy: {
        provider: 'vercel',
        mode: 'webhook',
        environment: 'production',
      },
    });

    const [entry] = bundleCommits([baseCommit], config);

    assert.equal(entry.id, baseCommit.hash);
    assert.equal(entry.deploy?.provider, 'vercel');
    assert.equal(entry.deploy?.commitHash, baseCommit.hash);
    assert.equal(entry.sources[0]?.hash, baseCommit.hash);
    assert.equal(
      entry.links?.commitUrl,
      'https://github.com/acme/app/commit/abc1234567890',
    );
    assert.ok(entry.dayTitle);
  });

  test('exposes stable date and shipping helpers', () => {
    assert.equal(getDayKey(baseCommit.committedAt), '2026-03-08');
    assert.equal(inferShippingIntensity(4), 'quiet');
    assert.equal(inferShippingIntensity(24), 'steady');
    assert.equal(inferShippingIntensity(60), 'loud');
  });

  test('bundles weekly entries with stable ids', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      bundling: {
        mode: 'weekly',
        maxEntries: 10,
      },
    });

    const [entry] = bundleCommits(
      [
        baseCommit,
        {
          ...baseCommit,
          hash: 'def4567890000',
          subject: 'fix: polish customer changelog page',
          committedAt: '2026-03-07T10:00:00.000Z',
          type: 'fix',
        },
      ],
      config,
    );

    assert.match(entry.id, /^2026-W10-/);
    assert.equal(entry.sources.length, 2);
  });
});

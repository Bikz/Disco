import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import { generateDiscoFeed } from './sdk';
import type { DeployEvent, RepoCommitRecord } from './types';

const commits: RepoCommitRecord[] = [
  {
    hash: 'abc123',
    subject: 'feat: add public changelog page',
    body: '',
    author: 'Avery',
    committedAt: '2026-03-08T12:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
  {
    hash: 'def456',
    subject: 'chore: rotate deploy token',
    body: '',
    author: 'Riley',
    committedAt: '2026-03-08T11:00:00.000Z',
    files: ['infra/secrets.ts'],
    type: 'chore',
    scope: null,
  },
];

describe('SDK feed generation', () => {
  test('generates a feed from caller-supplied commits without invoking the CLI', async () => {
    const result = await generateDiscoFeed(
      mergeConfig({
        productName: 'Acme App',
        repoPath: '.',
        siteUrl: 'https://acme.test/changelog',
        includeSources: true,
      }),
      {
        commits,
        generatedAt: '2026-03-09T00:00:00.000Z',
        skipEnrichment: true,
      },
    );

    assert.equal(result.feed.project.name, 'Acme App');
    assert.equal(result.feed.project.slug, 'acme-app');
    assert.equal(result.feed.entries.length, 1);
    assert.equal(result.feed.entries[0]?.id, 'abc123');
    assert.equal(result.commits.length, 2);
    assert.equal(result.visibleCommits.length, 1);
    assert.equal(result.outputPath, undefined);
  });

  test('only claims deploy correlation when deployment evidence is present', async () => {
    const config = mergeConfig({
      productName: 'Acme App',
      repoPath: '.',
      deploy: {
        mode: 'webhook',
        provider: 'vercel',
      },
    });
    const withoutDeploy = await generateDiscoFeed(config, {
      commits,
      generatedAt: '2026-03-09T00:00:00.000Z',
      skipEnrichment: true,
    });
    const deployEvents: DeployEvent[] = [
      {
        id: 'dpl_1',
        provider: 'vercel',
        environment: 'production',
        commitHash: 'abc123',
        deployedAt: '2026-03-09T01:00:00.000Z',
        status: 'success',
      },
    ];
    const withDeploy = await generateDiscoFeed(config, {
      commits,
      deployEvents,
      generatedAt: '2026-03-09T00:00:00.000Z',
      skipEnrichment: true,
    });

    assert.equal(withoutDeploy.feed.overview.shippedAccuracy, 'git-inferred');
    assert.equal(withDeploy.feed.overview.shippedAccuracy, 'deploy-correlated');
  });
});

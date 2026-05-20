import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import {
  bundleEvidence,
  collectChangelogEvidence,
  generateChangelogEntriesFromEvidence,
  rewriteChangelogEntriesWithAI,
  validateGeneratedChangelogEntry,
} from './evidence';
import type {
  ChangelogBuildSignal,
  ChangelogReleaseTag,
  RepoCommitRecord,
  RepoPullRequestRecord,
} from './types';

const featureCommit: RepoCommitRecord = {
  hash: 'abc123abc123abc123abc123abc123abc123abc1',
  subject: 'feat(widget): add public changelog feed',
  body: 'Expose generated updates to external users.',
  author: 'Bikram',
  committedAt: '2026-05-20T13:08:00.000Z',
  files: ['src/widget/feed.tsx', 'src/public/changelog.ts'],
  type: 'feat',
  scope: 'widget',
};

const noiseCommit: RepoCommitRecord = {
  hash: 'zzz999zzz999zzz999zzz999zzz999zzz999zzz9',
  subject: 'chore: tune internal ci workflow',
  body: '',
  author: 'Disco',
  committedAt: '2026-05-20T12:00:00.000Z',
  files: ['.github/workflows/ci.yml'],
  type: 'chore',
  scope: null,
};

const pullRequest: RepoPullRequestRecord = {
  id: '42',
  title: 'Launch public changelog feed',
  url: 'https://github.com/acme/platform/pull/42',
  mergedAt: '2026-05-20T13:20:00.000Z',
  labels: ['customer-facing', 'release-note'],
  commitHashes: [featureCommit.hash],
};

const buildSignal: ChangelogBuildSignal = {
  id: 'build_1',
  name: 'production build',
  status: 'success',
  commitHash: featureCommit.hash,
  branch: 'main',
  completedAt: '2026-05-20T13:30:00.000Z',
  url: 'https://ci.example/build/1',
};

const releaseTag: ChangelogReleaseTag = {
  name: 'v1.2.3',
  title: 'Public changelog feed',
  targetCommitHash: featureCommit.hash,
  publishedAt: '2026-05-20T14:00:00.000Z',
  url: 'https://github.com/acme/platform/releases/tag/v1.2.3',
};

const config = mergeConfig({
  productName: 'Acme',
  repoPath: '../platform',
  siteUrl: 'https://acme.test/changelog',
  repo: {
    repositoryUrl: 'https://github.com/acme/platform.git',
  },
  deploy: {
    provider: 'vercel',
    mode: 'webhook',
    environment: 'production',
  },
});

describe('evidence-driven generation', () => {
  test('collects mixed release evidence and generates reviewable public entries', () => {
    const evidence = collectChangelogEvidence({
      commits: [featureCommit, noiseCommit],
      pullRequests: [pullRequest],
      buildSignals: [buildSignal],
      deployEvents: [
        {
          id: 'deploy_1',
          provider: 'vercel',
          environment: 'production',
          commitHash: featureCommit.hash,
          deployedAt: '2026-05-20T13:45:00.000Z',
          status: 'success',
          url: 'https://vercel.example/deployments/deploy_1',
        },
      ],
      releaseTags: [releaseTag],
      releaseWindow: {
        id: 'window_2026_05_20',
        title: 'May 20 release',
        startAt: '2026-05-20T00:00:00.000Z',
        endAt: '2026-05-20T23:59:59.999Z',
      },
    });

    const entries = generateChangelogEntriesFromEvidence(evidence, config, {
      generatedAt: '2026-05-20T14:05:00.000Z',
      safeMode: true,
    });

    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.category, 'new');
    assert.equal(entries[0]?.audience, 'external-users');
    assert.equal(entries[0]?.visibility, 'public');
    assert.equal(entries[0]?.flags.internalOnly, false);
    assert.equal(entries[0]?.flags.breakingChange, false);
    assert.equal(entries[0]?.flags.security, false);
    assert.ok((entries[0]?.confidence ?? 0) >= 0.8);
    assert.deepEqual(validateGeneratedChangelogEntry(entries[0]), []);
    assert.deepEqual(entries[0]?.evidence.map((ref) => ref.kind).sort(), [
      'build',
      'commit',
      'deployment',
      'pull_request',
      'release_tag',
      'release_window',
    ]);
    assert.equal(
      entries[0]?.evidence.some((ref) => ref.id.includes(noiseCommit.hash)),
      false,
    );
  });

  test('falls back to deterministic generated entries when AI output is invalid', async () => {
    const deterministic = generateChangelogEntriesFromEvidence(
      collectChangelogEvidence({
        commits: [featureCommit],
        pullRequests: [pullRequest],
      }),
      config,
      {
        generatedAt: '2026-05-20T14:05:00.000Z',
        safeMode: true,
      },
    );

    const rewritten = await rewriteChangelogEntriesWithAI(deterministic, {
      generatedAt: '2026-05-20T14:06:00.000Z',
      adapter: async () => [
        {
          id: deterministic[0]?.id,
          title: '',
          summary: 'Missing required fields should not replace the fallback.',
        },
      ],
    });

    assert.equal(rewritten[0]?.title, deterministic[0]?.title);
    assert.equal(rewritten[0]?.generation.source, 'deterministic-fallback');
    assert.equal(
      rewritten[0]?.generation.rules.includes('ai-output-invalid'),
      true,
    );
    assert.deepEqual(validateGeneratedChangelogEntry(rewritten[0]), []);
  });

  test('adapts generated entries back into compatible Disco feed entries', () => {
    const [entry] = bundleEvidence(
      collectChangelogEvidence({
        commits: [featureCommit],
        pullRequests: [pullRequest],
        buildSignals: [buildSignal],
      }),
      config,
      {
        generatedAt: '2026-05-20T14:05:00.000Z',
        safeMode: true,
      },
    );

    assert.equal(entry?.id, featureCommit.hash);
    assert.equal(entry?.kind, 'New');
    assert.equal(entry?.category, 'new');
    assert.equal(entry?.audience, 'external-users');
    assert.equal(entry?.sources[0]?.hash, featureCommit.hash);
    assert.equal(entry?.links?.commitUrl?.endsWith(featureCommit.hash), true);
    assert.equal(entry?.links?.pullRequestUrl, pullRequest.url);
    assert.equal(
      entry?.evidence?.some((ref) => ref.kind === 'pull_request'),
      true,
    );
  });
});

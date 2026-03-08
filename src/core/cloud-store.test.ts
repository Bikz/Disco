import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createCloudProject } from './cloud';
import {
  approveDraft,
  type CloudState,
  createCloudSnapshot,
  createGeneratedDraft,
  ingestDeployEvent,
} from './cloud-store';
import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import type { RepoCommitRecord } from './types';

const commit: RepoCommitRecord = {
  hash: 'feed1234567890',
  subject: 'feat: launch hosted changelog page',
  body: '',
  author: 'Disco',
  committedAt: '2026-03-08T15:00:00.000Z',
  files: ['src/app/changelog/page.tsx'],
  type: 'feat',
  scope: null,
};

describe('cloud-store', () => {
  test('creates drafts, approves them, and upgrades shipped accuracy', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      deploy: {
        provider: 'none',
        mode: 'git-only',
      },
    });

    const feed = {
      project: {
        name: 'Acme',
        slug: 'acme',
        targetRepo: '../acme',
        generatedAt: new Date().toISOString(),
        publishedAt: new Date().toISOString(),
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet',
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: bundleCommits([commit], config),
    };

    let state: CloudState = {
      feed,
      project: createCloudProject(feed),
    };

    state = createGeneratedDraft(state);
    assert.ok(state.project.drafts.length > 0);

    state = approveDraft(state, state.project.drafts[0].id);
    assert.equal(state.project.drafts[0].status, 'published');
    assert.ok(state.project.publishedEntries.length > 0);

    state = ingestDeployEvent(state, {
      provider: 'vercel',
      environment: 'production',
      commitHash: commit.hash,
      deployedAt: new Date().toISOString(),
    });

    const snapshot = createCloudSnapshot(state);
    assert.equal(snapshot.feed.overview.shippedAccuracy, 'deploy-correlated');
    assert.equal(snapshot.project.environments[0]?.provider, 'vercel');
  });
});

import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import { createCloudProject } from './cloud';
import { loadCloudState, persistCloudState } from './storage';
import type { DiscoFeed } from './types';
import { createCloudState } from './writeback';

const baseFeed: DiscoFeed = {
  project: {
    name: 'Acme',
    slug: 'acme',
    targetRepo: '../acme',
    generatedAt: '2026-03-08T00:00:00.000Z',
    publishedAt: '2026-03-08T00:00:00.000Z',
    sourceOfTruth: 'git',
    reviewMode: 'app-writeback',
  },
  overview: {
    entries: 0,
    commitsConsidered: 0,
    customerVisibleCommits: 0,
    shippingIntensity: 'quiet',
    mode: 'deploy',
    shippedAccuracy: 'git-inferred',
  },
  entries: [],
};

describe('storage', () => {
  test('seeds when missing and reloads persisted state', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'disco-state-'));
    const initial = await loadCloudState(baseFeed, cwd);

    assert.equal(initial.project.name, 'Acme');
    assert.equal(initial.metadata.stateVersion, 1);

    const next = createCloudState(baseFeed, createCloudProject(baseFeed));
    next.metadata.lastPublishAt = '2026-03-09T00:00:00.000Z';
    await persistCloudState(next, cwd);

    const reloaded = await loadCloudState(baseFeed, cwd);
    assert.equal(reloaded.metadata.lastPublishAt, '2026-03-09T00:00:00.000Z');
  });
});

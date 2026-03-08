import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import { createCloudProject } from './cloud';
import { createCloudState } from './cloud-state';
import { mergeConfig } from './config';
import { loadCloudState, persistCloudState } from './storage';
import type { DiscoFeed } from './types';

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

  test('applies git-backed project settings when seeding state', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'disco-state-'));
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      outputs: {
        projectSettingsPath: 'output/disco.project.json',
      },
    });

    await mkdir(path.join(cwd, 'output'), { recursive: true });
    await writeFile(
      path.join(cwd, 'output/disco.project.json'),
      JSON.stringify(
        {
          version: 1,
          project: {
            name: 'Acme',
            slug: 'acme',
            targetRepo: '../acme',
          },
          updatedAt: '2026-03-09T00:00:00.000Z',
          hostedPage: {
            customDomain: 'updates.acme.test',
            branding: {
              wordmark: 'Acme Launches',
            },
            theme: {
              accentTone: 'rose',
            },
          },
        },
        null,
        2,
      ),
    );

    const state = await loadCloudState(baseFeed, cwd, config);
    const hostedChannel = state.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );

    assert.equal(hostedChannel?.customDomain, 'updates.acme.test');
    assert.equal(hostedChannel?.brandingOverrides?.wordmark, 'Acme Launches');
    assert.equal(hostedChannel?.themeOverrides?.accentTone, 'rose');
  });
});

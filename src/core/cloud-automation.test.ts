import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createCloudProject } from './cloud';
import {
  refreshCloudStateFromGitHub,
  runAutomationJobsWithConfig,
} from './cloud-automation';
import {
  queueGitHubWebhookDelivery,
  seedCloudStateFromFeed,
} from './cloud-store';
import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import type { RepoCommitRecord } from './types';

const commits: RepoCommitRecord[] = [
  {
    hash: 'seed123',
    subject: 'feat: launch hosted changelog page',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T15:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
];

describe('cloud-automation', () => {
  test('refreshes the feed from GitHub API data before running queued jobs', async () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      repo: {
        provider: 'github',
      },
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
        generatedAt: '2026-03-08T15:30:00.000Z',
        publishedAt: '2026-03-08T16:00:00.000Z',
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet' as const,
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: bundleCommits(commits, config),
    };

    let state = seedCloudStateFromFeed(
      feed,
      createCloudProject(feed, undefined, config),
    );
    state = queueGitHubWebhookDelivery(state, {
      deliveryId: 'delivery_1',
      event: 'push',
      repository: 'acme/platform',
      ref: 'refs/heads/main',
      signatureStatus: 'verified',
    });

    const nextState = await runAutomationJobsWithConfig(state, config, {
      githubToken: 'github-token',
      now: new Date('2026-03-08T20:00:00.000Z'),
      at: '2026-03-08T20:05:00.000Z',
      fetchImpl: (async (input) => {
        const url = String(input);
        if (url.includes('/commits?')) {
          return new Response(JSON.stringify([{ sha: 'fresh456' }]), {
            status: 200,
          });
        }

        return new Response(
          JSON.stringify({
            sha: 'fresh456',
            commit: {
              author: {
                name: 'Bikram',
                date: '2026-03-08T19:55:00.000Z',
              },
              message:
                'feat: ship GitHub-backed automation\n\nHosted sync now uses real API data.',
            },
            author: {
              login: 'bikram',
            },
            files: [
              {
                filename: 'src/core/cloud-automation.ts',
              },
            ],
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.equal(
      nextState.jobs.every((job) => job.status === 'completed'),
      true,
    );
    assert.equal(nextState.webhookDeliveries[0]?.status, 'processed');
    assert.equal(nextState.feed.overview.commitsConsidered, 1);
    assert.equal(nextState.feed.entries[0]?.sources[0]?.hash, 'fresh456');
    assert.equal(nextState.project.drafts.length >= 1, true);
  });

  test('prefers compare-range sync when queued push deliveries include before and after shas', async () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      repo: {
        provider: 'github',
      },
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
        generatedAt: '2026-03-08T15:30:00.000Z',
        publishedAt: '2026-03-08T16:00:00.000Z',
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet' as const,
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: bundleCommits(commits, config),
    };

    let state = seedCloudStateFromFeed(
      feed,
      createCloudProject(feed, undefined, config),
    );
    state = {
      ...state,
      project: {
        ...state.project,
        repository: {
          ...state.project.repository,
          provider: 'github',
          owner: 'acme',
          name: 'platform',
          branch: 'main',
        },
      },
    };
    state = queueGitHubWebhookDelivery(state, {
      deliveryId: 'delivery_compare_1',
      event: 'push',
      repository: 'acme/platform',
      ref: 'refs/heads/main',
      compareBaseSha: 'base123',
      compareHeadSha: 'head456',
      signatureStatus: 'verified',
    });

    const fetchCalls: string[] = [];
    const nextState = await runAutomationJobsWithConfig(state, config, {
      githubToken: 'github-token',
      at: '2026-03-08T20:05:00.000Z',
      fetchImpl: (async (input) => {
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
            commit: {
              author: {
                name: 'Bikram',
                date: '2026-03-08T19:59:00.000Z',
              },
              message: 'feat: ship compare-range webhook sync',
            },
            author: {
              login: 'bikram',
            },
            files: [
              {
                filename: 'src/core/cloud-automation.ts',
              },
            ],
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.equal(
      fetchCalls.some((url) => url.includes('/compare/base123...head456')),
      true,
    );
    assert.equal(
      fetchCalls.some((url) => url.includes('/commits?sha=')),
      false,
    );
    assert.equal(nextState.feed.entries[0]?.sources[0]?.hash, 'head456');
  });

  test('recovers missed GitHub events by comparing from the last synced head sha', async () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      repo: {
        provider: 'github',
      },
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
        generatedAt: '2026-03-08T15:30:00.000Z',
        publishedAt: '2026-03-08T16:00:00.000Z',
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet' as const,
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: bundleCommits(commits, config),
    };

    const state = {
      ...seedCloudStateFromFeed(
        feed,
        createCloudProject(feed, undefined, config),
      ),
      project: {
        ...createCloudProject(feed, undefined, config),
        repository: {
          ...createCloudProject(feed, undefined, config).repository,
          provider: 'github' as const,
          owner: 'acme',
          name: 'platform',
          branch: 'main',
        },
      },
      metadata: {
        stateVersion: 1 as const,
        lastPublishAt: feed.project.publishedAt,
        lastGitHubSyncAt: '2026-03-08T16:00:00.000Z',
        lastGitHubSyncHeadSha: 'head456',
      },
    };

    const fetchCalls: string[] = [];
    const nextState = await refreshCloudStateFromGitHub(state, config, {
      githubToken: 'github-token',
      now: new Date('2026-03-08T21:00:00.000Z'),
      fetchImpl: (async (input) => {
        const url = String(input);
        fetchCalls.push(url);

        if (url.includes('/commits?sha=main&per_page=1')) {
          return new Response(JSON.stringify([{ sha: 'head789' }]), {
            status: 200,
          });
        }

        if (url.includes('/compare/head456...head789')) {
          return new Response(
            JSON.stringify({
              commits: [{ sha: 'head789' }],
            }),
            { status: 200 },
          );
        }

        return new Response(
          JSON.stringify({
            sha: 'head789',
            commit: {
              author: {
                name: 'Bikram',
                date: '2026-03-08T20:59:00.000Z',
              },
              message: 'feat: recover missed webhook sync',
            },
            author: {
              login: 'bikram',
            },
            files: [
              {
                filename: 'src/core/cloud-automation.ts',
              },
            ],
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.equal(
      fetchCalls.some((url) => url.includes('/commits?sha=main&per_page=1')),
      true,
    );
    assert.equal(
      fetchCalls.some((url) => url.includes('/compare/head456...head789')),
      true,
    );
    assert.equal(nextState.feed.entries[0]?.sources[0]?.hash, 'head789');
    assert.equal(nextState.metadata.lastGitHubSyncHeadSha, 'head789');
  });

  test('uses paginated history listing for explicit backfills', async () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      repo: {
        provider: 'github',
      },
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
        generatedAt: '2026-03-08T15:30:00.000Z',
        publishedAt: '2026-03-08T16:00:00.000Z',
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet' as const,
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: bundleCommits(commits, config),
    };

    let state = seedCloudStateFromFeed(
      feed,
      createCloudProject(feed, undefined, config),
    );
    state = {
      ...state,
      project: {
        ...state.project,
        repository: {
          ...state.project.repository,
          provider: 'github',
          owner: 'acme',
          name: 'platform',
          branch: 'main',
        },
      },
      metadata: {
        stateVersion: 1 as const,
        lastPublishAt: feed.project.publishedAt,
        lastGitHubSyncAt: '2026-03-08T16:00:00.000Z',
        lastGitHubSyncHeadSha: 'head456',
      },
    };
    state = queueGitHubWebhookDelivery(state, {
      deliveryId: 'delivery_backfill_1',
      event: 'push',
      repository: 'acme/platform',
      ref: 'refs/heads/main',
      compareBaseSha: 'base123',
      compareHeadSha: 'head456',
      signatureStatus: 'verified',
    });

    const fetchCalls: string[] = [];
    const nextState = await refreshCloudStateFromGitHub(state, config, {
      githubToken: 'github-token',
      mode: 'backfill',
      daysOverride: 180,
      maxCountOverride: 120,
      now: new Date('2026-03-08T21:00:00.000Z'),
      fetchImpl: (async (input) => {
        const url = String(input);
        fetchCalls.push(url);

        if (
          url.includes('/commits?sha=main&since=') &&
          url.endsWith('page=1')
        ) {
          return new Response(
            JSON.stringify(
              Array.from({ length: 100 }, (_, index) => ({
                sha: `backfill-${index + 1}`,
              })),
            ),
            { status: 200 },
          );
        }

        if (
          url.includes('/commits?sha=main&since=') &&
          url.endsWith('page=2')
        ) {
          return new Response(
            JSON.stringify(
              Array.from({ length: 20 }, (_, index) => ({
                sha: `backfill-${index + 101}`,
              })),
            ),
            { status: 200 },
          );
        }

        const sha = url.split('/commits/')[1];
        return new Response(
          JSON.stringify({
            sha,
            commit: {
              author: {
                name: 'Bikram',
                date: '2026-03-08T20:59:00.000Z',
              },
              message: `feat: ${sha}`,
            },
            author: {
              login: 'bikram',
            },
            files: [
              {
                filename: 'src/core/cloud-automation.ts',
              },
            ],
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.equal(
      fetchCalls.some((url) => url.includes('/compare/')),
      false,
    );
    assert.equal(
      fetchCalls.some((url) => url.includes('/commits?sha=main&per_page=1')),
      false,
    );
    assert.equal(nextState.feed.overview.commitsConsidered, 120);
    assert.equal(nextState.feed.entries[0]?.sources[0]?.hash, 'backfill-1');
  });
});

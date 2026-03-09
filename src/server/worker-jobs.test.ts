import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { CloudSnapshot } from '../core/cloud-store';
import { encryptChannelCredential } from './channel-credentials';
import { processWorkerJob } from './worker-jobs';

function createSnapshot(): CloudSnapshot {
  return {
    auth: {
      strategy: 'none',
      status: 'unauthenticated',
      viewerSource: 'fallback',
    },
    feed: {
      project: {
        name: 'Acme',
        slug: 'acme',
        targetRepo: 'acme/platform',
        generatedAt: '2026-03-08T12:00:00.000Z',
        publishedAt: '2026-03-08T12:00:00.000Z',
        sourceOfTruth: 'git',
        reviewMode: 'app-writeback',
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet',
        shippedAccuracy: 'git-inferred',
      },
      entries: [
        {
          id: 'entry_1',
          title: 'Hosted changelog shipped',
          summary: 'Customers can now follow updates.',
          shippedAt: '2026-03-08T12:00:00.000Z',
          kind: 'New',
          themes: ['Changelog'],
          highlights: [],
          sources: [],
        },
      ],
    },
    project: {
      id: 'proj_1',
      name: 'Acme',
      slug: 'acme',
      workspace: {
        id: 'ws_1',
        name: 'Acme',
        slug: 'acme',
        plan: 'growth',
      },
      workspaceMembers: [],
      repository: {
        id: 'repo_1',
        provider: 'github',
        owner: 'acme',
        name: 'platform',
        branch: 'main',
        status: 'connected',
      },
      githubApp: {
        status: 'installed',
        repositorySelection: 'selected',
        selectedRepositories: [],
        webhookStatus: 'ready',
      },
      environments: [],
      channels: [
        {
          id: 'channel_email',
          kind: 'email-digest',
          label: 'Email digest',
          status: 'draft',
          publishStatus: 'draft',
          deliveryState: 'idle',
          destinationLabel: 'customers@acme.test',
          credentialStatus: 'configured',
          subscriberCount: 2,
        },
      ],
      projectSetup: {
        repoConnected: true,
        deployConfigured: true,
        hostedConfigured: true,
        reviewReady: true,
        publishReady: true,
      },
      drafts: [],
      publishedEntries: [
        {
          id: 'entry_1',
          title: 'Hosted changelog shipped',
          publishedAt: '2026-03-08T12:00:00.000Z',
          channelKinds: [],
        },
      ],
      subscribers: [],
      reviewQueue: [],
      overrideRules: [],
    },
    viewer: {
      user: {
        id: 'user_1',
        name: 'Bikram',
        email: 'bikram@example.com',
        createdAt: '2026-03-08T12:00:00.000Z',
      },
      workspace: {
        id: 'ws_1',
        name: 'Acme',
        slug: 'acme',
        plan: 'growth',
      },
      membership: {
        id: 'member_1',
        workspaceId: 'ws_1',
        userId: 'user_1',
        role: 'admin',
        status: 'active',
        joinedAt: '2026-03-08T12:00:00.000Z',
      },
      availableProjects: [],
      currentProjectId: 'proj_1',
    },
    approvedEntries: {
      version: 1,
      project: {
        name: 'Acme',
        slug: 'acme',
        targetRepo: 'acme/platform',
      },
      updatedAt: '2026-03-08T12:00:00.000Z',
      entries: [],
    },
    analytics: {
      pageViews: 0,
      featuredLinkClicks: 0,
      followSubmits: 0,
      subscriptions: 0,
      channelPublishes: 0,
      deliverySuccesses: 0,
      deliveryFailures: 0,
    },
    webhookDeliveries: [],
    jobs: [],
    metadata: {
      stateVersion: 1,
      lastPublishAt: '2026-03-08T12:00:00.000Z',
      lastGitHubSyncAt: '2026-03-08T12:30:00.000Z',
      lastGitHubSyncHeadSha: 'head_123',
    },
    hosted: {
      hero: {
        eyebrow: 'Disco Cloud',
        title: 'Acme changelog',
        summary: 'Shipped updates',
        nameTreatment: 'product-name',
        displayName: 'Acme',
      },
      branding: {
        mark: 'AC',
        logoAlt: 'Acme logo',
        wordmark: 'Acme',
        nameTreatment: 'product-name',
      },
      theme: {
        accentTone: 'cyan',
        surfaceTone: 'glass',
        density: 'airy',
      },
      content: {
        aboutTitle: 'About',
        aboutBody: 'About Acme',
        featuredLinks: [],
        follow: {
          enabled: false,
          label: 'Follow',
          text: '',
          confirmationMode: 'none',
          emailDigestDefault: true,
          placeholder: 'you@company.com',
          subscriberCount: 0,
          subscriberLabel: '0 subscribers',
        },
      },
      publishing: {
        destinationLabel: 'Hosted changelog',
        publishedUrl: 'https://acme.disco.page',
        status: 'published',
        domainStatus: 'not-configured',
      },
      highlights: [],
      latestPublishedAt: '2026-03-08T12:00:00.000Z',
    },
    widget: {
      project: 'Acme',
      count: 0,
      latest: [],
    },
  };
}

describe('worker-jobs', () => {
  test('uses stored email credentials when delivering a channel job', async () => {
    const snapshot = createSnapshot();
    let replacedSnapshot: CloudSnapshot | undefined;

    const fakeClient = {
      query: async (ref: unknown, args: Record<string, unknown>) => {
        const key = String(ref);
        if (key === 'cloud:snapshot') {
          return snapshot;
        }
        if (key === 'cloud:getChannelCredential') {
          assert.equal(args.channelId, 'channel_email');
          return {
            id: 'cred_1',
            workspaceId: 'ws_1',
            projectId: 'proj_1',
            channelId: 'channel_email',
            channelKind: 'email-digest',
            credentialKind: 'provider-token',
            encryptedValue: encryptChannelCredential(
              'resend_live_token_123456',
              'test-session-secret',
            ),
            endpointHint: 'email-token-…123456',
            status: 'configured',
            updatedAt: '2026-03-08T12:00:00.000Z',
            updatedByLabel: 'Bikram',
          };
        }
        throw new Error(`Unexpected query ref ${key}`);
      },
      mutation: async (ref: unknown, args: Record<string, unknown>) => {
        const key = String(ref);
        if (key === 'cloud:replaceSnapshot') {
          replacedSnapshot = args.snapshot as CloudSnapshot;
          return replacedSnapshot;
        }
        if (key === 'cloud:upsertPublicArtifact') {
          return { ok: true };
        }
        throw new Error(`Unexpected mutation ref ${key}`);
      },
    } as never;

    await processWorkerJob(
      fakeClient,
      {
        baseUrl: 'https://disco.test',
        convexUrl: 'https://convex.test',
        sessionSecret: 'test-session-secret',
        githubOauthClientId: 'github-client',
        githubOauthClientSecret: 'github-secret',
        githubOauthCallbackUrl: 'https://disco.test/api/auth/github/callback',
        nodeEnv: 'test',
      },
      {
        jobId: 'job_1',
        kind: 'deliver-channel',
        workspaceSlug: 'acme',
        projectSlug: 'acme',
        payload: {
          channelId: 'channel_email',
          action: 'publish',
        },
      },
      {
        now: () => '2026-03-08T13:00:00.000Z',
      },
    );

    assert.ok(replacedSnapshot);
    const deliveredChannel = replacedSnapshot.project.channels.find(
      (channel) => channel.id === 'channel_email',
    );
    assert.equal(deliveredChannel?.deliveryState, 'delivered');
    assert.match(deliveredChannel?.deliverySummary ?? '', /2 subscribers/i);
    assert.equal(replacedSnapshot.metadata?.lastGitHubSyncHeadSha, 'head_123');
    assert.equal(
      replacedSnapshot.metadata?.lastGitHubSyncAt,
      '2026-03-08T12:30:00.000Z',
    );
  });
});

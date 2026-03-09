import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { publishToChannel } from './channel-publishers';
import type { CloudSnapshot } from './cloud-store';
import type { DiscoConfig, ProjectOutputChannel } from './types';

const baseConfig: DiscoConfig = {
  productName: 'Acme',
  repoPath: '.',
};

const baseSnapshot: CloudSnapshot = {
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
    entries: [],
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
    channels: [],
    projectSetup: {
      repoConnected: true,
      deployConfigured: true,
      hostedConfigured: true,
      reviewReady: true,
      publishReady: true,
    },
    drafts: [],
    publishedEntries: [],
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

describe('channel-publishers', () => {
  test('requires a provider token for email digest delivery', async () => {
    const channel: ProjectOutputChannel = {
      id: 'channel_email',
      kind: 'email-digest',
      label: 'Email digest',
      status: 'draft',
      subscriberCount: 12,
    };

    const result = await publishToChannel(
      baseSnapshot,
      channel,
      baseConfig,
      {},
    );

    assert.equal(result.status, 'failed');
    assert.match(result.error ?? '', /email delivery credential/i);
  });

  test('prepares email digest delivery when a provider token exists', async () => {
    const channel: ProjectOutputChannel = {
      id: 'channel_email',
      kind: 'email-digest',
      label: 'Email digest',
      status: 'draft',
      subscriberCount: 12,
    };

    const result = await publishToChannel(baseSnapshot, channel, baseConfig, {
      providerToken: 'resend_live_token_123456',
    });

    assert.equal(result.status, 'delivered');
    assert.match(result.summary, /12 subscribers/i);
  });
});

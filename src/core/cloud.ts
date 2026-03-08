import type {
  CloudProject,
  DiscoFeed,
  ReviewDecision,
  Workspace,
} from './types';

export function createCloudWorkspace(name: string): Workspace {
  return {
    id: 'ws_disco_demo',
    name,
    slug: slugify(name),
    plan: 'growth',
  };
}

export function createCloudProject(feed: DiscoFeed): CloudProject {
  const workspace = createCloudWorkspace('Disco Cloud');
  const drafts = [
    {
      id: 'draft_latest',
      title: feed.entries[0]?.dayTitle ?? 'Latest shipped changes',
      shippedAt: feed.entries[0]?.shippedAt ?? feed.project.generatedAt,
      status: 'needs_review' as const,
      reviewMode: feed.project.reviewMode,
      entries: feed.entries.slice(0, 4),
    },
    {
      id: 'draft_backfill',
      title: 'Backfill candidate',
      shippedAt: feed.entries[4]?.shippedAt ?? feed.project.generatedAt,
      status: 'draft' as const,
      reviewMode: feed.project.reviewMode,
      entries: feed.entries.slice(4, 7),
    },
  ];
  const reviewQueue: ReviewDecision[] = [
    {
      id: 'review_1',
      reviewer: 'Product marketing',
      state: 'approved',
      decidedAt: new Date().toISOString(),
    },
    {
      id: 'review_2',
      reviewer: 'Engineering',
      state: 'pending',
    },
  ];

  return {
    id: 'proj_demo',
    name: feed.project.name,
    slug: feed.project.slug,
    workspace,
    repository: {
      id: 'repo_1',
      provider: 'github',
      owner: 'acme',
      name: slugify(feed.project.name),
      branch: 'main',
      status: 'connected',
    },
    environments: [
      {
        id: 'env_prod',
        name: 'Production',
        provider: feed.entries.some(
          (entry) => entry.deploy?.provider === 'vercel',
        )
          ? 'vercel'
          : feed.entries.some((entry) => entry.deploy?.provider === 'render')
            ? 'render'
            : 'none',
        shippedAccuracy: feed.overview.shippedAccuracy,
      },
    ],
    channels: [
      {
        id: 'channel_hosted',
        kind: 'hosted-page',
        label: 'Hosted changelog',
        status: 'live',
      },
      {
        id: 'channel_embed',
        kind: 'embed-feed',
        label: 'Embed feed',
        status: 'live',
      },
      {
        id: 'channel_widget',
        kind: 'widget',
        label: 'Embeddable widget',
        status: 'draft',
      },
      {
        id: 'channel_slack',
        kind: 'slack',
        label: 'Slack digest',
        status: 'live',
      },
    ],
    drafts,
    publishedEntries: feed.entries.slice(0, 3).map((entry) => ({
      id: entry.id,
      title: entry.title,
      publishedAt: feed.project.publishedAt ?? feed.project.generatedAt,
      channelKinds: ['hosted-page', 'embed-feed', 'slack'],
    })),
    reviewQueue,
    overrideRules: [
      {
        id: 'rule_visibility',
        label: 'Ignore internal observability commits',
        kind: 'ignore-commit',
        value: '\\btelemetry|metrics|observability\\b',
      },
      {
        id: 'rule_rewrite',
        label: 'Rewrite deploy-only titles',
        kind: 'rewrite-title',
        value: 'Translate infrastructure-only language into customer outcomes.',
      },
    ],
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

import { resolveWebhookFormat } from './output';
import type {
  ChannelCredentialStatus,
  CloudProject,
  CloudUser,
  CloudViewerContext,
  DiscoConfig,
  DiscoFeed,
  DraftChangelogBatch,
  GitHubAppOnboarding,
  ProjectOutputChannel,
  PublishedChangelogEntry,
  ReviewDecision,
  Workspace,
  WorkspaceMemberProfile,
  WorkspaceMembership,
} from './types';

export function createCloudWorkspace(
  name: string,
  existingWorkspace?: Workspace,
): Workspace {
  if (existingWorkspace) {
    return {
      ...existingWorkspace,
      name,
      slug: slugify(name),
    };
  }

  return {
    id: 'ws_disco_demo',
    name,
    slug: slugify(name),
    plan: 'growth',
  };
}

export function createCloudProject(
  feed: DiscoFeed,
  existingProject?: CloudProject,
  config?: DiscoConfig,
): CloudProject {
  const workspace = createCloudWorkspace(
    feed.project.name,
    existingProject?.workspace,
  );
  const repositoryName =
    existingProject?.repository.name ??
    inferRepositoryName(feed.project.targetRepo, feed.project.slug);
  const repositoryOwner =
    existingProject?.repository.owner ??
    inferRepositoryOwner(feed.project.targetRepo);
  const drafts = syncDraftsFromFeed(feed, existingProject?.drafts ?? []);
  const publishedEntries = syncPublishedEntriesFromFeed(
    feed,
    existingProject?.publishedEntries ?? [],
  );
  const reviewQueue = syncReviewQueue(
    drafts,
    existingProject?.reviewQueue ?? [],
  );
  const provider = inferEnvironmentProvider(feed, existingProject);

  return {
    id: existingProject?.id ?? 'proj_demo',
    name: feed.project.name,
    slug: feed.project.slug,
    workspace,
    workspaceMembers: existingProject?.workspaceMembers ?? [],
    repository: {
      id: existingProject?.repository.id ?? 'repo_1',
      provider:
        existingProject?.repository.provider ??
        config?.repo?.provider ??
        'local',
      owner: repositoryOwner,
      name: repositoryName,
      branch: existingProject?.repository.branch ?? 'main',
      status: existingProject?.repository.status ?? 'connected',
    },
    githubApp:
      existingProject?.githubApp ??
      createGitHubAppOnboarding(
        existingProject?.repository.provider ??
          config?.repo?.provider ??
          'local',
      ),
    environments: [
      {
        id: existingProject?.environments[0]?.id ?? 'env_prod',
        name: 'Production',
        provider,
        shippedAccuracy: feed.overview.shippedAccuracy,
      },
    ],
    channels: existingProject?.channels ?? createDefaultChannels(feed, config),
    projectSetup:
      existingProject?.projectSetup ?? createProjectSetup(feed, config),
    drafts,
    publishedEntries,
    subscribers: existingProject?.subscribers ?? [],
    reviewQueue,
    overrideRules: existingProject?.overrideRules ?? [],
  };
}

export function createGitHubAppOnboarding(
  repoProvider: CloudProject['repository']['provider'],
): GitHubAppOnboarding {
  const appSlug = 'disco';
  const installUrl = 'https://github.com/apps/disco/installations/new';

  if (repoProvider !== 'github') {
    return {
      status: 'not-configured',
      appSlug,
      appName: 'Disco GitHub App',
      installUrl,
      callbackState: undefined,
      repositorySelection: 'selected',
      selectedRepositories: [],
      webhookStatus: 'unknown',
      installStartedAt: undefined,
      lastCallbackAt: undefined,
      lastError: undefined,
    };
  }

  return {
    status: 'ready-to-install',
    appSlug,
    appName: 'Disco GitHub App',
    installUrl,
    callbackState: undefined,
    repositorySelection: 'selected',
    selectedRepositories: [],
    webhookStatus: 'missing',
    installStartedAt: undefined,
    lastCallbackAt: undefined,
    lastError: undefined,
  };
}

export function createCloudUser(existingUser?: CloudUser): CloudUser {
  if (existingUser) {
    return existingUser;
  }

  const now = new Date().toISOString();
  return {
    id: 'user_disco_demo',
    name: 'Disco Operator',
    email: 'operator@disco.local',
    authSubject: 'local:operator',
    createdAt: now,
    lastSeenAt: now,
  };
}

export function createWorkspaceMembership(
  workspace: Workspace,
  user: CloudUser,
  existingMembership?: WorkspaceMembership,
): WorkspaceMembership {
  if (existingMembership) {
    return {
      ...existingMembership,
      workspaceId: workspace.id,
      userId: user.id,
    };
  }

  return {
    id: `membership_${workspace.id}_${user.id}`,
    workspaceId: workspace.id,
    userId: user.id,
    role: 'admin',
    status: 'active',
    joinedAt: user.createdAt,
  };
}

export function createCloudViewerContext(
  project: CloudProject,
  existingViewer?: CloudViewerContext,
): CloudViewerContext {
  const user = createCloudUser(existingViewer?.user);
  const membership = createWorkspaceMembership(
    project.workspace,
    user,
    existingViewer?.membership,
  );
  const currentProject = {
    id: project.id,
    workspaceId: project.workspace.id,
    name: project.name,
    slug: project.slug,
  };

  return {
    user,
    workspace: project.workspace,
    membership,
    availableProjects:
      existingViewer?.availableProjects?.length &&
      existingViewer.availableProjects.some(
        (candidate) => candidate.id === currentProject.id,
      )
        ? existingViewer.availableProjects.map((candidate) =>
            candidate.id === currentProject.id ? currentProject : candidate,
          )
        : [currentProject],
    currentProjectId: project.id,
  };
}

export function createWorkspaceMemberProfile(
  viewer: CloudViewerContext,
  existingMember?: WorkspaceMemberProfile,
): WorkspaceMemberProfile {
  return {
    id: existingMember?.id ?? viewer.membership.id,
    name: viewer.user.name,
    email: viewer.user.email,
    role: viewer.membership.role,
    status: viewer.membership.status,
    joinedAt: existingMember?.joinedAt ?? viewer.membership.joinedAt,
    imageUrl: viewer.user.imageUrl,
    authSubject: viewer.user.authSubject,
  };
}

export function syncWorkspaceMembersWithViewer(
  members: WorkspaceMemberProfile[],
  viewer: CloudViewerContext,
): WorkspaceMemberProfile[] {
  const existingMember = members.find(
    (member) =>
      member.authSubject === viewer.user.authSubject ||
      member.email.toLowerCase() === viewer.user.email.toLowerCase(),
  );
  const syncedViewer = createWorkspaceMemberProfile(viewer, existingMember);
  const remainingMembers = members.filter(
    (member) => member.id !== existingMember?.id,
  );

  return [syncedViewer, ...remainingMembers];
}

export function getReviewDecisionIdForDraft(draftId: string) {
  return `review_for_${draftId}`;
}

function createDefaultChannels(
  feed: DiscoFeed,
  config?: DiscoConfig,
): ProjectOutputChannel[] {
  const publishedAt = feed.project.publishedAt ?? feed.project.generatedAt;
  const hostedPage = config?.outputs?.hostedPage;
  const hostedUrl = resolveHostedUrl(feed, config);
  const configuredWebhookFormat = config ? resolveWebhookFormat(config) : null;
  const channels: ProjectOutputChannel[] = [
    {
      id: 'channel_hosted',
      kind: 'hosted-page',
      label: 'Hosted changelog',
      status: hostedPage?.enabled === false ? 'draft' : 'live',
      publishStatus: hostedPage?.enabled === false ? 'draft' : 'published',
      deliveryState: hostedPage?.enabled === false ? 'idle' : 'delivered',
      deliverySummary:
        hostedPage?.enabled === false
          ? 'Hosted page is configured but not published yet.'
          : `${feed.overview.entries} changelog entries are live on the hosted page.`,
      destinationLabel: hostedPage?.customDomain
        ? hostedPage.customDomain
        : hostedPage?.subdomain
          ? `${hostedPage.subdomain}.disco.page`
          : 'Disco hosted preview',
      publishedUrl: hostedUrl,
      lastPublishedAt: hostedPage?.enabled === false ? undefined : publishedAt,
      lastDelivery:
        hostedPage?.enabled === false
          ? undefined
          : {
              id: 'delivery_hosted_initial',
              action: 'publish',
              status: 'delivered',
              summary: `${feed.overview.entries} changelog entries are live on the hosted page.`,
              at: publishedAt,
            },
      deliveryLog:
        hostedPage?.enabled === false
          ? []
          : [
              {
                id: 'delivery_hosted_initial',
                action: 'publish',
                status: 'delivered',
                summary: `${feed.overview.entries} changelog entries are live on the hosted page.`,
                at: publishedAt,
              },
            ],
      subscriberCount: 0,
      subdomain: hostedPage?.subdomain ?? feed.project.slug,
      customDomain:
        hostedPage?.customDomain ?? extractDomain(feed.project.siteUrl),
      heroOverrides: hostedPage?.hero,
      brandingOverrides: hostedPage?.branding,
    },
    {
      id: 'channel_embed',
      kind: 'embed-feed',
      label: 'Embed feed',
      status: config?.outputs?.embed?.enabled === false ? 'draft' : 'live',
      publishStatus:
        config?.outputs?.embed?.enabled === false ? 'draft' : 'published',
      deliveryState:
        config?.outputs?.embed?.enabled === false ? 'idle' : 'delivered',
      deliverySummary:
        config?.outputs?.embed?.enabled === false
          ? 'JSON feed generation is disabled.'
          : `${feed.overview.entries} entries are available in the embed feed.`,
      destinationLabel:
        config?.outputs?.embed?.json === false
          ? 'Embed feed disabled'
          : 'Product embed feed',
      lastPublishedAt:
        config?.outputs?.embed?.enabled === false ? undefined : publishedAt,
      deliveryLog: [],
    },
    {
      id: 'channel_widget',
      kind: 'widget',
      label: 'Embeddable widget',
      status: config?.outputs?.embed?.widget ? 'live' : 'draft',
      publishStatus: config?.outputs?.embed?.widget ? 'published' : 'draft',
      deliveryState: config?.outputs?.embed?.widget ? 'delivered' : 'idle',
      deliverySummary: config?.outputs?.embed?.widget
        ? 'Widget payload is ready for product embeds.'
        : 'Widget output is configured but not published yet.',
      destinationLabel: config?.outputs?.embed?.widget
        ? 'Embeddable widget ready'
        : 'Widget preview',
      lastPublishedAt: config?.outputs?.embed?.widget ? publishedAt : undefined,
      deliveryLog: [],
    },
  ];

  const notificationChannels: Array<{
    id: string;
    kind: 'slack' | 'discord' | 'email-digest';
    label: string;
    enabled: boolean;
    destinationLabel: string;
    credentialStatus: ChannelCredentialStatus;
  }> = [
    {
      id: 'channel_slack',
      kind: 'slack' as const,
      label: 'Slack digest',
      enabled: config?.outputs?.notifications?.slack ?? false,
      destinationLabel: 'Slack release digest',
      credentialStatus:
        configuredWebhookFormat === 'slack'
          ? ('configured' as const)
          : ('missing' as const),
    },
    {
      id: 'channel_discord',
      kind: 'discord' as const,
      label: 'Discord digest',
      enabled: config?.outputs?.notifications?.discord ?? false,
      destinationLabel: 'Discord release digest',
      credentialStatus:
        configuredWebhookFormat === 'discord'
          ? ('configured' as const)
          : ('missing' as const),
    },
    {
      id: 'channel_email',
      kind: 'email-digest' as const,
      label: 'Email digest',
      enabled: config?.outputs?.notifications?.emailDigest ?? false,
      destinationLabel: 'Email release digest',
      credentialStatus: 'missing' as const,
    },
  ];

  for (const channel of notificationChannels) {
    const configured = channel.credentialStatus === 'configured';
    channels.push({
      id: channel.id,
      kind: channel.kind,
      label: channel.label,
      status: configured ? (channel.enabled ? 'live' : 'draft') : 'attention',
      publishStatus: configured && channel.enabled ? 'published' : 'draft',
      deliveryState: configured && channel.enabled ? 'delivered' : 'idle',
      destinationLabel: channel.destinationLabel,
      lastPublishedAt: configured && channel.enabled ? publishedAt : undefined,
      deliveryLog: [],
      deliverySummary:
        configured && channel.enabled
          ? `Latest approved changelog has been delivered to ${channel.label.toLowerCase()}.`
          : `${channel.label} is waiting for a secure delivery credential.`,
      subscriberCount: channel.kind === 'email-digest' ? 0 : undefined,
      credentialStatus: channel.credentialStatus,
      credentialLabel:
        configured && channel.kind !== 'email-digest'
          ? 'Migrated from disco.config webhook'
          : undefined,
    });
  }

  return channels;
}

function createProjectSetup(feed: DiscoFeed, config?: DiscoConfig) {
  const repoConnected = true;
  const deployConfigured =
    (config?.deploy?.mode ?? 'git-only') !== 'manual' ||
    feed.overview.shippedAccuracy === 'deploy-correlated';
  const hostedConfigured =
    config?.outputs?.hostedPage?.enabled !== false &&
    Boolean(config?.outputs?.hostedPage?.subdomain ?? feed.project.slug);

  return {
    repoConnected,
    deployConfigured,
    hostedConfigured,
    reviewReady: feed.entries.length > 0,
    publishReady: feed.entries.length > 0 && hostedConfigured,
  };
}

function inferRepositoryOwner(targetRepo: string) {
  const normalized = targetRepo.replace(/\\/g, '/').replace(/\/+$/, '');
  const segments = normalized.split('/').filter(Boolean);

  if (segments.length >= 2) {
    const owner = segments.at(-2) ?? 'local';
    return owner === '.' || owner === '..' ? 'local' : owner;
  }

  return 'local';
}

function inferRepositoryName(targetRepo: string, fallback: string) {
  const normalized = targetRepo.replace(/\\/g, '/').replace(/\/+$/, '');
  const segments = normalized.split('/').filter(Boolean);
  return segments.at(-1) ?? fallback;
}

function inferEnvironmentProvider(
  feed: DiscoFeed,
  existingProject?: CloudProject,
) {
  const detected = feed.entries.find((entry) => entry.deploy)?.deploy?.provider;
  return detected ?? existingProject?.environments[0]?.provider ?? 'none';
}

function syncDraftsFromFeed(feed: DiscoFeed, drafts: DraftChangelogBatch[]) {
  return drafts.map((draft) => ({
    ...draft,
    title:
      draft.entries[0]?.dayTitle ??
      draft.entries[0]?.title ??
      draft.title ??
      'Fresh shipped changes',
    reviewMode: feed.project.reviewMode,
    entries: draft.entries.map((entry) => {
      const latest = feed.entries.find(
        (candidate) => candidate.id === entry.id,
      );
      return latest ?? entry;
    }),
    generatedEntries: (draft.generatedEntries ?? []).map((entry) => {
      const latest = feed.entries.find(
        (candidate) => candidate.id === entry.id,
      );
      return latest ?? entry;
    }),
  }));
}

function syncPublishedEntriesFromFeed(
  feed: DiscoFeed,
  publishedEntries: PublishedChangelogEntry[],
) {
  return publishedEntries.map((entry) => {
    const latest = feed.entries.find((candidate) => candidate.id === entry.id);

    return {
      ...entry,
      title: latest?.title ?? entry.title,
    };
  });
}

function syncReviewQueue(
  drafts: DraftChangelogBatch[],
  reviewQueue: ReviewDecision[],
) {
  const byId = new Map(reviewQueue.map((decision) => [decision.id, decision]));

  for (const draft of drafts) {
    const reviewId = getReviewDecisionIdForDraft(draft.id);
    if (!byId.has(reviewId)) {
      byId.set(reviewId, {
        id: reviewId,
        reviewer: 'Disco Cloud',
        state: draft.status === 'published' ? 'approved' : 'pending',
        decidedAt:
          draft.status === 'published' ? new Date().toISOString() : undefined,
      });
    }
  }

  return drafts.map((draft) => {
    const reviewId = getReviewDecisionIdForDraft(draft.id);
    const existing = byId.get(reviewId);

    return (
      existing ?? {
        id: reviewId,
        reviewer: 'Disco Cloud',
        state: 'pending' as const,
      }
    );
  });
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractDomain(siteUrl?: string) {
  if (!siteUrl) {
    return undefined;
  }

  try {
    return new URL(siteUrl).host;
  } catch {
    return undefined;
  }
}

function resolveHostedUrl(feed: DiscoFeed, config?: DiscoConfig) {
  const hostedPage = config?.outputs?.hostedPage;
  if (hostedPage?.customDomain) {
    return normalizeUrl(hostedPage.customDomain);
  }

  if (hostedPage?.subdomain) {
    return `https://${hostedPage.subdomain}.disco.page`;
  }

  return feed.project.siteUrl;
}

function normalizeUrl(value: string) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

import type {
  CloudProject,
  DiscoFeed,
  DraftChangelogBatch,
  PublishedChangelogEntry,
  ReviewDecision,
  Workspace,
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
    repository: {
      id: existingProject?.repository.id ?? 'repo_1',
      provider: existingProject?.repository.provider ?? 'local',
      owner: repositoryOwner,
      name: repositoryName,
      branch: existingProject?.repository.branch ?? 'main',
      status: existingProject?.repository.status ?? 'connected',
    },
    environments: [
      {
        id: existingProject?.environments[0]?.id ?? 'env_prod',
        name: 'Production',
        provider,
        shippedAccuracy: feed.overview.shippedAccuracy,
      },
    ],
    channels: existingProject?.channels ?? createDefaultChannels(),
    drafts,
    publishedEntries,
    reviewQueue,
    overrideRules: existingProject?.overrideRules ?? [],
  };
}

export function getReviewDecisionIdForDraft(draftId: string) {
  return `review_for_${draftId}`;
}

function createDefaultChannels() {
  return [
    {
      id: 'channel_hosted',
      kind: 'hosted-page' as const,
      label: 'Hosted changelog',
      status: 'live' as const,
    },
    {
      id: 'channel_embed',
      kind: 'embed-feed' as const,
      label: 'Embed feed',
      status: 'live' as const,
    },
    {
      id: 'channel_widget',
      kind: 'widget' as const,
      label: 'Embeddable widget',
      status: 'draft' as const,
    },
    {
      id: 'channel_slack',
      kind: 'slack' as const,
      label: 'Slack digest',
      status: 'draft' as const,
    },
  ];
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

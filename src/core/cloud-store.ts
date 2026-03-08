import { createCloudProject, getReviewDecisionIdForDraft } from './cloud';
import { buildHostedSurfaceModel, buildWidgetSurfaceModel } from './output';
import type {
  ApprovedEntriesDocument,
  CloudProject,
  CloudState,
  DiscoFeed,
  DraftChangelogBatch,
  HostedPageSettingsUpdate,
  OutputChannelKind,
  WritebackResult,
} from './types';
import { createApprovedEntriesDocument } from './writeback';

export interface CloudSnapshot {
  feed: DiscoFeed;
  project: CloudProject;
  approvedEntries: ApprovedEntriesDocument;
  writeback?: WritebackResult;
  hosted: ReturnType<typeof buildHostedSurfaceModel>;
  widget: ReturnType<typeof buildWidgetSurfaceModel>;
}

export function createCloudSnapshot(state: CloudState): CloudSnapshot {
  const hostedChannel = state.project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  return {
    feed: state.feed,
    project: state.project,
    approvedEntries: state.approvedEntries,
    writeback: state.lastWriteback,
    hosted: buildHostedSurfaceModel(state.feed, undefined, hostedChannel),
    widget: buildWidgetSurfaceModel(state.feed),
  };
}

export function createGeneratedDraft(state: CloudState): CloudState {
  const candidateEntries = state.feed.entries
    .filter(
      (entry) =>
        !state.project.publishedEntries.some(
          (published) => published.id === entry.id,
        ),
    )
    .slice(0, 4);
  const candidateIds = candidateEntries
    .map((entry) => entry.id)
    .sort()
    .join(',');

  if (
    candidateEntries.length === 0 ||
    state.project.drafts.some((draft) => {
      const draftIds = draft.entries
        .map((entry) => entry.id)
        .sort()
        .join(',');
      return draft.status !== 'published' && draftIds === candidateIds;
    })
  ) {
    return state;
  }

  const draft: DraftChangelogBatch = {
    id: `draft_${Date.now()}`,
    title:
      candidateEntries[0]?.dayTitle ??
      candidateEntries[0]?.title ??
      'Fresh shipped changes',
    shippedAt: candidateEntries[0]?.shippedAt ?? new Date().toISOString(),
    status: 'needs_review',
    reviewMode: state.feed.project.reviewMode,
    entries: candidateEntries,
  };
  const reviewDecisionId = getReviewDecisionIdForDraft(draft.id);

  return {
    ...state,
    project: {
      ...state.project,
      drafts: [draft, ...state.project.drafts],
      reviewQueue: [
        {
          id: reviewDecisionId,
          reviewer: 'Disco Cloud',
          state: 'pending',
        },
        ...state.project.reviewQueue,
      ],
    },
  };
}

export function approveDraft(state: CloudState, draftId: string): CloudState {
  const draft = state.project.drafts.find(
    (candidate) => candidate.id === draftId,
  );
  if (!draft) {
    return state;
  }

  const channelKinds: OutputChannelKind[] = [
    'hosted-page',
    'embed-feed',
    'slack',
  ];
  const publishedAt = new Date().toISOString();
  const reviewDecisionId = getReviewDecisionIdForDraft(draftId);
  const publishedEntries = new Map(
    state.project.publishedEntries.map((entry) => [entry.id, entry]),
  );

  for (const entry of draft.entries) {
    publishedEntries.set(entry.id, {
      id: entry.id,
      title: entry.title,
      publishedAt,
      channelKinds,
    });
  }

  return {
    feed: {
      ...state.feed,
      project: {
        ...state.feed.project,
        publishedAt,
      },
    },
    project: {
      ...state.project,
      drafts: state.project.drafts.map((candidate) =>
        candidate.id === draftId
          ? {
              ...candidate,
              status: 'published',
            }
          : candidate,
      ),
      publishedEntries: [...publishedEntries.values()]
        .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1))
        .slice(0, 8),
      reviewQueue: state.project.reviewQueue.map((decision) =>
        decision.id === reviewDecisionId
          ? {
              ...decision,
              state: 'approved',
              decidedAt: publishedAt,
            }
          : decision,
      ),
    },
    approvedEntries: state.approvedEntries,
    lastWriteback: state.lastWriteback,
    metadata: {
      ...state.metadata,
      lastPublishAt: publishedAt,
    },
  };
}

export function ingestDeployEvent(
  state: CloudState,
  event: {
    provider: CloudProject['environments'][number]['provider'];
    environment: string;
    commitHash: string;
    deployedAt: string;
    url?: string;
  },
): CloudState {
  const matchingEntryIds = state.feed.entries
    .filter((entry) =>
      matchesCommitHash(entry.id, event.commitHash, entry.sources),
    )
    .map((entry) => entry.id);

  if (matchingEntryIds.length === 0) {
    return state;
  }

  return {
    feed: {
      ...state.feed,
      overview: {
        ...state.feed.overview,
        shippedAccuracy: 'deploy-correlated',
      },
      entries: state.feed.entries.map((entry) =>
        matchingEntryIds.includes(entry.id)
          ? {
              ...entry,
              deploy: {
                ...event,
                id: `deploy_${Date.now()}`,
                status: 'success',
                inferred: false,
              },
            }
          : entry,
      ),
    },
    project: {
      ...state.project,
      environments: state.project.environments.map((environment) =>
        environment.id === 'env_prod'
          ? {
              ...environment,
              provider: event.provider,
              shippedAccuracy: 'deploy-correlated',
            }
          : environment,
      ),
    },
    approvedEntries: state.approvedEntries,
    lastWriteback: state.lastWriteback,
    metadata: state.metadata,
  };
}

export function updateHostedPageSettings(
  state: CloudState,
  settings: HostedPageSettingsUpdate,
): CloudState {
  return {
    ...state,
    project: {
      ...state.project,
      channels: state.project.channels.map((channel) => {
        if (channel.kind !== 'hosted-page') {
          return channel;
        }

        const customDomain = normalizeOptionalString(settings.customDomain);
        const subdomain = normalizeOptionalString(settings.subdomain);
        const heroOverrides = {
          ...(channel.heroOverrides ?? {}),
          ...(settings.hero ?? {}),
        };
        const brandingOverrides = {
          ...(channel.brandingOverrides ?? {}),
          ...(settings.branding ?? {}),
        };
        const themeOverrides = {
          ...(channel.themeOverrides ?? {}),
          ...(settings.theme ?? {}),
        };
        const contentOverrides = {
          ...(channel.contentOverrides ?? {}),
          ...(settings.content ?? {}),
        };

        return {
          ...channel,
          customDomain,
          subdomain,
          publishedUrl: customDomain
            ? normalizeUrl(customDomain)
            : subdomain
              ? `https://${subdomain}.disco.page`
              : channel.publishedUrl,
          destinationLabel:
            customDomain ??
            (subdomain ? `${subdomain}.disco.page` : channel.label),
          heroOverrides,
          brandingOverrides,
          themeOverrides,
          contentOverrides,
        };
      }),
    },
  };
}

export function seedCloudStateFromFeed(
  feed: DiscoFeed,
  project: CloudProject,
): CloudState {
  return {
    feed,
    project,
    approvedEntries: createApprovedEntriesDocument(feed),
    metadata: {
      stateVersion: 1,
      lastPublishAt: feed.project.publishedAt,
    },
  };
}

export function syncCloudState(
  state: CloudState,
  nextFeed: DiscoFeed,
): CloudState {
  return {
    feed: {
      ...nextFeed,
      project: {
        ...nextFeed.project,
        reviewMode: state.feed.project.reviewMode,
      },
    },
    project: createCloudProject(nextFeed, state.project),
    approvedEntries: state.approvedEntries,
    lastWriteback: state.lastWriteback,
    metadata: {
      ...state.metadata,
      lastPublishAt:
        state.metadata.lastPublishAt ?? nextFeed.project.publishedAt,
    },
  };
}

function matchesCommitHash(
  entryId: string,
  commitHash: string,
  sources: { hash: string }[],
) {
  const normalizedCommitHash = commitHash.toLowerCase();

  if (
    entryId.toLowerCase().startsWith(normalizedCommitHash) ||
    normalizedCommitHash.startsWith(entryId.toLowerCase())
  ) {
    return true;
  }

  return sources.some((source) => {
    const sourceHash = source.hash.toLowerCase();
    return (
      sourceHash.startsWith(normalizedCommitHash) ||
      normalizedCommitHash.startsWith(sourceHash)
    );
  });
}

function normalizeOptionalString(value: string | undefined) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeUrl(value: string) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

import { buildHostedSurfaceModel, buildWidgetSurfaceModel } from './output';
import type {
  ApprovedEntriesDocument,
  CloudProject,
  CloudState,
  DiscoFeed,
  DraftChangelogBatch,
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
  return {
    feed: state.feed,
    project: state.project,
    approvedEntries: state.approvedEntries,
    writeback: state.lastWriteback,
    hosted: buildHostedSurfaceModel(state.feed),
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

  if (candidateEntries.length === 0) {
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

  return {
    ...state,
    project: {
      ...state.project,
      drafts: [draft, ...state.project.drafts],
      reviewQueue: [
        {
          id: `review_${Date.now()}`,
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

  return {
    feed: {
      ...state.feed,
      project: {
        ...state.feed.project,
        publishedAt: new Date().toISOString(),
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
      publishedEntries: [
        ...draft.entries.map((entry) => ({
          id: entry.id,
          title: entry.title,
          publishedAt: new Date().toISOString(),
          channelKinds,
        })),
        ...state.project.publishedEntries,
      ].slice(0, 8),
      reviewQueue: state.project.reviewQueue.map((decision, index) =>
        index === 0
          ? {
              ...decision,
              state: 'approved',
              decidedAt: new Date().toISOString(),
            }
          : decision,
      ),
    },
    approvedEntries: state.approvedEntries,
    lastWriteback: state.lastWriteback,
    metadata: {
      ...state.metadata,
      lastPublishAt: new Date().toISOString(),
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
  return {
    feed: {
      ...state.feed,
      overview: {
        ...state.feed.overview,
        shippedAccuracy: 'deploy-correlated',
      },
      entries: state.feed.entries.map((entry, index) =>
        index === 0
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

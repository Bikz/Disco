import { createCloudProject, getReviewDecisionIdForDraft } from './cloud';
import { buildHostedSurfaceModel, buildWidgetSurfaceModel } from './output';
import type {
  ApprovedEntriesDocument,
  CloudProject,
  CloudState,
  DiscoFeed,
  DiscoSubscriber,
  DraftBatchUpdate,
  DraftChangelogBatch,
  HostedPageSettingsUpdate,
  OutputChannelKind,
  ProjectOutputChannel,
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
    generatedTitle:
      candidateEntries[0]?.dayTitle ??
      candidateEntries[0]?.title ??
      'Fresh shipped changes',
    generatedEntries: candidateEntries,
    history: [
      {
        id: `event_generated_${Date.now()}`,
        kind: 'generated',
        actor: 'Disco Cloud',
        at: new Date().toISOString(),
        summary: `Draft generated with ${candidateEntries.length} customer-facing entries.`,
      },
    ],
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

export function updateDraftBatch(
  state: CloudState,
  draftId: string,
  updates: DraftBatchUpdate,
): CloudState {
  const draft = state.project.drafts.find(
    (candidate) => candidate.id === draftId,
  );
  if (!draft) {
    throw new Error(`Draft ${draftId} not found.`);
  }

  if (draft.status === 'published') {
    throw new Error('Published drafts cannot be edited.');
  }

  const nextTitle = normalizeOptionalString(updates.title) ?? draft.title;
  const nextEntries = draft.entries.map((entry) => {
    const incoming = updates.entries?.find(
      (candidate) => candidate.id === entry.id,
    );
    if (!incoming) {
      return entry;
    }

    return {
      ...entry,
      title: normalizeOptionalString(incoming.title) ?? entry.title,
      summary: normalizeOptionalString(incoming.summary) ?? entry.summary,
    };
  });
  const editedAt = new Date().toISOString();
  const diff = summarizeDraftChanges(draft, nextTitle, nextEntries);

  if (!diff.changed) {
    return state;
  }

  return {
    ...state,
    project: {
      ...state.project,
      drafts: state.project.drafts.map((candidate) =>
        candidate.id === draftId
          ? {
              ...candidate,
              title: nextTitle,
              entries: nextEntries,
              editedAt,
              history: [
                ...(candidate.history ?? []),
                {
                  id: `event_edited_${Date.now()}`,
                  kind: 'edited',
                  actor: 'Disco Cloud',
                  at: editedAt,
                  summary: diff.summary,
                },
              ],
            }
          : candidate,
      ),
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

  const publishedAt = new Date().toISOString();
  const reviewDecisionId = getReviewDecisionIdForDraft(draftId);
  const publishedEntries = new Map(
    state.project.publishedEntries.map((entry) => [entry.id, entry]),
  );
  const channelKinds = state.project.channels
    .filter((channel) => channel.publishStatus === 'published')
    .map((channel) => channel.kind);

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
              history: [
                ...(candidate.history ?? []),
                {
                  id: `event_approved_${Date.now()}`,
                  kind: 'approved',
                  actor: 'Disco Cloud',
                  at: publishedAt,
                  summary: `Approved and published across ${channelKinds.length} channels.`,
                },
              ],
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
      channels: state.project.channels.map((channel) =>
        channel.publishStatus === 'published'
          ? {
              ...channel,
              lastPublishedAt: publishedAt,
              deliverySummary: describeChannelPublish(
                channel.kind,
                state.feed.overview.entries,
                channel.subscriberCount,
              ),
            }
          : channel,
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

export function subscribeToProject(
  state: CloudState,
  email: string,
  source: DiscoSubscriber['source'] = 'hosted-page',
): CloudState {
  const normalizedEmail = normalizeEmail(email);
  const existingSubscriber = state.project.subscribers.find(
    (subscriber) => subscriber.email === normalizedEmail,
  );
  const timestamp = new Date().toISOString();
  const subscribers: DiscoSubscriber[] = existingSubscriber
    ? state.project.subscribers.map((subscriber) =>
        subscriber.email === normalizedEmail
          ? {
              ...subscriber,
              status: 'active' as const,
              confirmedAt: subscriber.confirmedAt ?? timestamp,
            }
          : subscriber,
      )
    : [
        {
          id: createSubscriberId(normalizedEmail),
          email: normalizedEmail,
          source,
          status: 'active' as const,
          createdAt: timestamp,
          confirmedAt: timestamp,
        },
        ...state.project.subscribers,
      ];
  const activeSubscriberCount = subscribers.filter(
    (subscriber) => subscriber.status === 'active',
  ).length;

  return {
    ...state,
    project: {
      ...state.project,
      subscribers,
      channels: state.project.channels.map((channel) =>
        channel.kind === 'hosted-page' || channel.kind === 'email-digest'
          ? {
              ...channel,
              subscriberCount: activeSubscriberCount,
              deliverySummary:
                channel.kind === 'email-digest'
                  ? buildEmailDigestSummary(
                      channel.publishStatus ?? 'draft',
                      activeSubscriberCount,
                    )
                  : buildHostedPageSummary(
                      state.feed.overview.entries,
                      activeSubscriberCount,
                      channel.publishStatus ?? 'published',
                    ),
            }
          : channel,
      ),
    },
  };
}

export function publishChannel(
  state: CloudState,
  channelId: string,
  publishedAt: string,
): CloudState {
  if (state.project.publishedEntries.length === 0) {
    throw new Error('No approved changelog entries are available to publish.');
  }

  const channel = state.project.channels.find(
    (candidate) => candidate.id === channelId,
  );
  if (!channel) {
    throw new Error(`Channel ${channelId} not found.`);
  }

  return {
    ...state,
    feed: {
      ...state.feed,
      project: {
        ...state.feed.project,
        publishedAt,
      },
    },
    project: {
      ...state.project,
      channels: state.project.channels.map((candidate) =>
        candidate.id === channelId
          ? {
              ...candidate,
              status: 'live',
              publishStatus: 'published',
              lastPublishedAt: publishedAt,
              deliverySummary: describeChannelPublish(
                candidate.kind,
                state.feed.overview.entries,
                candidate.subscriberCount,
              ),
            }
          : candidate,
      ),
      publishedEntries: state.project.publishedEntries.map((entry) => ({
        ...entry,
        channelKinds: entry.channelKinds.includes(channel.kind)
          ? entry.channelKinds
          : [...entry.channelKinds, channel.kind],
      })),
    },
    metadata: {
      ...state.metadata,
      lastPublishAt: publishedAt,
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

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function createSubscriberId(email: string) {
  return `subscriber_${email.replace(/[^a-z0-9]+/g, '_')}`;
}

function describeChannelPublish(
  kind: OutputChannelKind,
  entryCount: number,
  subscriberCount?: number,
) {
  switch (kind) {
    case 'hosted-page':
      return buildHostedPageSummary(entryCount, subscriberCount, 'published');
    case 'embed-feed':
      return `${entryCount} approved changelog entries are available in the embed feed.`;
    case 'widget':
      return `${entryCount} approved changelog entries are ready in the widget payload.`;
    case 'slack':
      return `Latest approved changelog was delivered to Slack.`;
    case 'discord':
      return `Latest approved changelog was delivered to Discord.`;
    case 'email-digest':
      return buildEmailDigestSummary('published', subscriberCount ?? 0);
  }
}

function buildHostedPageSummary(
  entryCount: number,
  subscriberCount = 0,
  publishStatus: ProjectOutputChannel['publishStatus'] = 'published',
) {
  if (publishStatus !== 'published') {
    return 'Hosted page is configured but not published yet.';
  }

  if (subscriberCount > 0) {
    return `${entryCount} changelog entries are live and ${subscriberCount} followers are subscribed for updates.`;
  }

  return `${entryCount} changelog entries are live on the hosted page.`;
}

function buildEmailDigestSummary(
  publishStatus: ProjectOutputChannel['publishStatus'] = 'draft',
  subscriberCount = 0,
) {
  if (publishStatus !== 'published') {
    return subscriberCount > 0
      ? `${subscriberCount} subscribers are ready for the next email digest.`
      : 'Email digest is configured but has no subscribers yet.';
  }

  return subscriberCount > 0
    ? `Latest digest was delivered to ${subscriberCount} subscribers.`
    : 'Latest digest was published with no active subscribers.';
}

function summarizeDraftChanges(
  draft: DraftChangelogBatch,
  nextTitle: string,
  nextEntries: DraftChangelogBatch['entries'],
) {
  const titleChanged = nextTitle !== draft.title;
  let changedEntryCount = 0;
  let changedSummaryCount = 0;

  for (const nextEntry of nextEntries) {
    const currentEntry = draft.entries.find(
      (candidate) => candidate.id === nextEntry.id,
    );
    if (!currentEntry) {
      continue;
    }

    if (nextEntry.title !== currentEntry.title) {
      changedEntryCount += 1;
    }

    if (nextEntry.summary !== currentEntry.summary) {
      changedSummaryCount += 1;
    }
  }

  const parts = [
    titleChanged ? 'batch title updated' : null,
    changedEntryCount > 0
      ? `${changedEntryCount} entry title${changedEntryCount === 1 ? '' : 's'} edited`
      : null,
    changedSummaryCount > 0
      ? `${changedSummaryCount} summar${changedSummaryCount === 1 ? 'y' : 'ies'} edited`
      : null,
  ].filter(Boolean);

  return {
    changed: parts.length > 0,
    summary:
      parts.length > 0 ? `Draft refined: ${parts.join(', ')}.` : 'No changes.',
  };
}

import {
  createCloudProject,
  createCloudViewerContext,
  createGitHubAppOnboarding,
  getReviewDecisionIdForDraft,
  syncWorkspaceMembersWithViewer,
} from './cloud';
import { createCloudAuthSnapshot } from './cloud-auth';
import { createApprovedEntriesDocument } from './cloud-state';
import { buildHostedSurfaceModel, buildWidgetSurfaceModel } from './output';
import type {
  AnalyticsSummary,
  ApprovedEntriesDocument,
  ChannelDeliveryRecord,
  CloudAuthSnapshot,
  CloudJobRecord,
  CloudProject,
  CloudState,
  CloudViewerSessionUpdate,
  DiscoFeed,
  DiscoSubscriber,
  DraftBatchUpdate,
  DraftChangelogBatch,
  DraftPublishReadiness,
  DraftReviewComment,
  DraftReviewerAssignment,
  GitHubAppInstallStatus,
  GitHubAppOnboardingUpdate,
  HostedPageSettingsUpdate,
  OutputChannelKind,
  ProjectChannelCredentialUpdate,
  ProjectChannelUpdate,
  ProjectEnvironmentUpdate,
  ProjectOutputChannel,
  RepositoryConnectionUpdate,
  WebhookDeliveryRecord,
  WorkspaceMemberProfile,
  WritebackResult,
} from './types';

export interface CloudSnapshot {
  auth: CloudAuthSnapshot;
  feed: DiscoFeed;
  project: CloudProject;
  viewer: CloudState['viewer'];
  approvedEntries: ApprovedEntriesDocument;
  analytics: AnalyticsSummary;
  webhookDeliveries: WebhookDeliveryRecord[];
  jobs: CloudJobRecord[];
  writeback?: WritebackResult;
  metadata?: CloudState['metadata'];
  hosted: ReturnType<typeof buildHostedSurfaceModel>;
  widget: ReturnType<typeof buildWidgetSurfaceModel>;
}

export function createCloudSnapshot(
  state: CloudState,
  auth = createCloudAuthSnapshot('none', 'unauthenticated', 'fallback'),
): CloudSnapshot {
  const hostedChannel = state.project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  return {
    auth,
    feed: state.feed,
    project: state.project,
    viewer: state.viewer,
    approvedEntries: state.approvedEntries,
    analytics: summarizeAnalytics(state),
    webhookDeliveries: state.webhookDeliveries,
    jobs: state.jobs,
    writeback: state.lastWriteback,
    metadata: state.metadata,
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
    reviewPolicy: 'single-approval',
    assignedReviewers: [],
    reviewComments: [],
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
  draft.publishReadiness = computeDraftPublishReadiness(draft);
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
  actor = state.viewer.user.name,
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
                  actor,
                  at: editedAt,
                  summary: diff.summary,
                },
              ],
              publishReadiness: computeDraftPublishReadiness({
                ...candidate,
                title: nextTitle,
                entries: nextEntries,
              }),
            }
          : candidate,
      ),
    },
  };
}

export function assignDraftReviewers(
  state: CloudState,
  draftId: string,
  reviewers: Array<{ reviewerId: string; reviewerName: string }>,
  actor = state.viewer.user.name,
): CloudState {
  const assignedAt = new Date().toISOString();
  const assignedReviewers: DraftReviewerAssignment[] = reviewers.map(
    (reviewer) => ({
      reviewerId: reviewer.reviewerId,
      reviewerName: reviewer.reviewerName,
      state: 'pending',
      assignedAt,
    }),
  );

  return {
    ...state,
    project: {
      ...state.project,
      drafts: state.project.drafts.map((candidate) =>
        candidate.id === draftId
          ? {
              ...candidate,
              assignedReviewers,
              publishReadiness: computeDraftPublishReadiness({
                ...candidate,
                assignedReviewers,
              }),
              history: [
                ...(candidate.history ?? []),
                {
                  id: `event_reviewers_${Date.now()}`,
                  kind: 'reviewer_assigned',
                  actor,
                  at: assignedAt,
                  summary: `Assigned ${assignedReviewers.length} reviewer${assignedReviewers.length === 1 ? '' : 's'} for approval.`,
                },
              ],
            }
          : candidate,
      ),
      reviewQueue: state.project.reviewQueue.map((decision) =>
        decision.id === getReviewDecisionIdForDraft(draftId)
          ? {
              ...decision,
              reviewer:
                assignedReviewers
                  .map((reviewer) => reviewer.reviewerName)
                  .join(', ') || 'Disco Cloud',
              state: 'pending',
              decidedAt: undefined,
            }
          : decision,
      ),
    },
  };
}

export function submitDraftReview(
  state: CloudState,
  draftId: string,
  input: {
    reviewerId: string;
    reviewerName: string;
    state: 'approved' | 'changes_requested';
    note?: string;
  },
): CloudState {
  const draft = getDraftOrThrow(state, draftId);
  const decidedAt = new Date().toISOString();
  const assignedReviewers = upsertReviewerState(
    draft.assignedReviewers ?? [],
    input,
    decidedAt,
  );
  const reviewComments = [
    ...(draft.reviewComments ?? []),
    createReviewComment(
      input.reviewerName,
      input.state === 'approved' ? 'approval_note' : 'change_request',
      input.note ??
        (input.state === 'approved'
          ? 'Approved for publish.'
          : 'Changes requested before publish.'),
      decidedAt,
    ),
  ];
  const nextStatus =
    input.state === 'changes_requested' ? 'changes_requested' : draft.status;
  const draftWithReview = {
    ...draft,
    assignedReviewers,
    reviewComments,
    status: nextStatus,
  };
  const publishReadiness = computeDraftPublishReadiness(draftWithReview);

  return {
    ...state,
    project: {
      ...state.project,
      drafts: state.project.drafts.map((candidate) =>
        candidate.id === draftId
          ? {
              ...draftWithReview,
              publishReadiness,
              history: [
                ...(candidate.history ?? []),
                {
                  id: `event_review_${Date.now()}`,
                  kind:
                    input.state === 'approved'
                      ? 'approved'
                      : 'change_requested',
                  actor: input.reviewerName,
                  at: decidedAt,
                  summary:
                    input.state === 'approved'
                      ? `Approved draft for publish${input.note ? `: ${input.note}` : '.'}`
                      : `Requested changes${input.note ? `: ${input.note}` : '.'}`,
                },
              ],
            }
          : candidate,
      ),
      reviewQueue: state.project.reviewQueue.map((decision) =>
        decision.id === getReviewDecisionIdForDraft(draftId)
          ? {
              ...decision,
              reviewer: input.reviewerName,
              state:
                input.state === 'approved' && publishReadiness.ready
                  ? 'approved'
                  : input.state === 'changes_requested'
                    ? 'changes_requested'
                    : 'pending',
              decidedAt,
            }
          : decision,
      ),
    },
  };
}

export function addDraftChangeRequest(
  state: CloudState,
  draftId: string,
  input: { author: string; body: string },
): CloudState {
  const draft = getDraftOrThrow(state, draftId);
  const createdAt = new Date().toISOString();
  const reviewComments = [
    ...(draft.reviewComments ?? []),
    createReviewComment(input.author, 'change_request', input.body, createdAt),
  ];

  return {
    ...state,
    project: {
      ...state.project,
      drafts: state.project.drafts.map((candidate) =>
        candidate.id === draftId
          ? {
              ...candidate,
              status: 'changes_requested',
              reviewComments,
              publishReadiness: {
                ready: false,
                reason: 'Resolve change requests before publishing.',
              },
              history: [
                ...(candidate.history ?? []),
                {
                  id: `event_change_request_${Date.now()}`,
                  kind: 'change_requested',
                  actor: input.author,
                  at: createdAt,
                  summary: `Requested changes: ${input.body}`,
                },
              ],
            }
          : candidate,
      ),
      reviewQueue: state.project.reviewQueue.map((decision) =>
        decision.id === getReviewDecisionIdForDraft(draftId)
          ? {
              ...decision,
              reviewer: input.author,
              state: 'changes_requested',
              decidedAt: createdAt,
            }
          : decision,
      ),
    },
  };
}

export function approveDraft(
  state: CloudState,
  draftId: string,
  actor = state.viewer.user.name,
): CloudState {
  const draft = state.project.drafts.find(
    (candidate) => candidate.id === draftId,
  );
  if (!draft) {
    return state;
  }

  const publishReadiness = computeDraftPublishReadiness(draft);
  if (!publishReadiness.ready) {
    throw new Error(
      publishReadiness.reason ?? 'Draft is not ready to publish yet.',
    );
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
      drafts: state.project.drafts.map((candidate) =>
        candidate.id === draftId
          ? {
              ...candidate,
              status: 'published',
              publishReadiness,
              history: [
                ...(candidate.history ?? []),
                {
                  id: `event_approved_${Date.now()}`,
                  kind: 'approved',
                  actor,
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
    analyticsEvents: state.analyticsEvents,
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
    ...state,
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
    analyticsEvents: state.analyticsEvents,
    lastWriteback: state.lastWriteback,
    metadata: state.metadata,
  };
}

export function updateHostedPageSettings(
  state: CloudState,
  settings: HostedPageSettingsUpdate,
): CloudState {
  const hasCustomDomain = Object.hasOwn(settings, 'customDomain');
  const hasSubdomain = Object.hasOwn(settings, 'subdomain');

  return {
    ...state,
    project: {
      ...state.project,
      channels: state.project.channels.map((channel) => {
        if (channel.kind !== 'hosted-page') {
          return channel;
        }

        const customDomain = hasCustomDomain
          ? normalizeOptionalString(settings.customDomain)
          : channel.customDomain;
        const subdomain = hasSubdomain
          ? normalizeOptionalString(settings.subdomain)
          : channel.subdomain;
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
          domainStatus:
            settings.domainStatus ??
            (hasCustomDomain
              ? customDomain
                ? 'pending-verification'
                : undefined
              : channel.domainStatus),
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
  const hostedChannel = state.project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const followConfig = hostedChannel?.contentOverrides?.follow;

  if (followConfig?.enabled === false) {
    throw new Error('Subscriber capture is disabled for this hosted page.');
  }

  const existingSubscriber = state.project.subscribers.find(
    (subscriber) => subscriber.email === normalizedEmail,
  );
  const timestamp = new Date().toISOString();
  const emailDigestDefault = followConfig?.emailDigestDefault ?? true;
  const subscriberStatus =
    followConfig?.confirmationMode === 'email'
      ? ('pending_confirmation' as const)
      : ('active' as const);
  const subscribers: DiscoSubscriber[] = existingSubscriber
    ? state.project.subscribers.map((subscriber) =>
        subscriber.email === normalizedEmail
          ? {
              ...subscriber,
              status: subscriberStatus,
              confirmedAt:
                subscriberStatus === 'active'
                  ? (subscriber.confirmedAt ?? timestamp)
                  : subscriber.confirmedAt,
              unsubscribedAt: undefined,
              deliveryPreferences: {
                ...subscriber.deliveryPreferences,
                emailDigest: emailDigestDefault,
              },
            }
          : subscriber,
      )
    : [
        {
          id: createSubscriberId(normalizedEmail),
          email: normalizedEmail,
          source,
          status: subscriberStatus,
          createdAt: timestamp,
          confirmedAt: subscriberStatus === 'active' ? timestamp : undefined,
          deliveryPreferences: {
            emailDigest: emailDigestDefault,
          },
          sourceChannel: 'hosted-page',
        },
        ...state.project.subscribers,
      ];
  const activeSubscriberCount = subscribers.filter(isActiveSubscriber).length;
  const digestSubscriberCount = subscribers.filter(
    (subscriber) =>
      isActiveSubscriber(subscriber) &&
      subscriber.deliveryPreferences?.emailDigest !== false,
  ).length;

  return {
    ...state,
    analyticsEvents: [
      ...state.analyticsEvents,
      createAnalyticsEvent(state.project.id, 'follow_submit'),
      ...(subscriberStatus === 'active'
        ? [createAnalyticsEvent(state.project.id, 'subscription_success')]
        : []),
    ],
    project: {
      ...state.project,
      subscribers,
      channels: state.project.channels.map((channel) =>
        channel.kind === 'hosted-page' || channel.kind === 'email-digest'
          ? {
              ...channel,
              subscriberCount:
                channel.kind === 'email-digest'
                  ? digestSubscriberCount
                  : activeSubscriberCount,
              deliverySummary:
                channel.kind === 'email-digest'
                  ? buildEmailDigestSummary(
                      channel.publishStatus ?? 'draft',
                      digestSubscriberCount,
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

export function unsubscribeSubscriber(
  state: CloudState,
  subscriberId: string,
): CloudState {
  const timestamp = new Date().toISOString();
  const subscribers = state.project.subscribers.map((subscriber) =>
    subscriber.id === subscriberId
      ? {
          ...subscriber,
          status: 'unsubscribed' as const,
          unsubscribedAt: timestamp,
        }
      : subscriber,
  );
  const activeSubscriberCount = subscribers.filter(isActiveSubscriber).length;
  const digestSubscriberCount = subscribers.filter(
    (subscriber) =>
      isActiveSubscriber(subscriber) &&
      subscriber.deliveryPreferences?.emailDigest !== false,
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
              subscriberCount:
                channel.kind === 'email-digest'
                  ? digestSubscriberCount
                  : activeSubscriberCount,
              deliverySummary:
                channel.kind === 'email-digest'
                  ? buildEmailDigestSummary(
                      channel.publishStatus ?? 'draft',
                      digestSubscriberCount,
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
  options?: {
    action?: 'publish' | 'retry';
    status?: 'delivered' | 'failed';
    summary?: string;
    error?: string;
  },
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

  const deliveryRecord = createDeliveryRecord(
    channel.kind,
    publishedAt,
    options,
    channel.subscriberCount,
    state.feed.overview.entries,
  );

  return {
    ...state,
    analyticsEvents: [
      ...state.analyticsEvents,
      createAnalyticsEvent(
        state.project.id,
        'channel_publish',
        {
          channelId,
        },
        channel.kind,
        publishedAt,
      ),
      createAnalyticsEvent(
        state.project.id,
        deliveryRecord.status === 'delivered'
          ? 'delivery_success'
          : 'delivery_failure',
        {
          channelId,
          summary: deliveryRecord.summary,
        },
        channel.kind,
        publishedAt,
      ),
    ],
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
              deliveryState:
                deliveryRecord.status === 'delivered' ? 'delivered' : 'failed',
              lastPublishedAt: publishedAt,
              lastDelivery: deliveryRecord,
              deliveryLog: [
                ...(candidate.deliveryLog ?? []),
                deliveryRecord,
              ].slice(-10),
              deliverySummary: deliveryRecord.summary,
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

export function getChannelDeliveryLog(
  state: CloudState,
  channelId: string,
): ChannelDeliveryRecord[] {
  return (
    state.project.channels.find((channel) => channel.id === channelId)
      ?.deliveryLog ?? []
  );
}

export function updateProjectSetup(
  state: CloudState,
  updates: Partial<CloudProject['projectSetup']>,
): CloudState {
  const projectSetup = {
    ...state.project.projectSetup,
    ...updates,
  };

  return {
    ...state,
    project: {
      ...state.project,
      projectSetup,
    },
  };
}

export function updateViewerSession(
  state: CloudState,
  updates: CloudViewerSessionUpdate,
): CloudState {
  const now = new Date().toISOString();
  const nextName = normalizeOptionalString(updates.name);
  const nextEmail = normalizeOptionalString(updates.email);
  const nextImageUrl = normalizeOptionalString(updates.imageUrl);
  const nextAuthSubject = normalizeOptionalString(updates.authSubject);

  const viewer = {
    ...state.viewer,
    user: {
      ...state.viewer.user,
      name: nextName ?? state.viewer.user.name,
      email: nextEmail ?? state.viewer.user.email,
      imageUrl: nextImageUrl ?? state.viewer.user.imageUrl,
      authSubject: nextAuthSubject ?? state.viewer.user.authSubject,
      lastSeenAt: now,
    },
    membership: {
      ...state.viewer.membership,
      role: updates.role ?? state.viewer.membership.role,
    },
  };

  return {
    ...state,
    viewer,
    project: {
      ...state.project,
      workspaceMembers: syncWorkspaceMembersWithViewer(
        state.project.workspaceMembers,
        viewer,
      ),
    },
  };
}

export function inviteWorkspaceMember(
  state: CloudState,
  invitation: {
    name: string;
    email: string;
    role: CloudProject['workspaceMembers'][number]['role'];
  },
): CloudState {
  const email = invitation.email.trim().toLowerCase();
  const name = invitation.name.trim();
  if (!email || !name) {
    return state;
  }

  const existingMember = state.project.workspaceMembers.find(
    (member) => member.email.toLowerCase() === email,
  );
  const nextMember: WorkspaceMemberProfile = {
    ...existingMember,
    id: existingMember?.id ?? `workspace_member_${Date.now()}`,
    name,
    email,
    role: invitation.role,
    status: existingMember?.status === 'active' ? 'active' : 'invited',
    joinedAt: existingMember?.joinedAt ?? new Date().toISOString(),
  };

  return {
    ...state,
    project: {
      ...state.project,
      workspaceMembers: [
        nextMember,
        ...state.project.workspaceMembers.filter(
          (member) => member.id !== existingMember?.id,
        ),
      ],
    },
  };
}

export function updateWorkspaceMemberRole(
  state: CloudState,
  memberId: string,
  role: CloudProject['workspaceMembers'][number]['role'],
): CloudState {
  const currentViewerMember = state.project.workspaceMembers.find(
    (member) => member.id === memberId,
  );

  if (!currentViewerMember) {
    throw new Error(`Workspace member ${memberId} not found.`);
  }

  const project = {
    ...state.project,
    workspaceMembers: state.project.workspaceMembers.map((member) =>
      member.id === memberId ? { ...member, role } : member,
    ),
  };
  const viewer =
    currentViewerMember.authSubject === state.viewer.user.authSubject ||
    currentViewerMember.email.toLowerCase() ===
      state.viewer.user.email.toLowerCase()
      ? {
          ...state.viewer,
          membership: {
            ...state.viewer.membership,
            role,
          },
        }
      : state.viewer;

  return {
    ...state,
    project,
    viewer,
  };
}

export function updateRepositoryConnection(
  state: CloudState,
  updates: RepositoryConnectionUpdate,
): CloudState {
  const nextProvider = updates.provider ?? state.project.repository.provider;
  const repository = {
    ...state.project.repository,
    provider: nextProvider,
    owner:
      normalizeOptionalString(updates.owner) ?? state.project.repository.owner,
    name:
      normalizeOptionalString(updates.name) ?? state.project.repository.name,
    branch:
      normalizeOptionalString(updates.branch) ??
      state.project.repository.branch,
  };
  const repoConnected =
    repository.owner.trim().length > 0 &&
    repository.name.trim().length > 0 &&
    repository.branch.trim().length > 0;
  const providerChanged = nextProvider !== state.project.repository.provider;
  const githubApp: CloudState['project']['githubApp'] = providerChanged
    ? nextProvider === 'github'
      ? {
          ...createGitHubAppOnboarding(nextProvider),
          ...state.project.githubApp,
          status:
            state.project.githubApp.status === 'installed'
              ? 'installed'
              : 'ready-to-install',
          webhookStatus:
            state.project.githubApp.status === 'installed'
              ? state.project.githubApp.webhookStatus
              : 'missing',
        }
      : createGitHubAppOnboarding(nextProvider)
    : state.project.githubApp;

  return {
    ...state,
    project: {
      ...state.project,
      repository: {
        ...repository,
        status: repoConnected ? 'connected' : 'attention',
      },
      githubApp,
      projectSetup: {
        ...state.project.projectSetup,
        repoConnected,
        reviewReady: repoConnected || state.project.projectSetup.reviewReady,
      },
    },
  };
}

export function updateGitHubAppOnboarding(
  state: CloudState,
  updates: GitHubAppOnboardingUpdate,
): CloudState {
  const current = state.project.githubApp;
  const normalizedRepositories =
    updates.selectedRepositories?.map((repository) => repository.trim()) ?? [];
  const nextSelection =
    updates.repositorySelection ?? current.repositorySelection;
  const nextStatus: GitHubAppInstallStatus =
    state.project.repository.provider !== 'github'
      ? 'not-configured'
      : (updates.status ?? current.status);
  const nextWebhookStatus =
    state.project.repository.provider !== 'github'
      ? 'unknown'
      : (updates.webhookStatus ?? current.webhookStatus);

  return {
    ...state,
    project: {
      ...state.project,
      githubApp: {
        ...current,
        status: nextStatus,
        appSlug: normalizeOptionalString(updates.appSlug) ?? current.appSlug,
        appName: normalizeOptionalString(updates.appName) ?? current.appName,
        installUrl:
          normalizeOptionalString(updates.installUrl) ?? current.installUrl,
        callbackState:
          updates.callbackState === ''
            ? undefined
            : (normalizeOptionalString(updates.callbackState) ??
              current.callbackState),
        installationId:
          normalizeOptionalString(updates.installationId) ??
          current.installationId,
        accountLogin:
          normalizeOptionalString(updates.accountLogin) ?? current.accountLogin,
        accountType:
          updates.accountType === 'organization' ||
          updates.accountType === 'user'
            ? updates.accountType
            : current.accountType,
        repositorySelection: nextSelection,
        selectedRepositories:
          updates.selectedRepositories === undefined
            ? current.selectedRepositories
            : nextSelection === 'all'
              ? []
              : [...new Set(normalizedRepositories.filter(Boolean))],
        webhookStatus: nextWebhookStatus,
        installStartedAt:
          normalizeOptionalString(updates.installStartedAt) ??
          current.installStartedAt,
        installedAt:
          normalizeOptionalString(updates.installedAt) ?? current.installedAt,
        lastCallbackAt:
          normalizeOptionalString(updates.lastCallbackAt) ??
          current.lastCallbackAt,
        lastSyncedAt:
          normalizeOptionalString(updates.lastSyncedAt) ?? current.lastSyncedAt,
        lastError:
          updates.lastError === ''
            ? undefined
            : (normalizeOptionalString(updates.lastError) ?? current.lastError),
      },
    },
  };
}

export function prepareGitHubAppInstall(
  state: CloudState,
  input: {
    startedAt?: string;
  } = {},
): CloudState {
  if (state.project.repository.provider !== 'github') {
    return state;
  }

  const startedAt = input.startedAt ?? new Date().toISOString();
  const callbackState = crypto.randomUUID();
  const installUrl = buildGitHubInstallUrl(
    state.project.githubApp.installUrl,
    callbackState,
  );

  return updateGitHubAppOnboarding(state, {
    status: 'installing',
    installUrl,
    callbackState,
    installStartedAt: startedAt,
    lastError: '',
  });
}

export function completeGitHubAppInstall(
  state: CloudState,
  input: {
    callbackState?: string;
    installationId?: string;
    accountLogin?: string;
    accountType?: 'user' | 'organization';
    completedAt?: string;
  },
): CloudState {
  if (state.project.repository.provider !== 'github') {
    return state;
  }

  const completedAt = input.completedAt ?? new Date().toISOString();
  const current = state.project.githubApp;
  const callbackMatches =
    typeof current.callbackState === 'string' &&
    typeof input.callbackState === 'string' &&
    current.callbackState === input.callbackState;
  const installationId = normalizeOptionalString(input.installationId);

  if (!callbackMatches || !installationId) {
    return updateGitHubAppOnboarding(state, {
      status: 'attention',
      lastCallbackAt: completedAt,
      lastError: !callbackMatches
        ? 'GitHub install callback state did not match the prepared install session.'
        : 'GitHub install callback did not include an installation id.',
    });
  }

  return updateGitHubAppOnboarding(state, {
    status: 'installed',
    callbackState: '',
    installationId,
    accountLogin: normalizeOptionalString(input.accountLogin),
    accountType: input.accountType,
    webhookStatus: 'ready',
    installedAt: completedAt,
    lastCallbackAt: completedAt,
    lastSyncedAt: completedAt,
    lastError: '',
  });
}

export function updateProjectEnvironment(
  state: CloudState,
  updates: ProjectEnvironmentUpdate,
): CloudState {
  const environmentId = updates.id ?? state.project.environments[0]?.id;
  const nextProvider =
    updates.provider ?? state.project.environments[0]?.provider ?? 'none';
  const deployConfigured = nextProvider !== 'none';

  return {
    ...state,
    project: {
      ...state.project,
      environments: state.project.environments.map((environment) =>
        environment.id === environmentId
          ? {
              ...environment,
              name: normalizeOptionalString(updates.name) ?? environment.name,
              provider: nextProvider,
              shippedAccuracy: deployConfigured
                ? 'deploy-correlated'
                : 'git-inferred',
            }
          : environment,
      ),
      projectSetup: {
        ...state.project.projectSetup,
        deployConfigured,
      },
    },
  };
}

export function updateProjectChannelSettings(
  state: CloudState,
  updates: ProjectChannelUpdate,
): CloudState {
  return {
    ...state,
    project: {
      ...state.project,
      channels: state.project.channels.map((channel) => {
        if (channel.id !== updates.id) {
          return channel;
        }

        const destinationLabel =
          normalizeOptionalString(updates.destinationLabel) ??
          channel.destinationLabel;
        const publishedUrl =
          normalizeOptionalString(updates.publishedUrl) ?? channel.publishedUrl;
        const credentialStatus =
          updates.credentialStatus ?? channel.credentialStatus;
        const credentialLabel =
          normalizeOptionalString(updates.credentialLabel) ??
          channel.credentialLabel;
        const credentialUpdatedAt =
          normalizeOptionalString(updates.credentialUpdatedAt) ??
          channel.credentialUpdatedAt;
        const credentialUpdatedBy =
          normalizeOptionalString(updates.credentialUpdatedBy) ??
          channel.credentialUpdatedBy;
        const credentialEndpointHint =
          normalizeOptionalString(updates.credentialEndpointHint) ??
          channel.credentialEndpointHint;
        const requiresDestination =
          channel.kind === 'slack' ||
          channel.kind === 'discord' ||
          channel.kind === 'email-digest';
        const requiresCredential =
          channel.kind === 'slack' ||
          channel.kind === 'discord' ||
          channel.kind === 'email-digest';
        const configured =
          (!requiresDestination ||
            (destinationLabel?.trim().length ?? 0) > 0 ||
            (publishedUrl?.trim().length ?? 0) > 0) &&
          (!requiresCredential || credentialStatus === 'configured');

        return {
          ...channel,
          destinationLabel,
          publishedUrl,
          credentialStatus,
          credentialLabel,
          credentialUpdatedAt,
          credentialUpdatedBy,
          credentialEndpointHint,
          status:
            channel.publishStatus === 'published'
              ? channel.status
              : configured
                ? 'draft'
                : 'attention',
        };
      }),
    },
  };
}

export function updateProjectChannelCredential(
  state: CloudState,
  updates: ProjectChannelCredentialUpdate & {
    credentialLabel?: string;
    endpointHint?: string;
    status?: 'missing' | 'configured' | 'invalid';
    updatedAt: string;
    updatedBy?: string;
  },
): CloudState {
  return {
    ...state,
    project: {
      ...state.project,
      channels: state.project.channels.map((channel) => {
        if (channel.id !== updates.id) {
          return channel;
        }

        const credentialStatus =
          updates.status ??
          (updates.clear || !normalizeOptionalString(updates.secretValue)
            ? ('missing' as const)
            : ('configured' as const));
        const hasDestination =
          (channel.destinationLabel?.trim().length ?? 0) > 0 ||
          (channel.publishedUrl?.trim().length ?? 0) > 0;
        const configured =
          channel.kind === 'slack' ||
          channel.kind === 'discord' ||
          channel.kind === 'email-digest'
            ? credentialStatus === 'configured' && hasDestination
            : hasDestination;

        return {
          ...channel,
          credentialStatus,
          credentialLabel:
            credentialStatus === 'configured'
              ? updates.credentialLabel
              : undefined,
          credentialEndpointHint:
            credentialStatus === 'configured' || credentialStatus === 'invalid'
              ? updates.endpointHint
              : undefined,
          credentialUpdatedAt: updates.updatedAt,
          credentialUpdatedBy: updates.updatedBy,
          status:
            channel.publishStatus === 'published'
              ? channel.status
              : configured
                ? 'draft'
                : 'attention',
        };
      }),
    },
  };
}

export function recordAnalyticsEvent(
  state: CloudState,
  input: {
    kind: CloudState['analyticsEvents'][number]['kind'];
    channelKind?: OutputChannelKind;
    metadata?: Record<string, string | number | boolean>;
    occurredAt?: string;
  },
): CloudState {
  return {
    ...state,
    analyticsEvents: [
      ...state.analyticsEvents,
      createAnalyticsEvent(
        state.project.id,
        input.kind,
        input.metadata,
        input.channelKind,
        input.occurredAt,
      ),
    ],
  };
}

export function queueGitHubWebhookDelivery(
  state: CloudState,
  input: {
    deliveryId: string;
    event: string;
    repository?: string;
    ref?: string;
    compareBaseSha?: string;
    compareHeadSha?: string;
    signatureStatus?: WebhookDeliveryRecord['signatureStatus'];
    receivedAt?: string;
    queueJobs?: boolean;
    note?: string;
  },
): CloudState {
  if (
    state.webhookDeliveries.some(
      (delivery) => delivery.deliveryId === input.deliveryId,
    )
  ) {
    return state;
  }

  const receivedAt = input.receivedAt ?? new Date().toISOString();
  const jobs =
    input.queueJobs === false
      ? []
      : createJobsForWebhook(input.deliveryId, input.event, receivedAt);
  const delivery: WebhookDeliveryRecord = {
    id: `webhook_${input.deliveryId}`,
    provider: 'github',
    deliveryId: input.deliveryId,
    event: input.event,
    repository: input.repository,
    ref: input.ref,
    compareBaseSha: normalizeOptionalString(input.compareBaseSha),
    compareHeadSha: normalizeOptionalString(input.compareHeadSha),
    receivedAt,
    status: jobs.length === 0 ? 'received' : 'queued',
    signatureStatus: input.signatureStatus ?? 'skipped',
    jobIds: jobs.map((job) => job.id),
    note:
      input.note ??
      (jobs.length === 0
        ? 'No automation is configured for this event yet.'
        : `Queued ${jobs.length} automation job${jobs.length === 1 ? '' : 's'}.`),
  };

  return {
    ...state,
    webhookDeliveries: [delivery, ...state.webhookDeliveries].slice(0, 20),
    jobs: [...jobs, ...state.jobs].slice(0, 40),
  };
}

export function runQueuedJobs(
  state: CloudState,
  at = new Date().toISOString(),
): CloudState {
  let nextState = state;
  const queuedJobs = nextState.jobs.filter((job) => job.status === 'queued');

  for (const job of queuedJobs) {
    nextState = transitionJob(nextState, job.id, {
      status: 'running',
      startedAt: at,
    });

    try {
      if (job.kind === 'sync-project') {
        nextState = syncCloudState(nextState, nextState.feed);
      }

      if (job.kind === 'generate-draft') {
        nextState = createGeneratedDraft(nextState);
      }

      nextState = transitionJob(nextState, job.id, {
        status: 'completed',
        completedAt: at,
        summary:
          job.kind === 'sync-project'
            ? 'Synchronized the current project feed from a webhook trigger.'
            : 'Generated a draft from the queued webhook trigger.',
      });
    } catch (error) {
      nextState = transitionJob(nextState, job.id, {
        status: 'failed',
        completedAt: at,
        error: error instanceof Error ? error.message : 'Unknown job failure.',
      });
    }
  }

  return {
    ...nextState,
    webhookDeliveries: nextState.webhookDeliveries.map((delivery) => {
      if (
        !delivery.jobIds.some((jobId) =>
          queuedJobs.some((queuedJob) => queuedJob.id === jobId),
        )
      ) {
        return delivery;
      }

      const deliveryJobs = nextState.jobs.filter((job) =>
        delivery.jobIds.includes(job.id),
      );
      const failedJob = deliveryJobs.find((job) => job.status === 'failed');
      return {
        ...delivery,
        status: failedJob
          ? 'failed'
          : deliveryJobs.every((job) => job.status === 'completed')
            ? 'processed'
            : 'queued',
        note: failedJob
          ? failedJob.error
          : `Processed ${deliveryJobs.length} queued job${deliveryJobs.length === 1 ? '' : 's'}.`,
      };
    }),
  };
}

export function seedCloudStateFromFeed(
  feed: DiscoFeed,
  project: CloudProject,
): CloudState {
  const viewer = createCloudViewerContext(project);
  return {
    feed,
    project: {
      ...project,
      workspaceMembers: syncWorkspaceMembersWithViewer(
        project.workspaceMembers,
        viewer,
      ),
    },
    viewer,
    approvedEntries: createApprovedEntriesDocument(feed),
    webhookDeliveries: [],
    jobs: [],
    analyticsEvents: [],
    metadata: {
      stateVersion: 1,
      lastPublishAt: feed.project.publishedAt,
      lastGitHubSyncAt: undefined,
      lastGitHubSyncHeadSha: undefined,
    },
  };
}

export function syncCloudState(
  state: CloudState,
  nextFeed: DiscoFeed,
): CloudState {
  const project = createCloudProject(nextFeed, state.project);
  const viewer = createCloudViewerContext(project, state.viewer);
  const syncedProject = {
    ...project,
    workspaceMembers: syncWorkspaceMembersWithViewer(
      project.workspaceMembers,
      viewer,
    ),
  };

  return {
    feed: {
      ...nextFeed,
      project: {
        ...nextFeed.project,
        reviewMode: state.feed.project.reviewMode,
      },
    },
    project: syncedProject,
    viewer,
    approvedEntries: state.approvedEntries,
    webhookDeliveries: state.webhookDeliveries,
    jobs: state.jobs,
    analyticsEvents: state.analyticsEvents,
    lastWriteback: state.lastWriteback,
    metadata: {
      ...state.metadata,
      lastPublishAt:
        state.metadata.lastPublishAt ?? nextFeed.project.publishedAt,
      lastGitHubSyncAt: state.metadata.lastGitHubSyncAt,
      lastGitHubSyncHeadSha: state.metadata.lastGitHubSyncHeadSha,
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

function buildGitHubInstallUrl(
  currentUrl: string | undefined,
  callbackState: string,
) {
  const baseUrl =
    currentUrl && currentUrl.trim().length > 0
      ? currentUrl
      : 'https://github.com/apps/disco/installations/new';
  const url = new URL(baseUrl);
  url.searchParams.set('state', callbackState);
  return url.toString();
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

function isActiveSubscriber(subscriber: DiscoSubscriber) {
  return subscriber.status === 'active';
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

function getDraftOrThrow(state: CloudState, draftId: string) {
  const draft = state.project.drafts.find(
    (candidate) => candidate.id === draftId,
  );
  if (!draft) {
    throw new Error(`Draft ${draftId} not found.`);
  }

  return draft;
}

function upsertReviewerState(
  reviewers: DraftReviewerAssignment[],
  input: {
    reviewerId: string;
    reviewerName: string;
    state: 'approved' | 'changes_requested';
    note?: string;
  },
  decidedAt: string,
) {
  const existing = reviewers.some(
    (reviewer) => reviewer.reviewerId === input.reviewerId,
  );
  const nextReviewers = existing
    ? reviewers.map((reviewer) =>
        reviewer.reviewerId === input.reviewerId
          ? {
              ...reviewer,
              reviewerName: input.reviewerName,
              state: input.state,
              decidedAt,
              note: input.note,
            }
          : reviewer,
      )
    : [
        ...reviewers,
        {
          reviewerId: input.reviewerId,
          reviewerName: input.reviewerName,
          state: input.state,
          assignedAt: decidedAt,
          decidedAt,
          note: input.note,
        },
      ];

  return nextReviewers;
}

function createReviewComment(
  author: string,
  kind: DraftReviewComment['kind'],
  body: string,
  createdAt: string,
): DraftReviewComment {
  return {
    id: `comment_${createdAt}_${Math.random().toString(36).slice(2, 8)}`,
    author,
    kind,
    body,
    createdAt,
  };
}

function computeDraftPublishReadiness(
  draft: DraftChangelogBatch,
): DraftPublishReadiness {
  const reviewers = draft.assignedReviewers ?? [];

  if (reviewers.some((reviewer) => reviewer.state === 'changes_requested')) {
    return {
      ready: false,
      reason: 'Resolve requested changes before publishing.',
    };
  }

  if (reviewers.length === 0) {
    return {
      ready: true,
    };
  }

  if ((draft.reviewPolicy ?? 'single-approval') === 'all-assigned-reviewers') {
    const allApproved = reviewers.every(
      (reviewer) => reviewer.state === 'approved',
    );
    return allApproved
      ? { ready: true }
      : {
          ready: false,
          reason: 'All assigned reviewers must approve before publishing.',
        };
  }

  const anyApproved = reviewers.some(
    (reviewer) => reviewer.state === 'approved',
  );
  return anyApproved
    ? { ready: true }
    : {
        ready: false,
        reason:
          'At least one assigned reviewer must approve before publishing.',
      };
}

function createDeliveryRecord(
  kind: OutputChannelKind,
  at: string,
  options:
    | {
        action?: 'publish' | 'retry';
        status?: 'delivered' | 'failed';
        summary?: string;
        error?: string;
      }
    | undefined,
  subscriberCount: number | undefined,
  entryCount: number,
): ChannelDeliveryRecord {
  const status = options?.status ?? 'delivered';

  return {
    id: `delivery_${kind}_${Date.now()}`,
    action: options?.action ?? 'publish',
    status,
    summary:
      options?.summary ??
      describeChannelPublish(kind, entryCount, subscriberCount),
    at,
    error: options?.error,
  };
}

function createJobsForWebhook(
  deliveryId: string,
  event: string,
  createdAt: string,
): CloudJobRecord[] {
  if (event !== 'push') {
    return [];
  }

  return [
    createJob('sync-project', deliveryId, createdAt),
    createJob('generate-draft', deliveryId, createdAt),
  ];
}

function createJob(
  kind: CloudJobRecord['kind'],
  deliveryId: string,
  createdAt: string,
): CloudJobRecord {
  return {
    id: `job_${kind}_${deliveryId}_${Date.now()}`,
    kind,
    status: 'queued',
    source: 'webhook',
    deliveryId,
    createdAt,
    summary:
      kind === 'sync-project'
        ? 'Queued project sync from GitHub webhook.'
        : 'Queued draft generation from GitHub webhook.',
  };
}

function transitionJob(
  state: CloudState,
  jobId: string,
  updates: Partial<CloudJobRecord>,
): CloudState {
  return {
    ...state,
    jobs: state.jobs.map((job) =>
      job.id === jobId
        ? {
            ...job,
            ...updates,
          }
        : job,
    ),
  };
}

function createAnalyticsEvent(
  projectId: string,
  kind: CloudState['analyticsEvents'][number]['kind'],
  metadata?: Record<string, string | number | boolean>,
  channelKind?: OutputChannelKind,
  occurredAt = new Date().toISOString(),
) {
  return {
    id: `analytics_${kind}_${Date.now()}`,
    projectId,
    kind,
    channelKind,
    metadata,
    occurredAt,
  };
}

export function summarizeAnalytics(state: CloudState): AnalyticsSummary {
  return state.analyticsEvents.reduce<AnalyticsSummary>(
    (summary, event) => {
      switch (event.kind) {
        case 'page_view':
          summary.pageViews += 1;
          break;
        case 'featured_link_click':
          summary.featuredLinkClicks += 1;
          break;
        case 'follow_submit':
          summary.followSubmits += 1;
          break;
        case 'subscription_success':
          summary.subscriptions += 1;
          break;
        case 'channel_publish':
          summary.channelPublishes += 1;
          break;
        case 'delivery_success':
          summary.deliverySuccesses += 1;
          break;
        case 'delivery_failure':
          summary.deliveryFailures += 1;
          break;
      }

      return summary;
    },
    {
      pageViews: 0,
      featuredLinkClicks: 0,
      followSubmits: 0,
      subscriptions: 0,
      channelPublishes: 0,
      deliverySuccesses: 0,
      deliveryFailures: 0,
    },
  );
}

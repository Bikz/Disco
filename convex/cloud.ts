import {
  type AnyDataModel,
  type GenericMutationCtx,
  type GenericQueryCtx,
  mutationGeneric,
  queryGeneric,
} from 'convex/server';
import { v } from 'convex/values';
import type { CloudSnapshot } from '../src/core/cloud-store';
import {
  addDraftChangeRequest,
  assignDraftReviewers,
  createCloudSnapshot,
  createGeneratedDraft,
  getChannelDeliveryLog,
  ingestDeployEvent,
  publishChannel as publishCloudChannelState,
  recordAnalyticsEvent,
  submitDraftReview,
  subscribeToProject,
  summarizeAnalytics,
  syncCloudState,
  unsubscribeSubscriber,
  updateDraftBatch,
  updateProjectSetup,
} from '../src/core/cloud-store';
import type {
  ChannelDeliveryRecord,
  CloudState,
  OutputChannelKind,
} from '../src/core/types';

const SNAPSHOT_KEY = 'default';
const query = queryGeneric;
const mutation = mutationGeneric;
type CloudReadCtx = Pick<GenericQueryCtx<AnyDataModel>, 'db'>;
type CloudWriteCtx = Pick<GenericMutationCtx<AnyDataModel>, 'db'>;

export const snapshot = query({
  args: {},
  handler: async (ctx: GenericQueryCtx<AnyDataModel>) => {
    const document = await getSnapshotDocument(ctx);
    if (!document) {
      return null;
    }

    return createCloudSnapshot(document.state as CloudState);
  },
});

export const analytics = query({
  args: {},
  handler: async (ctx: GenericQueryCtx<AnyDataModel>) => {
    const document = await getSnapshotDocument(ctx);
    if (!document) {
      return null;
    }

    return summarizeAnalytics(document.state as CloudState);
  },
});

export const channelDeliveries = query({
  args: {
    channelId: v.string(),
  },
  handler: async (
    ctx: GenericQueryCtx<AnyDataModel>,
    args: { channelId: string },
  ) => {
    const document = await getSnapshotDocument(ctx);
    if (!document) {
      return [];
    }

    return getChannelDeliveryLog(document.state as CloudState, args.channelId);
  },
});

export const bootstrap = mutation({
  args: {
    snapshot: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { snapshot: CloudSnapshot },
  ) => {
    const existing = await getSnapshotDocument(ctx);
    if (existing) {
      return createCloudSnapshot(existing.state as CloudState);
    }

    const state = snapshotToState(args.snapshot as CloudSnapshot);
    await ctx.db.insert('cloudSnapshots', {
      key: SNAPSHOT_KEY,
      state,
      updatedAt: new Date().toISOString(),
    });

    return createCloudSnapshot(state);
  },
});

export const replaceSnapshot = mutation({
  args: {
    snapshot: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { snapshot: CloudSnapshot },
  ) =>
    mutateState(ctx, (state) =>
      replaceStateFromSnapshot(state, args.snapshot as CloudSnapshot),
    ),
});

export const syncProject = mutation({
  args: {
    feed: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { feed: CloudState['feed'] },
  ) => mutateState(ctx, (state) => syncCloudState(state, args.feed)),
});

export const generateDraft = mutation({
  args: {},
  handler: async (ctx: GenericMutationCtx<AnyDataModel>) =>
    mutateState(ctx, (state) => createGeneratedDraft(state)),
});

export const updateDraft = mutation({
  args: {
    draftId: v.string(),
    updates: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { draftId: string; updates: Parameters<typeof updateDraftBatch>[2] },
  ) =>
    mutateState(ctx, (state) =>
      updateDraftBatch(state, args.draftId, args.updates),
    ),
});

export const assignReviewers = mutation({
  args: {
    draftId: v.string(),
    reviewers: v.array(
      v.object({
        reviewerId: v.string(),
        reviewerName: v.string(),
      }),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      draftId: string;
      reviewers: Array<{ reviewerId: string; reviewerName: string }>;
    },
  ) =>
    mutateState(ctx, (state) =>
      assignDraftReviewers(state, args.draftId, args.reviewers),
    ),
});

export const submitReview = mutation({
  args: {
    draftId: v.string(),
    reviewerId: v.string(),
    reviewerName: v.string(),
    state: v.union(v.literal('approved'), v.literal('changes_requested')),
    note: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      draftId: string;
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
  ) =>
    mutateState(ctx, (state) =>
      submitDraftReview(state, args.draftId, {
        reviewerId: args.reviewerId,
        reviewerName: args.reviewerName,
        state: args.state,
        note: args.note,
      }),
    ),
});

export const addChangeRequest = mutation({
  args: {
    draftId: v.string(),
    author: v.string(),
    body: v.string(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { draftId: string; author: string; body: string },
  ) =>
    mutateState(ctx, (state) =>
      addDraftChangeRequest(state, args.draftId, {
        author: args.author,
        body: args.body,
      }),
    ),
});

export const subscribe = mutation({
  args: {
    email: v.string(),
    source: v.optional(v.union(v.literal('hosted-page'), v.literal('manual'))),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { email: string; source?: 'hosted-page' | 'manual' },
  ) =>
    mutateState(ctx, (state) =>
      subscribeToProject(state, args.email, args.source ?? 'hosted-page'),
    ),
});

export const unsubscribe = mutation({
  args: {
    subscriberId: v.string(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { subscriberId: string },
  ) =>
    mutateState(ctx, (state) =>
      unsubscribeSubscriber(state, args.subscriberId),
    ),
});

export const recordEvent = mutation({
  args: {
    kind: v.union(
      v.literal('page_view'),
      v.literal('featured_link_click'),
      v.literal('follow_submit'),
      v.literal('subscription_success'),
      v.literal('channel_publish'),
      v.literal('delivery_success'),
      v.literal('delivery_failure'),
    ),
    channelKind: v.optional(
      v.union(
        v.literal('hosted-page'),
        v.literal('embed-feed'),
        v.literal('widget'),
        v.literal('slack'),
        v.literal('discord'),
        v.literal('email-digest'),
      ),
    ),
    metadata: v.optional(v.any()),
    occurredAt: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      kind:
        | 'page_view'
        | 'featured_link_click'
        | 'follow_submit'
        | 'subscription_success'
        | 'channel_publish'
        | 'delivery_success'
        | 'delivery_failure';
      channelKind?: OutputChannelKind;
      metadata?: Record<string, string | number | boolean>;
      occurredAt?: string;
    },
  ) =>
    mutateState(ctx, (state) =>
      recordAnalyticsEvent(state, {
        kind: args.kind,
        channelKind: args.channelKind,
        metadata: args.metadata,
        occurredAt: args.occurredAt,
      }),
    ),
});

export const createProject = mutation({
  args: {
    name: v.optional(v.string()),
    slug: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { name?: string; slug?: string },
  ) =>
    mutateState(ctx, (state) => ({
      ...state,
      project: {
        ...state.project,
        name: args.name?.trim() ? args.name : state.project.name,
        slug: args.slug?.trim() ? args.slug : state.project.slug,
      },
    })),
});

export const markRepositoryConnected = mutation({
  args: {},
  handler: async (ctx: GenericMutationCtx<AnyDataModel>) =>
    mutateState(ctx, (state) =>
      updateProjectSetup(state, {
        repoConnected: true,
        reviewReady: true,
      }),
    ),
});

export const markDeployConfigured = mutation({
  args: {},
  handler: async (ctx: GenericMutationCtx<AnyDataModel>) =>
    mutateState(ctx, (state) =>
      updateProjectSetup(state, {
        deployConfigured: true,
      }),
    ),
});

export const markChannelsConfigured = mutation({
  args: {},
  handler: async (ctx: GenericMutationCtx<AnyDataModel>) =>
    mutateState(ctx, (state) =>
      updateProjectSetup(state, {
        hostedConfigured: true,
        publishReady: true,
      }),
    ),
});

export const ingestDeploy = mutation({
  args: {
    event: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      event: {
        provider: OutputChannelKind | 'vercel' | 'render' | 'generic' | 'none';
        environment: string;
        commitHash?: string;
        deployedAt?: string;
        url?: string;
      };
    },
  ) =>
    mutateState(ctx, (state) => {
      if (!args.event.commitHash || !args.event.deployedAt) {
        throw new Error('Deploy events require commitHash and deployedAt.');
      }

      return ingestDeployEvent(state, {
        provider:
          args.event.provider === 'vercel' ||
          args.event.provider === 'render' ||
          args.event.provider === 'generic' ||
          args.event.provider === 'none'
            ? args.event.provider
            : 'generic',
        environment: args.event.environment,
        commitHash: args.event.commitHash,
        deployedAt: args.event.deployedAt,
        url: args.event.url,
      });
    }),
});

export const publishChannel = mutation({
  args: {
    channelId: v.string(),
    action: v.union(v.literal('publish'), v.literal('retry')),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { channelId: string; action: 'publish' | 'retry' },
  ) =>
    mutateState(ctx, (state) => {
      const channel = state.project.channels.find(
        (candidate) => candidate.id === args.channelId,
      );
      if (!channel) {
        throw new Error(`Channel ${args.channelId} not found.`);
      }

      return publishCloudChannelState(
        state,
        args.channelId,
        new Date().toISOString(),
        createDeliveryRecord(state, channel.kind, args.action),
      );
    }),
});

async function mutateState(
  ctx: CloudWriteCtx,
  apply: (state: CloudState) => CloudState,
) {
  const document = await requireSnapshotDocument(ctx);
  const nextState = apply(document.state as CloudState);
  await ctx.db.patch(document._id, {
    state: nextState,
    updatedAt: new Date().toISOString(),
  });
  return createCloudSnapshot(nextState);
}

async function getSnapshotDocument(ctx: CloudReadCtx) {
  const documents = await ctx.db.query('cloudSnapshots').collect();
  return documents.find((document) => document.key === SNAPSHOT_KEY) ?? null;
}

async function requireSnapshotDocument(ctx: CloudReadCtx) {
  const document = await getSnapshotDocument(ctx);
  if (!document) {
    throw new Error('Convex cloud state has not been bootstrapped yet.');
  }
  return document;
}

function snapshotToState(snapshot: CloudSnapshot): CloudState {
  return {
    feed: snapshot.feed,
    project: snapshot.project,
    approvedEntries: snapshot.approvedEntries,
    analyticsEvents: [],
    lastWriteback: snapshot.writeback,
    metadata: {
      stateVersion: 1,
      lastPublishAt:
        snapshot.writeback?.publishedAt ?? snapshot.feed.project.publishedAt,
    },
  };
}

function replaceStateFromSnapshot(
  previousState: CloudState,
  snapshot: CloudSnapshot,
): CloudState {
  return {
    ...previousState,
    feed: snapshot.feed,
    project: snapshot.project,
    approvedEntries: snapshot.approvedEntries,
    lastWriteback: snapshot.writeback,
    metadata: {
      ...previousState.metadata,
      lastPublishAt:
        snapshot.writeback?.publishedAt ?? snapshot.feed.project.publishedAt,
    },
  };
}

function createDeliveryRecord(
  state: CloudState,
  channelKind: OutputChannelKind,
  action: ChannelDeliveryRecord['action'],
): Omit<ChannelDeliveryRecord, 'id' | 'at'> {
  if (channelKind === 'hosted-page') {
    return {
      action,
      status: 'delivered',
      summary: `${state.feed.overview.entries} changelog entries are live on the hosted page.`,
    };
  }

  if (channelKind === 'embed-feed') {
    return {
      action,
      status: 'delivered',
      summary: `${state.feed.overview.entries} entries are available in the embed feed.`,
    };
  }

  if (channelKind === 'widget') {
    return {
      action,
      status: 'delivered',
      summary: `${state.feed.overview.entries} entries are available in the widget payload.`,
    };
  }

  if (channelKind === 'email-digest') {
    const activeSubscribers = state.project.subscribers.filter(
      (subscriber) =>
        subscriber.status === 'active' &&
        subscriber.deliveryPreferences?.emailDigest !== false,
    );
    return {
      action,
      status: 'delivered',
      summary:
        activeSubscribers.length > 0
          ? `Prepared email digest for ${activeSubscribers.length} subscribers.`
          : 'Prepared email digest with no active subscribers.',
    };
  }

  return {
    action,
    status: 'failed',
    summary: `${channelKind} delivery is not configured in Convex yet.`,
    error:
      'Use the local Disco API for secret-backed webhook delivery until Convex delivery actions are wired.',
  };
}

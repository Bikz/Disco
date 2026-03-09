import {
  type AnyDataModel,
  type GenericMutationCtx,
  type GenericQueryCtx,
  mutationGeneric,
  queryGeneric,
} from 'convex/server';
import { v } from 'convex/values';
import {
  assertCanPerform,
  type CloudCapability,
} from '../src/core/authorization';
import {
  createCloudViewerContext,
  syncWorkspaceMembersWithViewer,
} from '../src/core/cloud';
import {
  canClaimWorkspaceOwnership,
  createCloudAuthSnapshot,
} from '../src/core/cloud-auth';
import type { CloudSnapshot } from '../src/core/cloud-store';
import {
  addDraftChangeRequest,
  assignDraftReviewers,
  completeGitHubAppInstall,
  createCloudSnapshot,
  createGeneratedDraft,
  getChannelDeliveryLog,
  ingestDeployEvent,
  inviteWorkspaceMember,
  prepareGitHubAppInstall,
  publishChannel as publishCloudChannelState,
  queueGitHubWebhookDelivery,
  recordAnalyticsEvent,
  runQueuedJobs,
  submitDraftReview,
  subscribeToProject,
  summarizeAnalytics,
  syncCloudState,
  unsubscribeSubscriber,
  updateDraftBatch,
  updateGitHubAppOnboarding,
  updateProjectChannelSettings,
  updateProjectEnvironment,
  updateProjectSetup,
  updateRepositoryConnection,
  updateViewerSession as updateViewerSessionState,
  updateWorkspaceMemberRole,
} from '../src/core/cloud-store';
import type {
  ChannelDeliveryRecord,
  CloudState,
  CloudViewerContext,
  GitHubAppOnboardingUpdate,
  OutputChannelKind,
  ProjectChannelUpdate,
  ProjectEnvironmentUpdate,
  RepositoryConnectionUpdate,
} from '../src/core/types';

const query = queryGeneric;
const mutation = mutationGeneric;
type CloudReadCtx = Pick<GenericQueryCtx<AnyDataModel>, 'db' | 'auth'>;
type CloudWriteCtx = Pick<GenericMutationCtx<AnyDataModel>, 'db' | 'auth'>;
type HostedIdentity = NonNullable<
  Awaited<ReturnType<GenericQueryCtx<AnyDataModel>['auth']['getUserIdentity']>>
>;
const scopeArgs = {
  workspaceSlug: v.optional(v.string()),
  projectSlug: v.optional(v.string()),
};

export const snapshot = query({
  args: scopeArgs,
  handler: async (
    ctx: GenericQueryCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) => {
    const document = await getSnapshotDocument(ctx, args);
    if (!document) {
      return null;
    }

    return await createScopedSnapshot(ctx, document.state as CloudState);
  },
});

export const analytics = query({
  args: scopeArgs,
  handler: async (
    ctx: GenericQueryCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) => {
    const document = await getSnapshotDocument(ctx, args);
    if (!document) {
      return null;
    }

    return summarizeAnalytics(document.state as CloudState);
  },
});

export const channelDeliveries = query({
  args: {
    ...scopeArgs,
    channelId: v.string(),
  },
  handler: async (
    ctx: GenericQueryCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string; channelId: string },
  ) => {
    const document = await getSnapshotDocument(ctx, args);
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
    const existing = await getSnapshotDocument(ctx, {
      workspaceSlug: args.snapshot.project.workspace.slug,
      projectSlug: args.snapshot.project.slug,
    });
    if (existing) {
      return await createScopedSnapshot(ctx, existing.state as CloudState);
    }

    const state = await ensureEntitiesFromState(
      ctx,
      snapshotToState(args.snapshot as CloudSnapshot),
    );
    await ctx.db.insert('cloudSnapshots', {
      key: createSnapshotKey(state.project.workspace.slug, state.project.slug),
      workspaceSlug: state.project.workspace.slug,
      projectSlug: state.project.slug,
      state,
      updatedAt: new Date().toISOString(),
    });

    return await createScopedSnapshot(ctx, state);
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
    mutateState(
      ctx,
      {
        workspaceSlug: args.snapshot.project.workspace.slug,
        projectSlug: args.snapshot.project.slug,
      },
      (state) =>
        replaceStateFromSnapshot(state, args.snapshot as CloudSnapshot),
    ),
});

export const syncProject = mutation({
  args: {
    ...scopeArgs,
    feed: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      feed: CloudState['feed'];
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.sync', (state) =>
      syncCloudState(state, args.feed),
    ),
});

export const updateViewerSession = mutation({
  args: {
    ...scopeArgs,
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    authSubject: v.optional(v.string()),
    role: v.optional(
      v.union(
        v.literal('viewer'),
        v.literal('editor'),
        v.literal('publisher'),
        v.literal('admin'),
      ),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      name?: string;
      email?: string;
      imageUrl?: string;
      authSubject?: string;
      role?: CloudState['viewer']['membership']['role'];
    },
  ) =>
    mutateState(ctx, args, (state) =>
      updateViewerSessionState(state, {
        name: args.name,
        email: args.email,
        imageUrl: args.imageUrl,
        authSubject: args.authSubject,
        role: args.role,
      }),
    ),
});

export const inviteWorkspaceMemberMutation = mutation({
  args: {
    ...scopeArgs,
    name: v.string(),
    email: v.string(),
    role: v.union(
      v.literal('viewer'),
      v.literal('editor'),
      v.literal('publisher'),
      v.literal('admin'),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      name: string;
      email: string;
      role: CloudState['viewer']['membership']['role'];
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      inviteWorkspaceMember(state, {
        name: args.name,
        email: args.email,
        role: args.role,
      }),
    ),
});

export const updateWorkspaceMemberRoleMutation = mutation({
  args: {
    ...scopeArgs,
    memberId: v.string(),
    role: v.union(
      v.literal('viewer'),
      v.literal('editor'),
      v.literal('publisher'),
      v.literal('admin'),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      memberId: string;
      role: CloudState['viewer']['membership']['role'];
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateWorkspaceMemberRole(state, args.memberId, args.role),
    ),
});

export const syncHostedIdentity = mutation({
  args: scopeArgs,
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) => {
    const identity = await requireHostedIdentity(ctx);
    const document = await requireSnapshotDocument(ctx, args);
    const nextState = await ensureEntitiesFromState(
      ctx,
      applyHostedIdentity(document.state as CloudState, identity),
    );

    await ctx.db.patch(document._id, {
      key: createSnapshotKey(
        nextState.project.workspace.slug,
        nextState.project.slug,
      ),
      workspaceSlug: nextState.project.workspace.slug,
      projectSlug: nextState.project.slug,
      state: nextState,
      updatedAt: new Date().toISOString(),
    });

    return await createScopedSnapshot(ctx, nextState);
  },
});

export const generateDraft = mutation({
  args: scopeArgs,
  handler: async (ctx: GenericMutationCtx<AnyDataModel>) =>
    mutateStateWithCapability(ctx, {}, 'draft.generate', (state) =>
      createGeneratedDraft(state),
    ),
});

export const updateDraft = mutation({
  args: {
    ...scopeArgs,
    draftId: v.string(),
    updates: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      updates: Parameters<typeof updateDraftBatch>[2];
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'draft.edit', (state) =>
      updateDraftBatch(
        state,
        args.draftId,
        args.updates,
        state.viewer.user.name,
      ),
    ),
});

export const assignReviewers = mutation({
  args: {
    ...scopeArgs,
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
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      reviewers: Array<{ reviewerId: string; reviewerName: string }>;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'draft.assign', (state) =>
      assignDraftReviewers(
        state,
        args.draftId,
        args.reviewers,
        state.viewer.user.name,
      ),
    ),
});

export const submitReview = mutation({
  args: {
    ...scopeArgs,
    draftId: v.string(),
    reviewerId: v.string(),
    reviewerName: v.string(),
    state: v.union(v.literal('approved'), v.literal('changes_requested')),
    note: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'draft.review', (state) =>
      submitDraftReview(state, args.draftId, {
        reviewerId: state.viewer.user.id,
        reviewerName: state.viewer.user.name,
        state: args.state,
        note: args.note,
      }),
    ),
});

export const addChangeRequest = mutation({
  args: {
    ...scopeArgs,
    draftId: v.string(),
    author: v.string(),
    body: v.string(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      author: string;
      body: string;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'draft.review', (state) =>
      addDraftChangeRequest(state, args.draftId, {
        author: state.viewer.user.name,
        body: args.body,
      }),
    ),
});

export const subscribe = mutation({
  args: {
    ...scopeArgs,
    email: v.string(),
    source: v.optional(v.union(v.literal('hosted-page'), v.literal('manual'))),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      email: string;
      source?: 'hosted-page' | 'manual';
    },
  ) =>
    mutateState(ctx, args, (state) =>
      subscribeToProject(state, args.email, args.source ?? 'hosted-page'),
    ),
});

export const unsubscribe = mutation({
  args: {
    ...scopeArgs,
    subscriberId: v.string(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      subscriberId: string;
    },
  ) =>
    mutateState(ctx, args, (state) =>
      unsubscribeSubscriber(state, args.subscriberId),
    ),
});

export const recordEvent = mutation({
  args: {
    ...scopeArgs,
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
      workspaceSlug?: string;
      projectSlug?: string;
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
    mutateState(ctx, args, (state) =>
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
    ...scopeArgs,
    name: v.optional(v.string()),
    slug: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      name?: string;
      slug?: string;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.identity', (state) => ({
      ...state,
      project: {
        ...state.project,
        name: args.name?.trim() ? args.name : state.project.name,
        slug: args.slug?.trim() ? args.slug : state.project.slug,
      },
    })),
});

export const updateRepository = mutation({
  args: {
    ...scopeArgs,
    provider: v.optional(
      v.union(v.literal('github'), v.literal('gitlab'), v.literal('local')),
    ),
    owner: v.optional(v.string()),
    name: v.optional(v.string()),
    branch: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      provider?: RepositoryConnectionUpdate['provider'];
      owner?: string;
      name?: string;
      branch?: string;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateRepositoryConnection(state, {
        provider: args.provider,
        owner: args.owner,
        name: args.name,
        branch: args.branch,
      }),
    ),
});

export const updateDeploy = mutation({
  args: {
    ...scopeArgs,
    id: v.optional(v.string()),
    name: v.optional(v.string()),
    provider: v.optional(
      v.union(
        v.literal('vercel'),
        v.literal('render'),
        v.literal('generic'),
        v.literal('none'),
      ),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      id?: string;
      name?: string;
      provider?: ProjectEnvironmentUpdate['provider'];
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateProjectEnvironment(state, {
        id: args.id,
        name: args.name,
        provider: args.provider,
      }),
    ),
});

export const updateGitHubApp = mutation({
  args: {
    ...scopeArgs,
    status: v.optional(
      v.union(
        v.literal('not-configured'),
        v.literal('ready-to-install'),
        v.literal('installing'),
        v.literal('installed'),
        v.literal('attention'),
      ),
    ),
    appSlug: v.optional(v.string()),
    appName: v.optional(v.string()),
    installUrl: v.optional(v.string()),
    callbackState: v.optional(v.string()),
    installationId: v.optional(v.string()),
    accountLogin: v.optional(v.string()),
    accountType: v.optional(
      v.union(v.literal('user'), v.literal('organization')),
    ),
    repositorySelection: v.optional(
      v.union(v.literal('selected'), v.literal('all')),
    ),
    selectedRepositories: v.optional(v.array(v.string())),
    webhookStatus: v.optional(
      v.union(v.literal('unknown'), v.literal('ready'), v.literal('missing')),
    ),
    installStartedAt: v.optional(v.string()),
    installedAt: v.optional(v.string()),
    lastCallbackAt: v.optional(v.string()),
    lastSyncedAt: v.optional(v.string()),
    lastError: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      status?: GitHubAppOnboardingUpdate['status'];
      appSlug?: string;
      appName?: string;
      installUrl?: string;
      callbackState?: string;
      installationId?: string;
      accountLogin?: string;
      accountType?: 'user' | 'organization';
      repositorySelection?: 'selected' | 'all';
      selectedRepositories?: string[];
      webhookStatus?: GitHubAppOnboardingUpdate['webhookStatus'];
      installStartedAt?: string;
      installedAt?: string;
      lastCallbackAt?: string;
      lastSyncedAt?: string;
      lastError?: string;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateGitHubAppOnboarding(state, {
        status: args.status,
        appSlug: args.appSlug,
        appName: args.appName,
        installUrl: args.installUrl,
        callbackState: args.callbackState,
        installationId: args.installationId,
        accountLogin: args.accountLogin,
        accountType: args.accountType,
        repositorySelection: args.repositorySelection,
        selectedRepositories: args.selectedRepositories,
        webhookStatus: args.webhookStatus,
        installStartedAt: args.installStartedAt,
        installedAt: args.installedAt,
        lastCallbackAt: args.lastCallbackAt,
        lastSyncedAt: args.lastSyncedAt,
        lastError: args.lastError,
      }),
    ),
});

export const startGitHubInstall = mutation({
  args: scopeArgs,
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      prepareGitHubAppInstall(state),
    ),
});

export const completeGitHubInstall = mutation({
  args: {
    ...scopeArgs,
    state: v.optional(v.string()),
    installationId: v.optional(v.string()),
    accountLogin: v.optional(v.string()),
    accountType: v.optional(
      v.union(v.literal('user'), v.literal('organization')),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      state?: string;
      installationId?: string;
      accountLogin?: string;
      accountType?: 'user' | 'organization';
    },
  ) =>
    mutateState(ctx, args, (currentState) =>
      completeGitHubAppInstall(currentState, {
        callbackState: args.state,
        installationId: args.installationId,
        accountLogin: args.accountLogin,
        accountType: args.accountType,
      }),
    ),
});

export const updateChannel = mutation({
  args: {
    ...scopeArgs,
    channelId: v.string(),
    destinationLabel: v.optional(v.string()),
    publishedUrl: v.optional(v.string()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
      destinationLabel?: string;
      publishedUrl?: string;
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateProjectChannelSettings(state, {
        id: args.channelId,
        destinationLabel: args.destinationLabel,
        publishedUrl: args.publishedUrl,
      } satisfies ProjectChannelUpdate),
    ),
});

export const markRepositoryConnected = mutation({
  args: scopeArgs,
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateProjectSetup(state, {
        repoConnected: true,
        reviewReady: true,
      }),
    ),
});

export const markDeployConfigured = mutation({
  args: scopeArgs,
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateProjectSetup(state, {
        deployConfigured: true,
      }),
    ),
});

export const markChannelsConfigured = mutation({
  args: scopeArgs,
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.setup', (state) =>
      updateProjectSetup(state, {
        hostedConfigured: true,
        publishReady: true,
      }),
    ),
});

export const ingestDeploy = mutation({
  args: {
    ...scopeArgs,
    event: v.any(),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      event: {
        provider: OutputChannelKind | 'vercel' | 'render' | 'generic' | 'none';
        environment: string;
        commitHash?: string;
        deployedAt?: string;
        url?: string;
      };
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.deploy', (state) => {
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
    ...scopeArgs,
    channelId: v.string(),
    action: v.union(v.literal('publish'), v.literal('retry')),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
      action: 'publish' | 'retry';
    },
  ) =>
    mutateStateWithCapability(ctx, args, 'channel.publish', (state) => {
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

export const ingestGitHubWebhook = mutation({
  args: {
    ...scopeArgs,
    deliveryId: v.string(),
    event: v.string(),
    repository: v.optional(v.string()),
    ref: v.optional(v.string()),
    signatureStatus: v.optional(
      v.union(
        v.literal('skipped'),
        v.literal('verified'),
        v.literal('invalid'),
      ),
    ),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      deliveryId: string;
      event: string;
      repository?: string;
      ref?: string;
      signatureStatus?: 'skipped' | 'verified' | 'invalid';
    },
  ) =>
    mutateState(ctx, args, (state) =>
      queueGitHubWebhookDelivery(state, {
        deliveryId: args.deliveryId,
        event: args.event,
        repository: args.repository,
        ref: args.ref,
        signatureStatus: args.signatureStatus,
      }),
    ),
});

export const runJobs = mutation({
  args: scopeArgs,
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: { workspaceSlug?: string; projectSlug?: string },
  ) =>
    mutateStateWithCapability(ctx, args, 'project.sync', (state) =>
      runQueuedJobs(state),
    ),
});

async function mutateState(
  ctx: CloudWriteCtx,
  scope: {
    workspaceSlug?: string;
    projectSlug?: string;
  },
  apply: (state: CloudState) => CloudState,
) {
  const document = await requireSnapshotDocument(ctx, scope);
  const nextState = await ensureEntitiesFromState(
    ctx,
    apply(document.state as CloudState),
  );
  await ctx.db.patch(document._id, {
    key: createSnapshotKey(
      nextState.project.workspace.slug,
      nextState.project.slug,
    ),
    workspaceSlug: nextState.project.workspace.slug,
    projectSlug: nextState.project.slug,
    state: nextState,
    updatedAt: new Date().toISOString(),
  });
  return await createScopedSnapshot(ctx, nextState);
}

async function mutateStateWithCapability(
  ctx: CloudWriteCtx,
  scope: {
    workspaceSlug?: string;
    projectSlug?: string;
  },
  capability: CloudCapability,
  apply: (state: CloudState) => CloudState,
) {
  return mutateState(ctx, scope, (state) => {
    assertCanPerform(state.viewer.membership.role, capability);
    return apply(state);
  });
}

async function getSnapshotDocument(
  ctx: CloudReadCtx,
  scope?: {
    workspaceSlug?: string;
    projectSlug?: string;
  },
) {
  const documents = await ctx.db.query('cloudSnapshots').collect();
  const scoped = documents.find((document) => {
    if (
      scope?.workspaceSlug &&
      document.workspaceSlug !== scope.workspaceSlug
    ) {
      return false;
    }

    if (scope?.projectSlug && document.projectSlug !== scope.projectSlug) {
      return false;
    }

    return true;
  });

  return scoped ?? documents[0] ?? null;
}

async function requireSnapshotDocument(
  ctx: CloudReadCtx,
  scope?: {
    workspaceSlug?: string;
    projectSlug?: string;
  },
) {
  const document = await getSnapshotDocument(ctx, scope);
  if (!document) {
    throw new Error('Convex cloud state has not been bootstrapped yet.');
  }
  return document;
}

function snapshotToState(snapshot: CloudSnapshot): CloudState {
  return {
    feed: snapshot.feed,
    project: snapshot.project,
    viewer: snapshot.viewer,
    approvedEntries: snapshot.approvedEntries,
    webhookDeliveries: snapshot.webhookDeliveries,
    jobs: snapshot.jobs,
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
    viewer: snapshot.viewer,
    approvedEntries: snapshot.approvedEntries,
    webhookDeliveries: snapshot.webhookDeliveries,
    jobs: snapshot.jobs,
    lastWriteback: snapshot.writeback,
    metadata: {
      ...previousState.metadata,
      lastPublishAt:
        snapshot.writeback?.publishedAt ?? snapshot.feed.project.publishedAt,
    },
  };
}

async function createScopedSnapshot(ctx: CloudReadCtx, state: CloudState) {
  const identity = await getHostedIdentity(ctx);
  const hostedViewer = identity
    ? await resolveHostedViewerContext(ctx, state, identity)
    : null;
  const viewer = hostedViewer ?? (await hydrateViewerContext(ctx, state));

  return createCloudSnapshot(
    {
      ...state,
      viewer,
    },
    createCloudAuthSnapshot(
      identity ? 'convex' : 'none',
      identity ? 'authenticated' : 'unauthenticated',
      hostedViewer ? 'hosted' : 'fallback',
      identity?.tokenIdentifier,
    ),
  );
}

async function hydrateViewerContext(
  ctx: CloudReadCtx,
  state: CloudState,
): Promise<CloudViewerContext> {
  const workspaces = await ctx.db.query('workspaces').collect();
  const workspaceRecord =
    workspaces.find((record) => record.slug === state.project.workspace.slug) ??
    null;
  const workspaceId = workspaceRecord
    ? String(workspaceRecord._id)
    : state.project.workspace.id;
  const projects = await ctx.db.query('projects').collect();
  const availableProjects = projects
    .filter((record) => String(record.workspaceId) === workspaceId)
    .map((record) => ({
      id: String(record._id),
      workspaceId,
      name: record.name,
      slug: record.slug,
    }));
  const viewer = createCloudViewerContext(state.project, state.viewer);

  return {
    ...viewer,
    workspace: {
      ...viewer.workspace,
      id: workspaceId,
    },
    availableProjects:
      availableProjects.length > 0
        ? availableProjects
        : viewer.availableProjects,
    currentProjectId: state.project.id,
  };
}

async function getHostedIdentity(ctx: CloudReadCtx) {
  return (await ctx.auth.getUserIdentity()) ?? null;
}

async function requireHostedIdentity(ctx: CloudWriteCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error('Hosted authentication is required for this action.');
  }
  return identity;
}

async function resolveHostedViewerContext(
  ctx: CloudReadCtx,
  state: CloudState,
  identity: HostedIdentity,
): Promise<CloudViewerContext | null> {
  const workspaces = await ctx.db.query('workspaces').collect();
  const workspaceRecord =
    workspaces.find((record) => record.slug === state.project.workspace.slug) ??
    null;

  if (!workspaceRecord) {
    return null;
  }

  const users = await ctx.db.query('users').collect();
  const userRecord =
    users.find(
      (record) =>
        record.authSubject === identity.tokenIdentifier ||
        record.email.toLowerCase() === normalizeEmail(identity.email),
    ) ?? null;

  if (!userRecord) {
    return null;
  }

  const memberships = await ctx.db.query('workspaceMembers').collect();
  const membershipRecord =
    memberships.find(
      (record) =>
        String(record.workspaceId) === String(workspaceRecord._id) &&
        String(record.userId) === String(userRecord._id),
    ) ?? null;

  if (!membershipRecord) {
    return null;
  }

  const projects = await ctx.db.query('projects').collect();
  const availableProjects = projects
    .filter(
      (record) => String(record.workspaceId) === String(workspaceRecord._id),
    )
    .map((record) => ({
      id: String(record._id),
      workspaceId: String(workspaceRecord._id),
      name: record.name,
      slug: record.slug,
    }));
  const currentProject =
    availableProjects.find((project) => project.slug === state.project.slug) ??
    availableProjects[0];

  if (!currentProject) {
    return null;
  }

  return {
    user: {
      id: String(userRecord._id),
      name: userRecord.name,
      email: userRecord.email,
      imageUrl: userRecord.imageUrl,
      authSubject: userRecord.authSubject,
      createdAt: userRecord.createdAt,
      lastSeenAt: userRecord.lastSeenAt,
    },
    workspace: {
      id: String(workspaceRecord._id),
      name: workspaceRecord.name,
      slug: workspaceRecord.slug,
      plan: workspaceRecord.plan,
    },
    membership: {
      id: String(membershipRecord._id),
      workspaceId: String(workspaceRecord._id),
      userId: String(userRecord._id),
      role: membershipRecord.role,
      status: membershipRecord.status,
      joinedAt: membershipRecord.joinedAt,
    },
    availableProjects,
    currentProjectId: currentProject.id,
  };
}

function applyHostedIdentity(
  state: CloudState,
  identity: HostedIdentity,
): CloudState {
  const nextAuthSubject = identity.tokenIdentifier;
  const nextEmail =
    normalizeEmail(identity.email) ?? state.viewer.user.email.toLowerCase();
  const nextName =
    firstNonEmpty(
      identity.name,
      [identity.givenName, identity.familyName].filter(Boolean).join(' '),
      nextEmail.split('@')[0],
      state.viewer.user.name,
    ) ?? state.viewer.user.name;
  const nextImageUrl = firstNonEmpty(
    identity.pictureUrl,
    state.viewer.user.imageUrl,
  );

  const viewer: CloudViewerContext = {
    ...state.viewer,
    user: {
      ...state.viewer.user,
      name: nextName,
      email: nextEmail,
      imageUrl: nextImageUrl,
      authSubject: nextAuthSubject,
    },
    membership: {
      ...state.viewer.membership,
      role: state.viewer.membership.role ?? 'admin',
      status: 'active' as const,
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

function normalizeEmail(email?: string | null) {
  return typeof email === 'string' && email.trim().length > 0
    ? email.trim().toLowerCase()
    : undefined;
}

function firstNonEmpty(...values: Array<string | undefined>) {
  return values.find(
    (value) => typeof value === 'string' && value.trim().length > 0,
  );
}

async function ensureEntitiesFromState(
  ctx: CloudWriteCtx,
  state: CloudState,
): Promise<CloudState> {
  const now = new Date().toISOString();
  const users = await ctx.db.query('users').collect();
  const normalizedViewerEmail = state.viewer.user.email.trim().toLowerCase();
  let userRecord =
    users.find(
      (record) =>
        (state.viewer.user.authSubject &&
          record.authSubject === state.viewer.user.authSubject) ||
        record.email.toLowerCase() === normalizedViewerEmail,
    ) ?? null;

  if (!userRecord) {
    const userId = await ctx.db.insert('users', {
      authSubject: state.viewer.user.authSubject,
      email: normalizedViewerEmail,
      name: state.viewer.user.name,
      imageUrl: state.viewer.user.imageUrl,
      createdAt: state.viewer.user.createdAt,
      lastSeenAt: now,
    });
    userRecord = {
      _id: userId,
      authSubject: state.viewer.user.authSubject,
      email: state.viewer.user.email,
      name: state.viewer.user.name,
      imageUrl: state.viewer.user.imageUrl,
      createdAt: state.viewer.user.createdAt,
      lastSeenAt: now,
      currentWorkspaceId: undefined,
    };
  } else {
    await ctx.db.patch(userRecord._id, {
      authSubject: state.viewer.user.authSubject ?? userRecord.authSubject,
      email: normalizedViewerEmail,
      name: state.viewer.user.name,
      imageUrl: state.viewer.user.imageUrl,
      lastSeenAt: now,
    });
    userRecord = {
      ...userRecord,
      authSubject: state.viewer.user.authSubject ?? userRecord.authSubject,
      email: normalizedViewerEmail,
      name: state.viewer.user.name,
      imageUrl: state.viewer.user.imageUrl,
      lastSeenAt: now,
    };
  }

  const workspaces = await ctx.db.query('workspaces').collect();
  let workspaceRecord =
    workspaces.find((record) => record.slug === state.project.workspace.slug) ??
    null;

  if (!workspaceRecord) {
    const workspaceId = await ctx.db.insert('workspaces', {
      name: state.project.workspace.name,
      slug: state.project.workspace.slug,
      plan: state.project.workspace.plan,
      ownerUserId: userRecord._id,
      createdAt: now,
    });
    workspaceRecord = {
      _id: workspaceId,
      name: state.project.workspace.name,
      slug: state.project.workspace.slug,
      plan: state.project.workspace.plan,
      ownerUserId: userRecord._id,
      createdAt: now,
    };
  } else {
    const ownerUserRecord = workspaceRecord.ownerUserId
      ? (users.find(
          (record) =>
            String(record._id) === String(workspaceRecord?.ownerUserId),
        ) ?? null)
      : null;
    const shouldClaimOwnership =
      !workspaceRecord.ownerUserId ||
      canClaimWorkspaceOwnership(ownerUserRecord?.authSubject);
    await ctx.db.patch(workspaceRecord._id, {
      name: state.project.workspace.name,
      plan: state.project.workspace.plan,
      ownerUserId: shouldClaimOwnership
        ? userRecord._id
        : workspaceRecord.ownerUserId,
    });
    workspaceRecord = {
      ...workspaceRecord,
      name: state.project.workspace.name,
      plan: state.project.workspace.plan,
      ownerUserId: shouldClaimOwnership
        ? userRecord._id
        : workspaceRecord.ownerUserId,
    };
  }

  await ctx.db.patch(userRecord._id, {
    currentWorkspaceId: workspaceRecord._id,
  });

  const members = await ctx.db.query('workspaceMembers').collect();
  let membershipRecord =
    members.find(
      (record) =>
        String(record.workspaceId) === String(workspaceRecord?._id) &&
        String(record.userId) === String(userRecord?._id),
    ) ?? null;

  if (!membershipRecord) {
    const membershipId = await ctx.db.insert('workspaceMembers', {
      workspaceId: workspaceRecord._id,
      userId: userRecord._id,
      role: state.viewer.membership.role,
      status: state.viewer.membership.status,
      joinedAt: state.viewer.membership.joinedAt,
    });
    membershipRecord = {
      _id: membershipId,
      workspaceId: workspaceRecord._id,
      userId: userRecord._id,
      role: state.viewer.membership.role,
      status: state.viewer.membership.status,
      joinedAt: state.viewer.membership.joinedAt,
    };
  } else {
    await ctx.db.patch(membershipRecord._id, {
      role: state.viewer.membership.role,
      status: state.viewer.membership.status,
    });
  }

  const projects = await ctx.db.query('projects').collect();
  let projectRecord =
    projects.find(
      (record) =>
        String(record.workspaceId) === String(workspaceRecord?._id) &&
        record.slug === state.project.slug,
    ) ?? null;

  const projectFields = {
    workspaceId: workspaceRecord._id,
    name: state.project.name,
    slug: state.project.slug,
    repoProvider: state.project.repository.provider,
    repoOwner: state.project.repository.owner,
    repoName: state.project.repository.name,
    repoBranch: state.project.repository.branch,
    reviewMode: state.feed.project.reviewMode,
    deployMode: 'git-only' as const,
    deployProvider: state.project.environments[0]?.provider ?? 'none',
    setup: state.project.projectSetup,
    createdAt: now,
    updatedAt: now,
  };

  if (!projectRecord) {
    const projectId = await ctx.db.insert('projects', projectFields);
    projectRecord = {
      _id: projectId,
      ...projectFields,
    };
  } else {
    await ctx.db.patch(projectRecord._id, {
      ...projectFields,
      createdAt: projectRecord.createdAt,
    });
  }

  const viewer = createCloudViewerContext(
    {
      ...state.project,
      id: String(projectRecord._id),
      workspace: {
        ...state.project.workspace,
        id: String(workspaceRecord._id),
      },
    },
    state.viewer,
  );

  return {
    ...state,
    project: {
      ...state.project,
      id: String(projectRecord._id),
      workspace: {
        ...state.project.workspace,
        id: String(workspaceRecord._id),
      },
    },
    viewer: {
      ...viewer,
      user: {
        ...viewer.user,
        id: String(userRecord._id),
        lastSeenAt: now,
      },
      membership: {
        ...viewer.membership,
        id: String(membershipRecord._id),
        workspaceId: String(workspaceRecord._id),
        userId: String(userRecord._id),
      },
      availableProjects: [
        {
          id: String(projectRecord._id),
          workspaceId: String(workspaceRecord._id),
          name: state.project.name,
          slug: state.project.slug,
        },
      ],
      currentProjectId: String(projectRecord._id),
    },
  };
}

function createSnapshotKey(workspaceSlug: string, projectSlug: string) {
  return `${workspaceSlug}/${projectSlug}`;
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

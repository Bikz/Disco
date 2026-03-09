import { createHash } from 'node:crypto';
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
  isFallbackAuthSubject,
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
  updateProjectChannelCredential,
  updateProjectChannelSettings,
  updateProjectEnvironment,
  updateProjectSetup,
  updateRepositoryConnection,
  updateViewerSession as updateViewerSessionState,
  updateWorkspaceMemberRole,
} from '../src/core/cloud-store';
import { canPublishChannelKind } from '../src/core/entitlements';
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
import { canAutoGrantHostedWorkspaceAccess } from '../src/server/auth/workspace-access';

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

export const getChannelCredential = query({
  args: {
    ...scopeArgs,
    channelId: v.string(),
  },
  handler: async (
    ctx: GenericQueryCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
    },
  ) => {
    const document = await getSnapshotDocument(ctx, args);
    if (!document) {
      return null;
    }

    const state = document.state as CloudState;
    const record =
      (await ctx.db.query('channelCredentials').collect()).find(
        (candidate) =>
          String(candidate.workspaceId) ===
            String(state.project.workspace.id) &&
          String(candidate.projectId) === String(state.project.id) &&
          candidate.channelId === args.channelId,
      ) ?? null;

    if (!record) {
      return null;
    }

    return {
      id: String(record._id),
      workspaceId: String(record.workspaceId),
      projectId: String(record.projectId),
      channelId: record.channelId,
      channelKind: record.channelKind,
      credentialKind: record.credentialKind,
      encryptedValue: record.encryptedValue,
      endpointHint: record.endpointHint,
      status: record.status,
      configuredAt: record.configuredAt,
      updatedAt: record.updatedAt,
      configuredByUserId: record.configuredByUserId
        ? String(record.configuredByUserId)
        : undefined,
      updatedByLabel: record.updatedByLabel,
    };
  },
});

export const upsertChannelCredential = mutation({
  args: {
    ...scopeArgs,
    channelId: v.string(),
    channelKind: v.union(
      v.literal('slack'),
      v.literal('discord'),
      v.literal('email-digest'),
    ),
    credentialKind: v.union(
      v.literal('webhook-url'),
      v.literal('provider-token'),
    ),
    encryptedValue: v.optional(v.string()),
    endpointHint: v.optional(v.string()),
    credentialLabel: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal('missing'),
        v.literal('configured'),
        v.literal('invalid'),
      ),
    ),
    updatedByLabel: v.string(),
    updatedAt: v.string(),
    clear: v.optional(v.boolean()),
  },
  handler: async (
    ctx: GenericMutationCtx<AnyDataModel>,
    args: {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
      channelKind: 'slack' | 'discord' | 'email-digest';
      credentialKind: 'webhook-url' | 'provider-token';
      encryptedValue?: string;
      endpointHint?: string;
      status?: 'missing' | 'configured' | 'invalid';
      updatedByLabel: string;
      updatedAt: string;
      clear?: boolean;
    },
  ) => {
    const document = await requireSnapshotDocument(ctx, args);
    const state = document.state as CloudState;
    assertCanPerform(state.viewer.membership.role, 'project.setup');
    const workspace = await findWorkspaceBySlug(
      ctx,
      state.project.workspace.slug,
    );
    const project = workspace
      ? await findProjectBySlug(ctx, workspace._id, state.project.slug)
      : null;
    if (!workspace || !project) {
      throw new Error('Unable to resolve the Disco project for credentials.');
    }

    const channel = state.project.channels.find(
      (candidate) => candidate.id === args.channelId,
    );
    if (!channel || channel.kind !== args.channelKind) {
      throw new Error(`Channel ${args.channelId} is not configurable.`);
    }

    const existing =
      (await ctx.db.query('channelCredentials').collect()).find(
        (candidate) =>
          String(candidate.workspaceId) === String(workspace._id) &&
          String(candidate.projectId) === String(project._id) &&
          candidate.channelId === args.channelId,
      ) ?? null;
    const viewerUser =
      (await ctx.db.query('users').collect()).find(
        (candidate) =>
          (state.viewer.user.authSubject &&
            candidate.authSubject === state.viewer.user.authSubject) ||
          candidate.email.toLowerCase() ===
            state.viewer.user.email.trim().toLowerCase(),
      ) ?? null;

    if (args.clear) {
      if (existing) {
        await ctx.db.delete(existing._id);
      }
    } else if (args.encryptedValue && args.endpointHint) {
      const payload = {
        workspaceId: workspace._id,
        projectId: project._id,
        channelId: args.channelId,
        channelKind: args.channelKind,
        credentialKind: args.credentialKind,
        encryptedValue: args.encryptedValue,
        endpointHint: args.endpointHint,
        status: args.status ?? 'configured',
        updatedAt: args.updatedAt,
        updatedByLabel: args.updatedByLabel,
        updatedByUserId: viewerUser?._id,
        lastValidatedAt: undefined,
        lastError: undefined,
      };

      if (existing) {
        await ctx.db.patch(existing._id, payload);
      } else {
        await ctx.db.insert('channelCredentials', payload);
      }
    } else {
      throw new Error('Channel credentials require an encrypted value.');
    }

    const nextState = updateProjectChannelCredential(state, {
      id: args.channelId,
      clear: args.clear,
      secretValue: args.clear ? undefined : args.encryptedValue,
      endpointHint: args.clear ? undefined : args.endpointHint,
      credentialLabel: args.clear ? undefined : args.endpointHint,
      status: args.clear ? 'missing' : args.status,
      updatedAt: args.updatedAt,
      updatedBy: args.updatedByLabel,
      kind: args.credentialKind,
    });
    await ctx.db.patch(document._id, {
      state: nextState,
      updatedAt: args.updatedAt,
    });

    return await createScopedSnapshot(ctx, nextState);
  },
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
      if (!canPublishChannelKind(state.project.workspace.plan, channel.kind)) {
        throw new Error(
          `${channel.label} publishing is not available on the ${state.project.workspace.plan} plan.`,
        );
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

export const authSessionByTokenHash = query({
  args: {
    tokenHash: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) =>
    (await ctx.db.query('authSessions').collect()).find(
      (session) => session.tokenHash === args.tokenHash,
    ) ?? null,
});

export const upsertAuthSession = mutation({
  args: {
    userId: v.id('users'),
    workspaceId: v.optional(v.id('workspaces')),
    tokenHash: v.string(),
    expiresAt: v.string(),
    now: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = args.now ?? new Date().toISOString();
    const existing =
      (await ctx.db.query('authSessions').collect()).find(
        (session) => session.tokenHash === args.tokenHash,
      ) ?? null;

    if (existing) {
      await ctx.db.patch(existing._id, {
        userId: args.userId,
        workspaceId: args.workspaceId,
        status: 'active',
        expiresAt: args.expiresAt,
        lastSeenAt: now,
        invalidatedAt: undefined,
      });
      return await ctx.db.get(existing._id);
    }

    const sessionId = await ctx.db.insert('authSessions', {
      userId: args.userId,
      workspaceId: args.workspaceId,
      tokenHash: args.tokenHash,
      provider: 'github-oauth',
      status: 'active',
      createdAt: now,
      expiresAt: args.expiresAt,
      lastSeenAt: now,
    });
    return await ctx.db.get(sessionId);
  },
});

export const revokeAuthSession = mutation({
  args: {
    tokenHash: v.string(),
    now: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const session =
      (await ctx.db.query('authSessions').collect()).find(
        (record) => record.tokenHash === args.tokenHash,
      ) ?? null;
    if (!session) {
      return null;
    }

    const now = args.now ?? new Date().toISOString();
    await ctx.db.patch(session._id, {
      status: 'revoked',
      invalidatedAt: now,
      lastSeenAt: now,
    });
    return await ctx.db.get(session._id);
  },
});

export const getSessionByToken = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) => {
    const tokenHash = hashSessionToken(args.sessionToken);
    const session =
      (await ctx.db.query('authSessions').collect()).find(
        (record) => record.tokenHash === tokenHash,
      ) ?? null;
    if (!session || session.status !== 'active') {
      return null;
    }

    const user = await ctx.db.get(session.userId);
    if (!user) {
      return null;
    }

    const workspace = session.workspaceId
      ? await ctx.db.get(session.workspaceId)
      : null;
    const project = session.projectId
      ? await ctx.db.get(session.projectId)
      : null;
    const membership =
      workspace &&
      (await ctx.db.query('workspaceMembers').collect()).find(
        (record) =>
          String(record.workspaceId) === String(workspace._id) &&
          String(record.userId) === String(user._id) &&
          record.status === 'active',
      );

    if (workspace && !membership) {
      return null;
    }

    return {
      sessionToken: args.sessionToken,
      userId: String(user._id),
      user: {
        name: user.name,
        email: user.email,
        imageUrl: user.imageUrl,
        authSubject: user.authSubject,
      },
      role: membership?.role ?? 'viewer',
      workspaceSlug: workspace?.slug ?? '',
      projectSlug: project?.slug,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt ?? session.createdAt,
    };
  },
});

export const syncServerSession = mutation({
  args: {
    sessionToken: v.string(),
    workspaceSlug: v.string(),
    projectSlug: v.optional(v.string()),
    expiresAt: v.string(),
    user: v.object({
      email: v.string(),
      name: v.string(),
      imageUrl: v.optional(v.string()),
      authSubject: v.string(),
    }),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = new Date().toISOString();
    const users = await ctx.db.query('users').collect();
    let userRecord =
      users.find((record) => record.authSubject === args.user.authSubject) ??
      null;

    if (!userRecord) {
      const emailMatch =
        users.find(
          (record) =>
            record.email.toLowerCase() === args.user.email.toLowerCase(),
        ) ?? null;
      if (emailMatch && !isFallbackAuthSubject(emailMatch.authSubject)) {
        throw new Error(
          'This GitHub account cannot be linked automatically to an existing Disco user.',
        );
      }
      userRecord = emailMatch;
    }

    if (!userRecord) {
      const userId = await ctx.db.insert('users', {
        authSubject: args.user.authSubject,
        email: args.user.email,
        name: args.user.name,
        imageUrl: args.user.imageUrl,
        createdAt: now,
        lastSeenAt: now,
        currentWorkspaceId: undefined,
      });
      userRecord = await ctx.db.get(userId);
    } else {
      if (
        userRecord.authSubject !== args.user.authSubject &&
        !isFallbackAuthSubject(userRecord.authSubject)
      ) {
        throw new Error(
          'This GitHub account cannot be linked automatically to an existing Disco user.',
        );
      }
      await ctx.db.patch(userRecord._id, {
        authSubject: args.user.authSubject,
        email: args.user.email,
        name: args.user.name,
        imageUrl: args.user.imageUrl,
        lastSeenAt: now,
      });
      userRecord = await ctx.db.get(userRecord._id);
    }

    if (!userRecord) {
      throw new Error('Unable to create Disco user session.');
    }

    let workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      const workspaceId = await ctx.db.insert('workspaces', {
        name: titleizeSlug(args.workspaceSlug),
        slug: args.workspaceSlug,
        plan: 'starter',
        ownerUserId: userRecord._id,
        createdAt: now,
      });
      workspace = await ctx.db.get(workspaceId);
    }
    if (!workspace) {
      throw new Error('Unable to resolve Disco workspace.');
    }

    let membership = (await ctx.db.query('workspaceMembers').collect()).find(
      (record) =>
        String(record.workspaceId) === String(workspace?._id) &&
        String(record.userId) === String(userRecord?._id),
    );
    if (!membership) {
      const ownerUserRecord = workspace.ownerUserId
        ? ((await ctx.db.get(workspace.ownerUserId)) ?? null)
        : null;
      const canClaimExistingWorkspace = canAutoGrantHostedWorkspaceAccess({
        ownerAuthSubject: ownerUserRecord?.authSubject,
        ownerEmail: ownerUserRecord?.email,
        requesterEmail: args.user.email,
      });

      if (!canClaimExistingWorkspace) {
        throw new Error(
          'Access to this Disco workspace must be granted by an existing admin.',
        );
      }

      if (String(workspace.ownerUserId) !== String(userRecord._id)) {
        await ctx.db.patch(workspace._id, {
          ownerUserId: userRecord._id,
        });
        workspace = {
          ...workspace,
          ownerUserId: userRecord._id,
        };
      }

      const membershipId = await ctx.db.insert('workspaceMembers', {
        workspaceId: workspace._id,
        userId: userRecord._id,
        role: 'admin',
        status: 'active',
        joinedAt: now,
      });
      membership = await ctx.db.get(membershipId);
    }

    await ctx.db.patch(userRecord._id, {
      currentWorkspaceId: workspace._id,
    });

    const project = args.projectSlug
      ? await findProjectBySlug(ctx, workspace._id, args.projectSlug)
      : null;

    const tokenHash = hashSessionToken(args.sessionToken);
    const existingSession =
      (await ctx.db.query('authSessions').collect()).find(
        (record) => record.tokenHash === tokenHash,
      ) ?? null;
    if (existingSession) {
      await ctx.db.patch(existingSession._id, {
        userId: userRecord._id,
        workspaceId: workspace._id,
        projectId: project?._id,
        status: 'active',
        expiresAt: args.expiresAt,
        lastSeenAt: now,
        invalidatedAt: undefined,
      });
    } else {
      await ctx.db.insert('authSessions', {
        userId: userRecord._id,
        workspaceId: workspace._id,
        projectId: project?._id,
        tokenHash,
        provider: 'github-oauth',
        status: 'active',
        createdAt: now,
        expiresAt: args.expiresAt,
        lastSeenAt: now,
      });
    }

    return {
      sessionToken: args.sessionToken,
      workspaceSlug: workspace.slug,
      projectSlug: project?.slug,
      role: membership?.role ?? 'viewer',
      user: {
        name: userRecord.name,
        email: userRecord.email,
        imageUrl: userRecord.imageUrl,
        authSubject: userRecord.authSubject,
      },
    };
  },
});

export const invalidateServerSession = mutation({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const session =
      (await ctx.db.query('authSessions').collect()).find(
        (record) => record.tokenHash === hashSessionToken(args.sessionToken),
      ) ?? null;
    if (!session) {
      return {
        invalidated: false,
      };
    }
    await ctx.db.patch(session._id, {
      status: 'revoked',
      invalidatedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    });
    return {
      invalidated: true,
    };
  },
});

export const upsertGitHubInstallationRecord = mutation({
  args: {
    workspaceId: v.id('workspaces'),
    installationId: v.string(),
    accountLogin: v.string(),
    accountType: v.union(v.literal('user'), v.literal('organization')),
    repositorySelection: v.union(v.literal('selected'), v.literal('all')),
    installedByUserId: v.optional(v.id('users')),
    installedAt: v.string(),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = new Date().toISOString();
    const existing =
      (await ctx.db.query('githubInstallations').collect()).find(
        (record) =>
          String(record.workspaceId) === String(args.workspaceId) &&
          record.installationId === args.installationId,
      ) ?? null;

    if (existing) {
      await ctx.db.patch(existing._id, {
        accountLogin: args.accountLogin,
        accountType: args.accountType,
        repositorySelection: args.repositorySelection,
        installedByUserId: args.installedByUserId,
        installedAt: args.installedAt,
        suspendedAt: undefined,
        updatedAt: now,
      });
      return await ctx.db.get(existing._id);
    }

    const recordId = await ctx.db.insert('githubInstallations', {
      workspaceId: args.workspaceId,
      provider: 'github',
      installationId: args.installationId,
      accountLogin: args.accountLogin,
      accountType: args.accountType,
      repositorySelection: args.repositorySelection,
      installedByUserId: args.installedByUserId,
      installedAt: args.installedAt,
      createdAt: now,
      updatedAt: now,
    });
    return await ctx.db.get(recordId);
  },
});

export const listGitHubInstallations = query({
  args: {
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) =>
    (await ctx.db.query('githubInstallations').collect()).filter(
      (record) => String(record.workspaceId) === String(args.workspaceId),
    ),
});

export const listGitHubInstallationsByWorkspaceSlug = query({
  args: {
    workspaceSlug: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) => {
    const workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      return [];
    }
    return (await ctx.db.query('githubInstallations').collect()).filter(
      (record) => String(record.workspaceId) === String(workspace._id),
    );
  },
});

export const saveGitHubInstallation = mutation({
  args: {
    workspaceSlug: v.string(),
    projectSlug: v.optional(v.string()),
    installationId: v.string(),
    accountLogin: v.string(),
    accountType: v.union(v.literal('user'), v.literal('organization')),
    repositorySelection: v.union(v.literal('selected'), v.literal('all')),
    repositories: v.optional(
      v.array(
        v.object({
          fullName: v.string(),
          defaultBranch: v.string(),
        }),
      ),
    ),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      throw new Error('Workspace not found.');
    }

    const now = new Date().toISOString();
    const installation =
      (await ctx.db.query('githubInstallations').collect()).find(
        (record) =>
          String(record.workspaceId) === String(workspace._id) &&
          record.installationId === args.installationId,
      ) ?? null;
    const installationId = installation?._id
      ? installation._id
      : await ctx.db.insert('githubInstallations', {
          workspaceId: workspace._id,
          provider: 'github',
          installationId: args.installationId,
          accountLogin: args.accountLogin,
          accountType: args.accountType,
          repositorySelection: args.repositorySelection,
          installedByUserId: undefined,
          installedAt: now,
          createdAt: now,
          updatedAt: now,
        });
    if (installation) {
      await ctx.db.patch(installation._id, {
        accountLogin: args.accountLogin,
        accountType: args.accountType,
        repositorySelection: args.repositorySelection,
        installedAt: now,
        updatedAt: now,
      });
    }

    if (args.repositories && args.repositories.length > 0) {
      const existingRepositories = (
        await ctx.db.query('githubRepositories').collect()
      ).filter(
        (record) => String(record.installationId) === String(installationId),
      );
      await Promise.all(
        existingRepositories.map((record) => ctx.db.delete(record._id)),
      );
      await Promise.all(
        args.repositories.map((repository) => {
          const [owner, name] = repository.fullName.split('/');
          return ctx.db.insert('githubRepositories', {
            installationId,
            workspaceId: workspace._id,
            fullName: repository.fullName,
            owner: owner ?? '',
            name: name ?? repository.fullName,
            defaultBranch: repository.defaultBranch,
            private: false,
            archived: false,
            pushedAt: undefined,
            updatedAt: now,
          });
        }),
      );
    }

    const project = args.projectSlug
      ? await findProjectBySlug(ctx, workspace._id, args.projectSlug)
      : null;
    if (project) {
      const snapshot = await requireSnapshotDocument(ctx, {
        workspaceSlug: args.workspaceSlug,
        projectSlug: args.projectSlug,
      });
      const nextState = updateGitHubAppOnboarding(
        snapshot.state as CloudState,
        {
          status: 'installed',
          installationId: args.installationId,
          accountLogin: args.accountLogin,
          accountType: args.accountType,
          repositorySelection: args.repositorySelection,
          selectedRepositories:
            args.repositories?.map((repository) => repository.fullName) ?? [],
          webhookStatus: 'ready',
          installedAt: new Date().toISOString(),
        },
      );
      const ensuredState = await ensureEntitiesFromState(ctx, nextState);
      await ctx.db.patch(snapshot._id, {
        state: ensuredState,
        updatedAt: now,
      });
    }

    return { ok: true };
  },
});

export const replaceGitHubInstallationRepositories = mutation({
  args: {
    installationRecordId: v.id('githubInstallations'),
    repositories: v.array(
      v.object({
        fullName: v.string(),
        owner: v.string(),
        name: v.string(),
        defaultBranch: v.string(),
        private: v.boolean(),
        archived: v.boolean(),
        pushedAt: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const installation = await ctx.db.get(args.installationRecordId);
    if (!installation) {
      throw new Error('GitHub installation record not found.');
    }

    const existing = (
      await ctx.db.query('githubRepositories').collect()
    ).filter(
      (record) =>
        String(record.installationId) === String(args.installationRecordId),
    );
    await Promise.all(existing.map((record) => ctx.db.delete(record._id)));

    const updatedAt = new Date().toISOString();
    const insertedIds = await Promise.all(
      args.repositories.map((repository) =>
        ctx.db.insert('githubRepositories', {
          installationId: args.installationRecordId,
          workspaceId: installation.workspaceId,
          fullName: repository.fullName,
          owner: repository.owner,
          name: repository.name,
          defaultBranch: repository.defaultBranch,
          private: repository.private,
          archived: repository.archived,
          pushedAt: repository.pushedAt,
          updatedAt,
        }),
      ),
    );
    await ctx.db.patch(args.installationRecordId, {
      updatedAt,
    });
    return await Promise.all(insertedIds.map((id) => ctx.db.get(id)));
  },
});

export const recordNormalizedWebhookDelivery = mutation({
  args: {
    provider: v.literal('github'),
    workspaceId: v.optional(v.id('workspaces')),
    projectId: v.optional(v.id('projects')),
    deliveryId: v.string(),
    event: v.string(),
    repository: v.optional(v.string()),
    ref: v.optional(v.string()),
    compareBaseSha: v.optional(v.string()),
    compareHeadSha: v.optional(v.string()),
    receivedAt: v.string(),
    status: v.union(
      v.literal('received'),
      v.literal('queued'),
      v.literal('processed'),
      v.literal('duplicate'),
      v.literal('failed'),
    ),
    signatureStatus: v.union(
      v.literal('skipped'),
      v.literal('verified'),
      v.literal('invalid'),
    ),
    jobIds: v.array(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const existing =
      (await ctx.db.query('normalizedWebhookDeliveries').collect()).find(
        (record) =>
          record.provider === args.provider &&
          record.deliveryId === args.deliveryId,
      ) ?? null;

    if (existing) {
      await ctx.db.patch(existing._id, args);
      return await ctx.db.get(existing._id);
    }

    const recordId = await ctx.db.insert('normalizedWebhookDeliveries', args);
    return await ctx.db.get(recordId);
  },
});

export const webhookDeliveryByProviderAndDeliveryId = query({
  args: {
    provider: v.literal('github'),
    deliveryId: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) =>
    (await ctx.db.query('normalizedWebhookDeliveries').collect()).find(
      (record) =>
        record.provider === args.provider &&
        record.deliveryId === args.deliveryId,
    ) ?? null,
});

export const enqueueJobRecord = mutation({
  args: {
    kind: v.union(
      v.literal('sync-project'),
      v.literal('generate-draft'),
      v.literal('publish-draft'),
      v.literal('deliver-channel'),
      v.literal('backfill-project'),
      v.literal('stripe-reconcile'),
    ),
    source: v.union(v.literal('webhook'), v.literal('manual')),
    workspaceId: v.optional(v.id('workspaces')),
    projectId: v.optional(v.id('projects')),
    deliveryId: v.optional(v.string()),
    maxAttempts: v.optional(v.number()),
    nextRunAt: v.optional(v.string()),
    summary: v.string(),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const recordId = await ctx.db.insert('jobs', {
      kind: args.kind,
      status: 'queued',
      source: args.source,
      workspaceId: args.workspaceId,
      projectId: args.projectId,
      deliveryId: args.deliveryId,
      attemptCount: 0,
      maxAttempts: args.maxAttempts ?? 5,
      nextRunAt: args.nextRunAt ?? new Date().toISOString(),
      createdAt: new Date().toISOString(),
      summary: args.summary,
    });
    return await ctx.db.get(recordId);
  },
});

export const enqueueJob = mutation({
  args: {
    workspaceSlug: v.string(),
    projectSlug: v.optional(v.string()),
    kind: v.union(
      v.literal('sync-project'),
      v.literal('generate-draft'),
      v.literal('publish-draft'),
      v.literal('deliver-channel'),
      v.literal('backfill-project'),
      v.literal('stripe-reconcile'),
    ),
    payload: v.optional(v.any()),
    deliveryId: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      throw new Error('Workspace not found.');
    }
    const project = args.projectSlug
      ? await findProjectBySlug(ctx, workspace._id, args.projectSlug)
      : null;
    const recordId = await ctx.db.insert('jobs', {
      kind: args.kind,
      status: 'queued',
      source: args.deliveryId ? 'webhook' : 'manual',
      workspaceId: workspace._id,
      projectId: project?._id,
      deliveryId: args.deliveryId,
      payload: args.payload,
      attemptCount: 0,
      maxAttempts: 5,
      nextRunAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      summary: `${args.kind} queued`,
    });
    const record = await ctx.db.get(recordId);
    return {
      jobId: String(record?._id ?? ''),
    };
  },
});

export const claimJobs = mutation({
  args: {
    workerId: v.string(),
    now: v.optional(v.string()),
    leaseExpiresAt: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = args.now ?? new Date().toISOString();
    const limit = Math.max(1, Math.min(args.limit ?? 5, 25));
    const queued = (await ctx.db.query('jobs').collect()).filter(
      (job) => job.status === 'queued',
    );
    const claimable = queued
      .filter((job) => !job.nextRunAt || job.nextRunAt <= now)
      .slice(0, limit);

    const claimedIds = await Promise.all(
      claimable.map(async (job) => {
        const nextAttempts = (job.attemptCount ?? 0) + 1;
        await ctx.db.patch(job._id, {
          status: 'running',
          startedAt: now,
          claimToken: `${args.workerId}:${String(job._id)}:${now}`,
          leaseExpiresAt: args.leaseExpiresAt,
          attemptCount: nextAttempts,
        });
        await ctx.db.insert('jobAttempts', {
          jobId: job._id,
          workerId: args.workerId,
          status: 'started',
          startedAt: now,
        });
        return job._id;
      }),
    );

    return await Promise.all(claimedIds.map((id) => ctx.db.get(id)));
  },
});

export const claimJob = mutation({
  args: {
    workerId: v.string(),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = new Date().toISOString();
    const queued = (await ctx.db.query('jobs').collect()).filter(
      (job) => job.status === 'queued',
    );
    const job = queued
      .filter((record) => !record.nextRunAt || record.nextRunAt <= now)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))[0];
    if (!job) {
      return null;
    }
    await ctx.db.patch(job._id, {
      status: 'running',
      startedAt: now,
      claimToken: `${args.workerId}:${String(job._id)}:${now}`,
      leaseExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      attemptCount: (job.attemptCount ?? 0) + 1,
      updatedAt: now,
    });
    await ctx.db.insert('jobAttempts', {
      jobId: job._id,
      workerId: args.workerId,
      status: 'started',
      startedAt: now,
    });
    const workspace = job.workspaceId
      ? await ctx.db.get(job.workspaceId)
      : null;
    const project = job.projectId ? await ctx.db.get(job.projectId) : null;
    return {
      jobId: String(job._id),
      kind: job.kind,
      payload:
        job.payload && typeof job.payload === 'object'
          ? (job.payload as Record<string, unknown>)
          : undefined,
      workspaceSlug: workspace?.slug,
      projectSlug: project?.slug,
      attempt: job.attemptCount ?? 1,
    };
  },
});

export const heartbeatJob = mutation({
  args: {
    jobId: v.id('jobs'),
    leaseExpiresAt: v.optional(v.string()),
    workerId: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) {
      return { ok: false };
    }

    await ctx.db.patch(args.jobId, {
      leaseExpiresAt:
        args.leaseExpiresAt ?? new Date(Date.now() + 60_000).toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  },
});

export const completeJob = mutation({
  args: {
    jobId: v.id('jobs'),
    summary: v.optional(v.string()),
    workerId: v.optional(v.string()),
    result: v.optional(v.any()),
    completedAt: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const completedAt = args.completedAt ?? new Date().toISOString();
    await ctx.db.patch(args.jobId, {
      status: 'completed',
      completedAt,
      summary: args.summary ?? 'Completed job successfully.',
      error: undefined,
      result: args.result,
      claimToken: undefined,
      leaseExpiresAt: undefined,
      updatedAt: completedAt,
    });
    const attempts = (await ctx.db.query('jobAttempts').collect()).filter(
      (attempt) => String(attempt.jobId) === String(args.jobId),
    );
    const openAttempt = attempts.find(
      (attempt) => attempt.status === 'started',
    );
    if (openAttempt) {
      await ctx.db.patch(openAttempt._id, {
        status: 'completed',
        completedAt,
      });
    }
    return { ok: true };
  },
});

export const failJob = mutation({
  args: {
    jobId: v.id('jobs'),
    workerId: v.optional(v.string()),
    error: v.string(),
    retryAt: v.optional(v.string()),
    completedAt: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const completedAt = args.completedAt ?? new Date().toISOString();
    const job = await ctx.db.get(args.jobId);
    if (!job) {
      return null;
    }

    const nextStatus = args.retryAt ? 'queued' : 'failed';
    await ctx.db.patch(args.jobId, {
      status: nextStatus,
      completedAt: nextStatus === 'failed' ? completedAt : undefined,
      error: args.error,
      nextRunAt: args.retryAt,
      claimToken: undefined,
      leaseExpiresAt: undefined,
      updatedAt: completedAt,
    });
    const attempts = (await ctx.db.query('jobAttempts').collect()).filter(
      (attempt) => String(attempt.jobId) === String(args.jobId),
    );
    const openAttempt = attempts.find(
      (attempt) => attempt.status === 'started',
    );
    if (openAttempt) {
      await ctx.db.patch(openAttempt._id, {
        status: 'failed',
        completedAt,
        error: args.error,
      });
    }
    return {
      ok: true,
      status: nextStatus,
      retryAt: args.retryAt,
    };
  },
});

export const saveBillingState = mutation({
  args: {
    workspaceSlug: v.string(),
    customerId: v.string(),
    subscriptionId: v.optional(v.string()),
    priceId: v.optional(v.string()),
    status: v.string(),
    plan: v.union(
      v.literal('starter'),
      v.literal('growth'),
      v.literal('enterprise'),
    ),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      throw new Error('Workspace not found.');
    }

    const existingCustomer =
      (await ctx.db.query('billingCustomers').collect()).find(
        (record) =>
          String(record.workspaceId) === String(workspace._id) &&
          record.customerId === args.customerId,
      ) ?? null;
    const customerId = existingCustomer?._id
      ? existingCustomer._id
      : await ctx.db.insert('billingCustomers', {
          workspaceId: workspace._id,
          provider: 'stripe',
          customerId: args.customerId,
          email: undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
    if (existingCustomer) {
      await ctx.db.patch(existingCustomer._id, {
        updatedAt: new Date().toISOString(),
      });
    }

    if (args.subscriptionId && args.priceId) {
      const existingSubscription =
        (await ctx.db.query('billingSubscriptions').collect()).find(
          (record) => record.subscriptionId === args.subscriptionId,
        ) ?? null;
      const payload = {
        workspaceId: workspace._id,
        customerId,
        provider: 'stripe' as const,
        subscriptionId: args.subscriptionId,
        status: normalizeStripeSubscriptionStatus(args.status),
        plan: args.plan,
        priceId: args.priceId,
        updatedAt: new Date().toISOString(),
      };
      if (existingSubscription) {
        await ctx.db.patch(existingSubscription._id, payload);
      } else {
        await ctx.db.insert('billingSubscriptions', payload);
      }
    }

    await ctx.db.patch(workspace._id, {
      plan: args.plan,
    });

    return { ok: true };
  },
});

export const getWorkspaceBilling = query({
  args: {
    workspaceSlug: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) => {
    const workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      return null;
    }

    const customer =
      (await ctx.db.query('billingCustomers').collect()).find(
        (record) => String(record.workspaceId) === String(workspace._id),
      ) ?? null;
    const subscription =
      (await ctx.db.query('billingSubscriptions').collect()).find(
        (record) => String(record.workspaceId) === String(workspace._id),
      ) ?? null;

    return {
      workspaceSlug: workspace.slug,
      plan: workspace.plan,
      customerId: customer?.customerId,
      subscriptionId: subscription?.subscriptionId,
      subscriptionStatus: subscription?.status,
      priceId: subscription?.priceId,
      currentPeriodEnd: subscription?.currentPeriodEnd,
    };
  },
});

export const upsertBillingCustomerRecord = mutation({
  args: {
    workspaceId: v.id('workspaces'),
    customerId: v.string(),
    email: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = new Date().toISOString();
    const existing =
      (await ctx.db.query('billingCustomers').collect()).find(
        (record) => record.customerId === args.customerId,
      ) ?? null;
    if (existing) {
      await ctx.db.patch(existing._id, {
        workspaceId: args.workspaceId,
        email: args.email,
        updatedAt: now,
      });
      return await ctx.db.get(existing._id);
    }

    const recordId = await ctx.db.insert('billingCustomers', {
      workspaceId: args.workspaceId,
      provider: 'stripe',
      customerId: args.customerId,
      email: args.email,
      createdAt: now,
      updatedAt: now,
    });
    return await ctx.db.get(recordId);
  },
});

export const upsertBillingSubscriptionRecord = mutation({
  args: {
    workspaceId: v.id('workspaces'),
    customerId: v.id('billingCustomers'),
    subscriptionId: v.string(),
    status: v.union(
      v.literal('trialing'),
      v.literal('active'),
      v.literal('past_due'),
      v.literal('canceled'),
      v.literal('incomplete'),
      v.literal('incomplete_expired'),
      v.literal('unpaid'),
    ),
    plan: v.union(
      v.literal('starter'),
      v.literal('growth'),
      v.literal('enterprise'),
    ),
    priceId: v.string(),
    currentPeriodStart: v.optional(v.string()),
    currentPeriodEnd: v.optional(v.string()),
    cancelAt: v.optional(v.string()),
    canceledAt: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const now = new Date().toISOString();
    const existing =
      (await ctx.db.query('billingSubscriptions').collect()).find(
        (record) => record.subscriptionId === args.subscriptionId,
      ) ?? null;

    if (existing) {
      await ctx.db.patch(existing._id, {
        workspaceId: args.workspaceId,
        customerId: args.customerId,
        status: args.status,
        plan: args.plan,
        priceId: args.priceId,
        currentPeriodStart: args.currentPeriodStart,
        currentPeriodEnd: args.currentPeriodEnd,
        cancelAt: args.cancelAt,
        canceledAt: args.canceledAt,
        updatedAt: now,
      });
      return await ctx.db.get(existing._id);
    }

    const recordId = await ctx.db.insert('billingSubscriptions', {
      workspaceId: args.workspaceId,
      customerId: args.customerId,
      provider: 'stripe',
      subscriptionId: args.subscriptionId,
      status: args.status,
      plan: args.plan,
      priceId: args.priceId,
      currentPeriodStart: args.currentPeriodStart,
      currentPeriodEnd: args.currentPeriodEnd,
      cancelAt: args.cancelAt,
      canceledAt: args.canceledAt,
      updatedAt: now,
    });
    return await ctx.db.get(recordId);
  },
});

export const recordBillingEvent = mutation({
  args: {
    workspaceId: v.optional(v.id('workspaces')),
    externalEventId: v.string(),
    kind: v.union(
      v.literal('checkout_completed'),
      v.literal('customer_updated'),
      v.literal('subscription_created'),
      v.literal('subscription_updated'),
      v.literal('subscription_deleted'),
      v.literal('invoice_paid'),
      v.literal('invoice_payment_failed'),
    ),
    status: v.union(
      v.literal('received'),
      v.literal('processed'),
      v.literal('failed'),
      v.literal('duplicate'),
    ),
    occurredAt: v.string(),
    processedAt: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const existing =
      (await ctx.db.query('billingEvents').collect()).find(
        (record) => record.externalEventId === args.externalEventId,
      ) ?? null;
    if (existing) {
      await ctx.db.patch(existing._id, {
        workspaceId: args.workspaceId,
        kind: args.kind,
        status: args.status,
        occurredAt: args.occurredAt,
        processedAt: args.processedAt,
        error: args.error,
      });
      return await ctx.db.get(existing._id);
    }

    const eventId = await ctx.db.insert('billingEvents', {
      workspaceId: args.workspaceId,
      provider: 'stripe',
      externalEventId: args.externalEventId,
      kind: args.kind,
      status: args.status,
      occurredAt: args.occurredAt,
      processedAt: args.processedAt,
      error: args.error,
    });
    return await ctx.db.get(eventId);
  },
});

export const upsertPublicArtifact = mutation({
  args: {
    workspaceId: v.id('workspaces'),
    projectId: v.id('projects'),
    kind: v.union(
      v.literal('hosted-page'),
      v.literal('feed-json'),
      v.literal('widget-json'),
      v.literal('widget-script'),
    ),
    path: v.string(),
    contentType: v.string(),
    body: v.optional(v.string()),
    etag: v.optional(v.string()),
    publishedAt: v.string(),
    updatedAt: v.optional(v.string()),
    host: v.optional(v.string()),
    customDomain: v.optional(v.string()),
    domainStatus: v.optional(
      v.union(
        v.literal('not-configured'),
        v.literal('pending-verification'),
        v.literal('verified'),
        v.literal('attention'),
      ),
    ),
  },
  handler: async (ctx: GenericMutationCtx<AnyDataModel>, args) => {
    const existing =
      (await ctx.db.query('publicArtifacts').collect()).find(
        (record) =>
          String(record.projectId) === String(args.projectId) &&
          record.kind === args.kind,
      ) ?? null;
    const payload = {
      workspaceId: args.workspaceId,
      projectId: args.projectId,
      kind: args.kind,
      path: args.path,
      contentType: args.contentType,
      body: args.body,
      etag: args.etag,
      publishedAt: args.publishedAt,
      updatedAt: args.updatedAt ?? args.publishedAt,
      host: args.host,
      customDomain: args.customDomain,
      domainStatus: args.domainStatus,
    };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return await ctx.db.get(existing._id);
    }

    const recordId = await ctx.db.insert('publicArtifacts', payload);
    return await ctx.db.get(recordId);
  },
});

export const publicArtifactByPath = query({
  args: {
    workspaceId: v.id('workspaces'),
    projectId: v.id('projects'),
    kind: v.union(
      v.literal('hosted-page'),
      v.literal('feed-json'),
      v.literal('widget-json'),
      v.literal('widget-script'),
    ),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) =>
    (await ctx.db.query('publicArtifacts').collect()).find(
      (record) =>
        String(record.projectId) === String(args.projectId) &&
        record.kind === args.kind,
    ) ?? null,
});

export const publicArtifactByHost = query({
  args: {
    host: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) =>
    (await ctx.db.query('publicArtifacts').collect()).find(
      (record) => record.host === args.host,
    ) ?? null,
});

export const resolvePublicHost = query({
  args: {
    host: v.string(),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) => {
    const record =
      (await ctx.db.query('publicArtifacts').collect()).find(
        (candidate) =>
          candidate.host === args.host && candidate.kind === 'hosted-page',
      ) ?? null;
    if (!record) {
      return null;
    }

    const workspace = await ctx.db.get(record.workspaceId);
    const project = await ctx.db.get(record.projectId);
    if (!workspace || !project) {
      return null;
    }

    return {
      workspaceSlug: workspace.slug,
      projectSlug: project.slug,
      artifactKind: 'page' as const,
      path: record.path,
      host: record.host,
      customDomain: record.customDomain,
      domainStatus: record.domainStatus,
      updatedAt: record.updatedAt,
    };
  },
});

export const getPublicArtifact = query({
  args: {
    workspaceSlug: v.string(),
    projectSlug: v.string(),
    artifactKind: v.union(
      v.literal('feed'),
      v.literal('widget'),
      v.literal('page'),
    ),
  },
  handler: async (ctx: GenericQueryCtx<AnyDataModel>, args) => {
    const workspace = await findWorkspaceBySlug(ctx, args.workspaceSlug);
    if (!workspace) {
      return null;
    }
    const project = await findProjectBySlug(
      ctx,
      workspace._id,
      args.projectSlug,
    );
    if (!project) {
      return null;
    }

    const kind =
      args.artifactKind === 'feed'
        ? 'feed-json'
        : args.artifactKind === 'widget'
          ? 'widget-json'
          : 'hosted-page';
    const record =
      (await ctx.db.query('publicArtifacts').collect()).find(
        (candidate) =>
          String(candidate.workspaceId) === String(workspace._id) &&
          String(candidate.projectId) === String(project._id) &&
          candidate.kind === kind,
      ) ?? null;
    if (!record) {
      return null;
    }
    return {
      workspaceSlug: workspace.slug,
      projectSlug: project.slug,
      artifactKind: args.artifactKind,
      payload: {
        path: record.path,
        contentType: record.contentType,
        body: record.body,
        etag: record.etag,
        host: record.host,
      },
      updatedAt: record.updatedAt,
    };
  },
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

  if (scope?.workspaceSlug || scope?.projectSlug) {
    return scoped ?? null;
  }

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
      stateVersion: snapshot.metadata?.stateVersion ?? 1,
      lastPublishAt:
        snapshot.metadata?.lastPublishAt ??
        snapshot.writeback?.publishedAt ??
        snapshot.feed.project.publishedAt,
      lastGitHubSyncAt: snapshot.metadata?.lastGitHubSyncAt,
      lastGitHubSyncHeadSha: snapshot.metadata?.lastGitHubSyncHeadSha,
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
      ...snapshot.metadata,
      stateVersion:
        snapshot.metadata?.stateVersion ?? previousState.metadata.stateVersion,
      lastPublishAt:
        snapshot.metadata?.lastPublishAt ??
        snapshot.writeback?.publishedAt ??
        snapshot.feed.project.publishedAt,
    },
  };
}

function hashSessionToken(sessionToken: string) {
  return createHash('sha256').update(sessionToken).digest('hex');
}

async function findWorkspaceBySlug(
  ctx: CloudReadCtx | CloudWriteCtx,
  slug: string,
) {
  const workspaces = await ctx.db.query('workspaces').collect();
  return workspaces.find((record) => record.slug === slug) ?? null;
}

async function findProjectBySlug(
  ctx: CloudReadCtx | CloudWriteCtx,
  workspaceId: string,
  slug: string,
) {
  const projects = await ctx.db.query('projects').collect();
  return (
    projects.find(
      (record) =>
        String(record.workspaceId) === String(workspaceId) &&
        record.slug === slug,
    ) ?? null
  );
}

function normalizeStripeSubscriptionStatus(status: string) {
  switch (status) {
    case 'trialing':
    case 'active':
    case 'past_due':
    case 'canceled':
    case 'incomplete':
    case 'incomplete_expired':
    case 'unpaid':
      return status;
    default:
      return 'active';
  }
}

function titleizeSlug(slug: string) {
  return slug
    .split(/[-_]/u)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

async function hydrateRuntimeState(
  ctx: CloudReadCtx,
  state: CloudState,
): Promise<CloudState> {
  const workspace = await findWorkspaceBySlug(
    ctx,
    state.project.workspace.slug,
  );
  const project = workspace
    ? await findProjectBySlug(ctx, workspace._id, state.project.slug)
    : null;

  if (!workspace || !project) {
    return state;
  }

  const jobs = (await ctx.db.query('jobs').collect())
    .filter((job) => String(job.projectId) === String(project._id))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, 40)
    .map((job) => ({
      id: String(job._id),
      kind: job.kind,
      status: job.status,
      source: job.source,
      workspaceId: job.workspaceId ? String(job.workspaceId) : undefined,
      projectId: job.projectId ? String(job.projectId) : undefined,
      deliveryId: job.deliveryId,
      payload:
        job.payload && typeof job.payload === 'object'
          ? (job.payload as Record<string, unknown>)
          : undefined,
      result:
        job.result && typeof job.result === 'object'
          ? (job.result as Record<string, unknown>)
          : undefined,
      attemptCount: job.attemptCount,
      maxAttempts: job.maxAttempts,
      claimToken: job.claimToken,
      leaseExpiresAt: job.leaseExpiresAt,
      nextRunAt: job.nextRunAt,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      summary: job.summary,
      error: job.error,
    }));

  const webhookDeliveries = (
    await ctx.db.query('normalizedWebhookDeliveries').collect()
  )
    .filter((delivery) => String(delivery.projectId) === String(project._id))
    .sort((left, right) => right.receivedAt.localeCompare(left.receivedAt))
    .slice(0, 40)
    .map((delivery) => ({
      id: String(delivery._id),
      provider: delivery.provider,
      workspaceId: delivery.workspaceId
        ? String(delivery.workspaceId)
        : undefined,
      projectId: delivery.projectId ? String(delivery.projectId) : undefined,
      deliveryId: delivery.deliveryId,
      event: delivery.event,
      repository: delivery.repository,
      ref: delivery.ref,
      compareBaseSha: delivery.compareBaseSha,
      compareHeadSha: delivery.compareHeadSha,
      receivedAt: delivery.receivedAt,
      status: delivery.status,
      signatureStatus: delivery.signatureStatus,
      jobIds: delivery.jobIds,
      note: delivery.note,
    }));

  return {
    ...state,
    jobs: jobs.length > 0 ? jobs : state.jobs,
    webhookDeliveries:
      webhookDeliveries.length > 0
        ? webhookDeliveries
        : state.webhookDeliveries,
  };
}

async function createScopedSnapshot(ctx: CloudReadCtx, state: CloudState) {
  const runtimeState = await hydrateRuntimeState(ctx, state);
  const identity = await getHostedIdentity(ctx);
  const hostedViewer = identity
    ? await resolveHostedViewerContext(ctx, runtimeState, identity)
    : null;
  const viewer =
    hostedViewer ?? (await hydrateViewerContext(ctx, runtimeState));

  return createCloudSnapshot(
    {
      ...runtimeState,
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

import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  cloudSnapshots: defineTable({
    key: v.string(),
    workspaceSlug: v.string(),
    projectSlug: v.string(),
    state: v.any(),
    updatedAt: v.string(),
  })
    .index('by_key', ['key'])
    .index('by_workspace', ['workspaceSlug'])
    .index('by_workspace_and_project', ['workspaceSlug', 'projectSlug']),
  users: defineTable({
    authSubject: v.optional(v.string()),
    email: v.string(),
    name: v.string(),
    imageUrl: v.optional(v.string()),
    createdAt: v.string(),
    lastSeenAt: v.optional(v.string()),
    currentWorkspaceId: v.optional(v.id('workspaces')),
  })
    .index('by_email', ['email'])
    .index('by_auth_subject', ['authSubject']),

  workspaces: defineTable({
    name: v.string(),
    slug: v.string(),
    plan: v.union(
      v.literal('starter'),
      v.literal('growth'),
      v.literal('enterprise'),
    ),
    ownerUserId: v.optional(v.id('users')),
    createdAt: v.string(),
  }).index('by_slug', ['slug']),

  workspaceMembers: defineTable({
    workspaceId: v.id('workspaces'),
    userId: v.id('users'),
    role: v.union(
      v.literal('viewer'),
      v.literal('editor'),
      v.literal('publisher'),
      v.literal('admin'),
    ),
    status: v.union(
      v.literal('active'),
      v.literal('invited'),
      v.literal('revoked'),
    ),
    joinedAt: v.string(),
  })
    .index('by_workspace', ['workspaceId'])
    .index('by_user', ['userId'])
    .index('by_workspace_and_user', ['workspaceId', 'userId']),

  projects: defineTable({
    workspaceId: v.id('workspaces'),
    name: v.string(),
    slug: v.string(),
    repoProvider: v.union(
      v.literal('github'),
      v.literal('gitlab'),
      v.literal('local'),
    ),
    repoOwner: v.string(),
    repoName: v.string(),
    repoBranch: v.string(),
    reviewMode: v.union(
      v.literal('app-writeback'),
      v.literal('repo-only'),
      v.literal('dashboard-canonical'),
    ),
    deployMode: v.union(
      v.literal('webhook'),
      v.literal('git-only'),
      v.literal('manual'),
    ),
    deployProvider: v.union(
      v.literal('vercel'),
      v.literal('render'),
      v.literal('generic'),
      v.literal('none'),
    ),
    setup: v.object({
      repoConnected: v.boolean(),
      deployConfigured: v.boolean(),
      hostedConfigured: v.boolean(),
      reviewReady: v.boolean(),
      publishReady: v.boolean(),
    }),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index('by_workspace', ['workspaceId'])
    .index('by_workspace_and_slug', ['workspaceId', 'slug']),

  draftBatches: defineTable({
    projectId: v.id('projects'),
    title: v.string(),
    shippedAt: v.string(),
    status: v.union(
      v.literal('draft'),
      v.literal('needs_review'),
      v.literal('changes_requested'),
      v.literal('approved'),
      v.literal('published'),
    ),
    reviewPolicy: v.union(
      v.literal('single-approval'),
      v.literal('all-assigned-reviewers'),
    ),
    reviewMode: v.union(
      v.literal('app-writeback'),
      v.literal('repo-only'),
      v.literal('dashboard-canonical'),
    ),
    publishReadiness: v.object({
      ready: v.boolean(),
      reason: v.optional(v.string()),
    }),
    entryCount: v.number(),
    generatedAt: v.string(),
    editedAt: v.optional(v.string()),
  })
    .index('by_project', ['projectId'])
    .index('by_project_and_status', ['projectId', 'status']),

  draftReviewEvents: defineTable({
    projectId: v.id('projects'),
    draftId: v.id('draftBatches'),
    actorUserId: v.optional(v.id('users')),
    actorLabel: v.string(),
    kind: v.union(
      v.literal('generated'),
      v.literal('edited'),
      v.literal('reviewer_assigned'),
      v.literal('change_requested'),
      v.literal('approved'),
      v.literal('published'),
    ),
    summary: v.string(),
    note: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index('by_draft', ['draftId'])
    .index('by_project', ['projectId']),

  publishedEntries: defineTable({
    projectId: v.id('projects'),
    entryId: v.string(),
    title: v.string(),
    publishedAt: v.string(),
    channelKinds: v.array(
      v.union(
        v.literal('hosted-page'),
        v.literal('embed-feed'),
        v.literal('widget'),
        v.literal('slack'),
        v.literal('discord'),
        v.literal('email-digest'),
      ),
    ),
  })
    .index('by_project', ['projectId'])
    .index('by_project_and_entry', ['projectId', 'entryId']),

  outputChannels: defineTable({
    projectId: v.id('projects'),
    kind: v.union(
      v.literal('hosted-page'),
      v.literal('embed-feed'),
      v.literal('widget'),
      v.literal('slack'),
      v.literal('discord'),
      v.literal('email-digest'),
    ),
    label: v.string(),
    status: v.union(
      v.literal('live'),
      v.literal('draft'),
      v.literal('attention'),
    ),
    publishStatus: v.optional(
      v.union(
        v.literal('draft'),
        v.literal('queued'),
        v.literal('publishing'),
        v.literal('published'),
        v.literal('failed'),
      ),
    ),
    deliveryState: v.optional(
      v.union(
        v.literal('idle'),
        v.literal('queued'),
        v.literal('delivering'),
        v.literal('delivered'),
        v.literal('failed'),
      ),
    ),
    destinationLabel: v.optional(v.string()),
    publishedUrl: v.optional(v.string()),
    lastPublishedAt: v.optional(v.string()),
    subscriberCount: v.optional(v.number()),
  })
    .index('by_project', ['projectId'])
    .index('by_project_and_kind', ['projectId', 'kind']),

  subscribers: defineTable({
    projectId: v.id('projects'),
    email: v.string(),
    source: v.union(v.literal('hosted-page'), v.literal('manual')),
    status: v.union(
      v.literal('pending_confirmation'),
      v.literal('active'),
      v.literal('unsubscribed'),
      v.literal('bounced'),
    ),
    confirmedAt: v.optional(v.string()),
    unsubscribedAt: v.optional(v.string()),
    sourceChannel: v.optional(
      v.union(
        v.literal('hosted-page'),
        v.literal('embed-feed'),
        v.literal('widget'),
        v.literal('slack'),
        v.literal('discord'),
        v.literal('email-digest'),
      ),
    ),
    deliveryPreferences: v.optional(
      v.object({
        emailDigest: v.optional(v.boolean()),
      }),
    ),
    createdAt: v.string(),
  })
    .index('by_project', ['projectId'])
    .index('by_project_and_email', ['projectId', 'email']),

  analyticsEvents: defineTable({
    workspaceId: v.optional(v.id('workspaces')),
    projectId: v.id('projects'),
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
    kind: v.union(
      v.literal('page_view'),
      v.literal('featured_link_click'),
      v.literal('follow_submit'),
      v.literal('subscription_success'),
      v.literal('channel_publish'),
      v.literal('delivery_success'),
      v.literal('delivery_failure'),
    ),
    metadata: v.optional(
      v.record(v.string(), v.union(v.string(), v.number(), v.boolean())),
    ),
    occurredAt: v.string(),
  })
    .index('by_project', ['projectId'])
    .index('by_project_and_kind', ['projectId', 'kind']),

  deliveryLogs: defineTable({
    projectId: v.id('projects'),
    channelId: v.id('outputChannels'),
    action: v.union(v.literal('publish'), v.literal('retry')),
    status: v.union(v.literal('delivered'), v.literal('failed')),
    summary: v.string(),
    error: v.optional(v.string()),
    occurredAt: v.string(),
  })
    .index('by_project', ['projectId'])
    .index('by_channel', ['channelId']),
});

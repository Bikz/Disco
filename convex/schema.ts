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
  authSessions: defineTable({
    userId: v.id('users'),
    workspaceId: v.optional(v.id('workspaces')),
    projectId: v.optional(v.id('projects')),
    tokenHash: v.string(),
    provider: v.literal('github-oauth'),
    status: v.union(
      v.literal('active'),
      v.literal('expired'),
      v.literal('revoked'),
    ),
    createdAt: v.string(),
    expiresAt: v.string(),
    lastSeenAt: v.optional(v.string()),
    invalidatedAt: v.optional(v.string()),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId'])
    .index('by_workspace', ['workspaceId']),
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
    credentialStatus: v.optional(
      v.union(
        v.literal('missing'),
        v.literal('configured'),
        v.literal('invalid'),
      ),
    ),
    credentialLabel: v.optional(v.string()),
    credentialUpdatedAt: v.optional(v.string()),
    credentialUpdatedBy: v.optional(v.string()),
    credentialEndpointHint: v.optional(v.string()),
    domainStatus: v.optional(
      v.union(
        v.literal('not-configured'),
        v.literal('pending-verification'),
        v.literal('verified'),
        v.literal('attention'),
      ),
    ),
  })
    .index('by_project', ['projectId'])
    .index('by_project_and_kind', ['projectId', 'kind']),
  channelCredentials: defineTable({
    workspaceId: v.id('workspaces'),
    projectId: v.id('projects'),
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
    encryptedValue: v.string(),
    endpointHint: v.string(),
    status: v.union(
      v.literal('missing'),
      v.literal('configured'),
      v.literal('invalid'),
    ),
    configuredAt: v.string(),
    updatedAt: v.string(),
    configuredByUserId: v.optional(v.id('users')),
    updatedByLabel: v.string(),
    lastValidatedAt: v.optional(v.string()),
    lastError: v.optional(v.string()),
  })
    .index('by_project_and_channel', ['projectId', 'channelId'])
    .index('by_workspace_and_channel', ['workspaceId', 'channelId']),
  githubInstallations: defineTable({
    workspaceId: v.id('workspaces'),
    provider: v.literal('github'),
    installationId: v.string(),
    accountLogin: v.string(),
    accountType: v.union(v.literal('user'), v.literal('organization')),
    repositorySelection: v.union(v.literal('selected'), v.literal('all')),
    installedByUserId: v.optional(v.id('users')),
    installedAt: v.string(),
    suspendedAt: v.optional(v.string()),
    lastWebhookAt: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index('by_workspace', ['workspaceId'])
    .index('by_installation_id', ['installationId'])
    .index('by_workspace_and_installation', ['workspaceId', 'installationId']),
  githubRepositories: defineTable({
    installationId: v.id('githubInstallations'),
    workspaceId: v.id('workspaces'),
    fullName: v.string(),
    owner: v.string(),
    name: v.string(),
    defaultBranch: v.string(),
    private: v.boolean(),
    archived: v.boolean(),
    pushedAt: v.optional(v.string()),
    updatedAt: v.string(),
  })
    .index('by_installation', ['installationId'])
    .index('by_workspace', ['workspaceId'])
    .index('by_workspace_and_full_name', ['workspaceId', 'fullName']),
  normalizedWebhookDeliveries: defineTable({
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
  })
    .index('by_provider_and_delivery', ['provider', 'deliveryId'])
    .index('by_workspace', ['workspaceId'])
    .index('by_project', ['projectId']),
  jobs: defineTable({
    kind: v.union(
      v.literal('sync-project'),
      v.literal('generate-draft'),
      v.literal('publish-draft'),
      v.literal('deliver-channel'),
      v.literal('backfill-project'),
      v.literal('stripe-reconcile'),
    ),
    status: v.union(
      v.literal('queued'),
      v.literal('running'),
      v.literal('completed'),
      v.literal('failed'),
    ),
    source: v.union(v.literal('webhook'), v.literal('manual')),
    workspaceId: v.optional(v.id('workspaces')),
    projectId: v.optional(v.id('projects')),
    deliveryId: v.optional(v.string()),
    payload: v.optional(v.any()),
    attemptCount: v.optional(v.number()),
    maxAttempts: v.optional(v.number()),
    claimToken: v.optional(v.string()),
    leaseExpiresAt: v.optional(v.string()),
    nextRunAt: v.optional(v.string()),
    createdAt: v.string(),
    startedAt: v.optional(v.string()),
    completedAt: v.optional(v.string()),
    summary: v.string(),
    error: v.optional(v.string()),
    result: v.optional(v.any()),
  })
    .index('by_status', ['status'])
    .index('by_project', ['projectId'])
    .index('by_delivery_id', ['deliveryId'])
    .index('by_status_and_next_run_at', ['status', 'nextRunAt']),
  jobAttempts: defineTable({
    jobId: v.id('jobs'),
    workerId: v.optional(v.string()),
    status: v.union(
      v.literal('started'),
      v.literal('completed'),
      v.literal('failed'),
    ),
    startedAt: v.string(),
    completedAt: v.optional(v.string()),
    error: v.optional(v.string()),
  })
    .index('by_job', ['jobId'])
    .index('by_status', ['status']),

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
  billingCustomers: defineTable({
    workspaceId: v.id('workspaces'),
    provider: v.literal('stripe'),
    customerId: v.string(),
    email: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index('by_workspace', ['workspaceId'])
    .index('by_customer_id', ['customerId']),
  billingSubscriptions: defineTable({
    workspaceId: v.id('workspaces'),
    customerId: v.id('billingCustomers'),
    provider: v.literal('stripe'),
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
    updatedAt: v.string(),
  })
    .index('by_workspace', ['workspaceId'])
    .index('by_subscription_id', ['subscriptionId']),
  billingEvents: defineTable({
    workspaceId: v.optional(v.id('workspaces')),
    provider: v.literal('stripe'),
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
  })
    .index('by_workspace', ['workspaceId'])
    .index('by_external_event_id', ['externalEventId']),
  publicArtifacts: defineTable({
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
    updatedAt: v.string(),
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
  })
    .index('by_project', ['projectId'])
    .index('by_workspace', ['workspaceId'])
    .index('by_project_and_kind', ['projectId', 'kind'])
    .index('by_host', ['host']),
});

import { ConvexHttpClient } from 'convex/browser';
import type { FunctionReference } from 'convex/server';
import { anyApi } from 'convex/server';
import type { CloudSnapshot } from '../core/cloud-store';
import type {
  ChannelCredentialRecord,
  CloudRole,
  DiscoFeed,
  DraftBatchUpdate,
} from '../core/types';

export interface DiscoServerSessionRecord {
  _id?: string;
  sessionToken: string;
  userId: string;
  user: {
    name: string;
    email: string;
    imageUrl?: string;
    authSubject?: string;
  };
  role: CloudRole;
  workspaceSlug: string;
  projectSlug?: string;
  expiresAt: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface ServerAuthIdentity {
  id: string;
  email: string;
  name: string;
  imageUrl?: string;
  authSubject: string;
  role: CloudRole;
  workspaceSlug: string;
  projectSlug?: string;
}

export interface PublicArtifactRecord {
  workspaceSlug: string;
  projectSlug: string;
  artifactKind: 'feed' | 'widget' | 'page';
  payload: {
    path: string;
    contentType: string;
    body?: string;
    etag?: string;
    host?: string;
  };
  updatedAt: string;
}

export interface ResolvedPublicHostRecord {
  workspaceSlug: string;
  projectSlug: string;
  artifactKind: 'page';
  path: string;
  host?: string;
  customDomain?: string;
  domainStatus?:
    | 'not-configured'
    | 'pending-verification'
    | 'verified'
    | 'attention';
  updatedAt: string;
}

type QueryRef<Args extends Record<string, unknown>, Result> = FunctionReference<
  'query',
  'public',
  Args,
  Result
>;
type MutationRef<
  Args extends Record<string, unknown>,
  Result,
> = FunctionReference<'mutation', 'public', Args, Result>;

const refs = {
  getSessionByToken: 'cloud:getSessionByToken' as unknown as QueryRef<
    { sessionToken: string },
    DiscoServerSessionRecord | null
  >,
  syncServerSession: 'cloud:syncServerSession' as unknown as MutationRef<
    {
      sessionToken: string;
      workspaceSlug: string;
      projectSlug?: string;
      expiresAt: string;
      user: {
        email: string;
        name: string;
        imageUrl?: string;
        authSubject: string;
      };
    },
    ServerAuthIdentity
  >,
  invalidateServerSession:
    'cloud:invalidateServerSession' as unknown as MutationRef<
      { sessionToken: string },
      { invalidated: boolean }
    >,
  getScopedSnapshot: 'cloud:snapshot' as unknown as QueryRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot | null
  >,
  replaceSnapshot: 'cloud:replaceSnapshot' as unknown as MutationRef<
    { snapshot: CloudSnapshot },
    CloudSnapshot
  >,
  getPublicArtifact: 'cloud:getPublicArtifact' as unknown as QueryRef<
    {
      workspaceSlug: string;
      projectSlug: string;
      artifactKind: 'feed' | 'widget' | 'page';
    },
    PublicArtifactRecord | null
  >,
  resolvePublicHost: 'cloud:resolvePublicHost' as unknown as QueryRef<
    { host: string },
    ResolvedPublicHostRecord | null
  >,
  upsertPublicArtifact: 'cloud:upsertPublicArtifact' as unknown as MutationRef<
    {
      workspaceId: string;
      projectId: string;
      kind: 'hosted-page' | 'feed-json' | 'widget-json' | 'widget-script';
      path: string;
      contentType: string;
      body?: string;
      etag?: string;
      publishedAt: string;
      updatedAt?: string;
      host?: string;
      customDomain?: string;
      domainStatus?:
        | 'not-configured'
        | 'pending-verification'
        | 'verified'
        | 'attention';
    },
    Record<string, unknown>
  >,
  getChannelCredential: 'cloud:getChannelCredential' as unknown as QueryRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
    },
    ChannelCredentialRecord | null
  >,
  upsertChannelCredential:
    'cloud:upsertChannelCredential' as unknown as MutationRef<
      {
        workspaceSlug?: string;
        projectSlug?: string;
        channelId: string;
        channelKind: 'slack' | 'discord' | 'email-digest';
        credentialKind: 'webhook-url' | 'provider-token';
        encryptedValue?: string;
        endpointHint?: string;
        credentialLabel?: string;
        status?: 'missing' | 'configured' | 'invalid';
        updatedByLabel: string;
        updatedAt: string;
        clear?: boolean;
      },
      CloudSnapshot
    >,
  enqueueJob: 'cloud:enqueueJob' as unknown as MutationRef<
    {
      workspaceSlug: string;
      projectSlug?: string;
      kind:
        | 'sync-project'
        | 'generate-draft'
        | 'publish-draft'
        | 'deliver-channel'
        | 'backfill-project'
        | 'stripe-reconcile';
      payload?: Record<string, unknown>;
      deliveryId?: string;
    },
    { jobId: string }
  >,
  generateDraft: 'cloud:generateDraft' as unknown as MutationRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot
  >,
  updateDraft: 'cloud:updateDraft' as unknown as MutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      updates: DraftBatchUpdate;
    },
    CloudSnapshot
  >,
  assignReviewers: 'cloud:assignReviewers' as unknown as MutationRef<
    {
      draftId: string;
      workspaceSlug?: string;
      projectSlug?: string;
      reviewers: Array<{ reviewerId: string; reviewerName: string }>;
    },
    CloudSnapshot
  >,
  submitReview: 'cloud:submitReview' as unknown as MutationRef<
    {
      draftId: string;
      workspaceSlug?: string;
      projectSlug?: string;
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
    CloudSnapshot
  >,
  claimJob: 'cloud:claimJob' as unknown as MutationRef<
    { workerId: string },
    {
      jobId: string;
      kind: string;
      payload?: Record<string, unknown>;
      workspaceSlug?: string;
      projectSlug?: string;
      attempt: number;
    } | null
  >,
  heartbeatJob: 'cloud:heartbeatJob' as unknown as MutationRef<
    { jobId: string; workerId?: string; leaseExpiresAt?: string },
    { ok: boolean }
  >,
  completeJob: 'cloud:completeJob' as unknown as MutationRef<
    {
      jobId: string;
      workerId?: string;
      summary?: string;
      result?: Record<string, unknown>;
    },
    { ok: boolean }
  >,
  failJob: 'cloud:failJob' as unknown as MutationRef<
    { jobId: string; workerId?: string; error: string; retryAt?: string },
    { ok: boolean; status: 'queued' | 'failed'; retryAt?: string }
  >,
  recordWebhookDelivery:
    'cloud:recordNormalizedWebhookDelivery' as unknown as MutationRef<
      {
        provider: 'github';
        workspaceId?: string;
        projectId?: string;
        deliveryId: string;
        event: string;
        repository?: string;
        ref?: string;
        compareBaseSha?: string;
        compareHeadSha?: string;
        receivedAt: string;
        status: 'received' | 'queued' | 'processed' | 'duplicate' | 'failed';
        signatureStatus: 'skipped' | 'verified' | 'invalid';
        jobIds: string[];
        note?: string;
      },
      Record<string, unknown>
    >,
  getWebhookDelivery:
    'cloud:webhookDeliveryByProviderAndDeliveryId' as unknown as QueryRef<
      { provider: 'github'; deliveryId: string },
      Record<string, unknown> | null
    >,
  saveGitHubInstallation:
    'cloud:saveGitHubInstallation' as unknown as MutationRef<
      {
        workspaceSlug: string;
        projectSlug?: string;
        installationId: string;
        accountLogin: string;
        accountType: 'user' | 'organization';
        repositorySelection: 'selected' | 'all';
        repositories?: Array<{ fullName: string; defaultBranch: string }>;
      },
      { ok: boolean }
    >,
  listGitHubInstallations:
    'cloud:listGitHubInstallationsByWorkspaceSlug' as unknown as QueryRef<
      { workspaceSlug: string },
      Array<Record<string, unknown>>
    >,
  saveBillingState: 'cloud:saveBillingState' as unknown as MutationRef<
    {
      workspaceSlug: string;
      customerId: string;
      subscriptionId?: string;
      priceId?: string;
      status: string;
      plan: 'starter' | 'growth' | 'enterprise';
    },
    { ok: boolean }
  >,
  getWorkspaceBilling: 'cloud:getWorkspaceBilling' as unknown as QueryRef<
    { workspaceSlug: string },
    {
      workspaceSlug: string;
      plan: 'starter' | 'growth' | 'enterprise';
      customerId?: string;
      subscriptionId?: string;
      subscriptionStatus?: string;
      priceId?: string;
      currentPeriodEnd?: string;
    } | null
  >,
  recordBillingEvent: 'cloud:recordBillingEvent' as unknown as MutationRef<
    {
      workspaceId?: string;
      externalEventId: string;
      kind:
        | 'checkout_completed'
        | 'customer_updated'
        | 'subscription_created'
        | 'subscription_updated'
        | 'subscription_deleted'
        | 'invoice_paid'
        | 'invoice_payment_failed';
      status: 'received' | 'processed' | 'failed' | 'duplicate';
      occurredAt: string;
      processedAt?: string;
      error?: string;
    },
    Record<string, unknown>
  >,
  publishChannel: 'cloud:publishChannel' as unknown as MutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
      action: 'publish' | 'retry';
    },
    CloudSnapshot
  >,
  updateProjectFeed: 'cloud:syncProject' as unknown as MutationRef<
    { workspaceSlug?: string; projectSlug?: string; feed: DiscoFeed },
    CloudSnapshot
  >,
} as const;

export function createServerConvexClient(convexUrl: string) {
  return new ConvexHttpClient(convexUrl);
}

export async function convexQuery<Args extends Record<string, unknown>, Result>(
  client: ConvexHttpClient,
  ref: QueryRef<Args, Result>,
  args: Args,
) {
  return (await client.query(ref as never, args as never)) as Result;
}

export async function convexMutation<
  Args extends Record<string, unknown>,
  Result,
>(client: ConvexHttpClient, ref: MutationRef<Args, Result>, args: Args) {
  return (await client.mutation(ref as never, args as never)) as Result;
}

export const convexRefs = refs;
export const convexAnyApi = anyApi;

import { ConvexHttpClient } from 'convex/browser';
import type { FunctionReference } from 'convex/server';
import { anyApi } from 'convex/server';
import type { CloudSnapshot } from '../core/cloud-store';
import type { CloudRole, DiscoFeed, OutputChannelKind } from '../core/types';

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
  [key: string]: unknown;
  workspaceSlug: string;
  projectSlug: string;
  artifactKind: 'feed' | 'widget' | 'page';
  payload: Record<string, unknown>;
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
    { jobId: string; workerId: string },
    { ok: boolean }
  >,
  completeJob: 'cloud:completeJob' as unknown as MutationRef<
    { jobId: string; workerId: string; result?: Record<string, unknown> },
    { ok: boolean }
  >,
  failJob: 'cloud:failJob' as unknown as MutationRef<
    { jobId: string; workerId: string; error: string },
    { ok: boolean }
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
  publishChannel: 'cloud:publishChannel' as unknown as MutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      channelKind: OutputChannelKind;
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

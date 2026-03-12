import type {
  ApprovedEntriesDocument,
  DeployProviderKind,
  DiscoConfig,
  DiscoFeed,
  DiscoHostedPageBrandingConfig,
  DiscoHostedPageContentConfig,
  DiscoHostedPageHeroConfig,
  DiscoHostedPageThemeConfig,
  HostedDomainStatus,
  HostedPageSettingsUpdate,
  OutputChannelKind,
  RepoProviderKind,
  ReviewMode,
  WritebackResult,
} from '@disco/core/types';

export type ChannelDeliveryState =
  | 'idle'
  | 'queued'
  | 'delivering'
  | 'delivered'
  | 'failed';
export type ChannelCredentialStatus = 'missing' | 'configured' | 'invalid';
export type ChannelCredentialKind = 'webhook-url' | 'provider-token';
export type CloudRole = 'viewer' | 'editor' | 'publisher' | 'admin';
export type CloudAuthStatus = 'signed-in' | 'signed-out';
export type CloudAuthMode = 'demo' | 'hosted';
export type CloudAuthStrategy = 'none' | 'convex';
export type WebhookProviderKind = 'github';
export type WebhookDeliveryStatus =
  | 'received'
  | 'queued'
  | 'processed'
  | 'duplicate'
  | 'failed';
export type WebhookSignatureStatus = 'skipped' | 'verified' | 'invalid';
export type CloudJobKind =
  | 'sync-project'
  | 'generate-draft'
  | 'publish-draft'
  | 'deliver-channel'
  | 'backfill-project'
  | 'stripe-reconcile';
export type CloudJobStatus = 'queued' | 'running' | 'completed' | 'failed';
export type GitHubAppInstallStatus =
  | 'not-configured'
  | 'ready-to-install'
  | 'installing'
  | 'installed'
  | 'attention';
export type GitHubAppRepositorySelection = 'selected' | 'all';
export type GitHubAppWebhookStatus = 'unknown' | 'ready' | 'missing';
export type DraftReviewPolicy = 'single-approval' | 'all-assigned-reviewers';

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  plan: 'starter' | 'growth' | 'enterprise';
}

export interface CloudUser {
  id: string;
  name: string;
  email: string;
  imageUrl?: string;
  authSubject?: string;
  createdAt: string;
  lastSeenAt?: string;
}

export interface CloudViewerSessionUpdate {
  name?: string;
  email?: string;
  imageUrl?: string;
  authSubject?: string;
  role?: CloudRole;
}

export interface DiscoAuthSession {
  status: CloudAuthStatus;
  mode: CloudAuthMode;
  user?: Pick<CloudUser, 'name' | 'email' | 'imageUrl' | 'authSubject'>;
  role?: CloudRole;
}

export interface CloudAuthSnapshot {
  strategy: CloudAuthStrategy;
  status: 'authenticated' | 'unauthenticated';
  viewerSource: 'hosted' | 'fallback';
  subject?: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  workspaceId?: string;
  tokenHash: string;
  provider: 'github-oauth';
  status: 'active' | 'expired' | 'revoked';
  createdAt: string;
  expiresAt: string;
  lastSeenAt?: string;
  invalidatedAt?: string;
}

export interface WorkspaceMembership {
  id: string;
  workspaceId: string;
  userId: string;
  role: CloudRole;
  status: 'active' | 'invited' | 'revoked';
  joinedAt: string;
}

export interface WorkspaceMemberProfile {
  id: string;
  name: string;
  email: string;
  role: CloudRole;
  status: WorkspaceMembership['status'];
  joinedAt: string;
  imageUrl?: string;
  authSubject?: string;
}

export interface CloudProjectReference {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
}

export interface CloudViewerContext {
  user: CloudUser;
  workspace: Workspace;
  membership: WorkspaceMembership;
  availableProjects: CloudProjectReference[];
  currentProjectId: string;
}

export interface ProjectEnvironment {
  id: string;
  name: string;
  provider: DeployProviderKind;
  shippedAccuracy: 'deploy-correlated' | 'git-inferred';
}

export interface RepositoryConnection {
  id: string;
  provider: RepoProviderKind;
  owner: string;
  name: string;
  branch: string;
  status: 'connected' | 'syncing' | 'attention';
}

export interface RepositoryConnectionUpdate {
  provider?: RepoProviderKind;
  owner?: string;
  name?: string;
  branch?: string;
}

export interface ProjectEnvironmentUpdate {
  id?: string;
  name?: string;
  provider?: DeployProviderKind;
}

export interface ProjectChannelUpdate {
  id: string;
  destinationLabel?: string;
  publishedUrl?: string;
  credentialStatus?: ChannelCredentialStatus;
  credentialLabel?: string;
  credentialUpdatedAt?: string;
  credentialUpdatedBy?: string;
  credentialEndpointHint?: string;
}

export interface ProjectChannelCredentialUpdate {
  id: string;
  secretValue?: string;
  clear?: boolean;
  destinationLabel?: string;
  publishedUrl?: string;
  kind?: ChannelCredentialKind;
}

export interface ResolvedChannelCredential {
  channelId: string;
  kind: Extract<OutputChannelKind, 'slack' | 'discord' | 'email-digest'>;
  credentialKind: ChannelCredentialKind;
  secret: string;
  label?: string;
  endpointHint?: string;
  updatedAt: string;
}

export interface GitHubAppOnboarding {
  status: GitHubAppInstallStatus;
  appSlug?: string;
  appName?: string;
  installUrl?: string;
  callbackState?: string;
  installationId?: string;
  accountLogin?: string;
  accountType?: 'user' | 'organization';
  repositorySelection: GitHubAppRepositorySelection;
  selectedRepositories: string[];
  webhookStatus: GitHubAppWebhookStatus;
  installStartedAt?: string;
  installedAt?: string;
  lastCallbackAt?: string;
  lastSyncedAt?: string;
  lastError?: string;
}

export interface GitHubAppOnboardingUpdate {
  status?: GitHubAppInstallStatus;
  appSlug?: string;
  appName?: string;
  installUrl?: string;
  callbackState?: string;
  installationId?: string;
  accountLogin?: string;
  accountType?: 'user' | 'organization';
  repositorySelection?: GitHubAppRepositorySelection;
  selectedRepositories?: string[];
  webhookStatus?: GitHubAppWebhookStatus;
  installStartedAt?: string;
  installedAt?: string;
  lastCallbackAt?: string;
  lastSyncedAt?: string;
  lastError?: string;
}

export interface GitHubInstallationRecord {
  id: string;
  workspaceId: string;
  provider: 'github';
  installationId: string;
  accountLogin: string;
  accountType: 'user' | 'organization';
  repositorySelection: GitHubAppRepositorySelection;
  installedByUserId?: string;
  installedAt: string;
  suspendedAt?: string;
  lastWebhookAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GitHubInstallationRepositoryRecord {
  id: string;
  installationId: string;
  workspaceId: string;
  fullName: string;
  owner: string;
  name: string;
  defaultBranch: string;
  private: boolean;
  archived: boolean;
  pushedAt?: string;
  updatedAt: string;
}

export interface DraftChangelogBatch {
  id: string;
  title: string;
  shippedAt: string;
  status:
    | 'draft'
    | 'needs_review'
    | 'changes_requested'
    | 'approved'
    | 'published';
  reviewMode: ReviewMode;
  reviewPolicy?: DraftReviewPolicy;
  assignedReviewers?: DraftReviewerAssignment[];
  reviewComments?: DraftReviewComment[];
  publishReadiness?: DraftPublishReadiness;
  editedAt?: string;
  generatedTitle?: string;
  generatedEntries?: import('@disco/core/types').DiscoEntry[];
  history?: DraftHistoryEvent[];
  entries: import('@disco/core/types').DiscoEntry[];
}

export interface DraftEntryUpdate {
  id: string;
  title?: string;
  summary?: string;
}

export interface DraftBatchUpdate {
  title?: string;
  entries?: DraftEntryUpdate[];
}

export interface DraftHistoryEvent {
  id: string;
  kind:
    | 'generated'
    | 'edited'
    | 'reviewer_assigned'
    | 'change_requested'
    | 'approved'
    | 'published';
  actor: string;
  at: string;
  summary: string;
}

export interface DraftReviewerAssignment {
  reviewerId: string;
  reviewerName: string;
  state: 'pending' | 'approved' | 'changes_requested';
  assignedAt: string;
  decidedAt?: string;
  note?: string;
}

export interface DraftReviewComment {
  id: string;
  author: string;
  kind: 'approval_note' | 'change_request' | 'comment';
  body: string;
  createdAt: string;
}

export interface DraftPublishReadiness {
  ready: boolean;
  reason?: string;
}

export interface PublishedChangelogEntry {
  id: string;
  title: string;
  publishedAt: string;
  channelKinds: OutputChannelKind[];
}

export interface DiscoSubscriber {
  id: string;
  email: string;
  source: 'hosted-page' | 'manual';
  status: 'pending_confirmation' | 'active' | 'unsubscribed' | 'bounced';
  createdAt: string;
  confirmedAt?: string;
  unsubscribedAt?: string;
  deliveryPreferences?: {
    emailDigest?: boolean;
  };
  sourceChannel?: OutputChannelKind;
}

export interface ReviewDecision {
  id: string;
  reviewer: string;
  state: 'approved' | 'changes_requested' | 'pending';
  decidedAt?: string;
}

export interface OverrideRule {
  id: string;
  label: string;
  kind: 'ignore-commit' | 'rewrite-title' | 'rewrite-summary' | 'theme-map';
  value: string;
}

export interface ProjectOutputChannel {
  id: string;
  kind: OutputChannelKind;
  label: string;
  status: 'live' | 'draft' | 'attention';
  publishStatus?: 'draft' | 'queued' | 'publishing' | 'published' | 'failed';
  deliveryState?: ChannelDeliveryState;
  destinationLabel?: string;
  publishedUrl?: string;
  lastPublishedAt?: string;
  lastDelivery?: ChannelDeliveryRecord;
  deliveryLog?: ChannelDeliveryRecord[];
  deliverySummary?: string;
  subscriberCount?: number;
  credentialStatus?: ChannelCredentialStatus;
  credentialLabel?: string;
  credentialUpdatedAt?: string;
  credentialUpdatedBy?: string;
  credentialEndpointHint?: string;
  subdomain?: string;
  customDomain?: string;
  domainStatus?: HostedDomainStatus;
  heroOverrides?: DiscoHostedPageHeroConfig;
  brandingOverrides?: DiscoHostedPageBrandingConfig;
  themeOverrides?: DiscoHostedPageThemeConfig;
  contentOverrides?: DiscoHostedPageContentConfig;
}

export interface ChannelDeliveryRecord {
  id: string;
  action: 'publish' | 'retry';
  status: 'delivered' | 'failed';
  summary: string;
  at: string;
  error?: string;
}

export interface ProjectSetupState {
  repoConnected: boolean;
  deployConfigured: boolean;
  hostedConfigured: boolean;
  reviewReady: boolean;
  publishReady: boolean;
}

export interface AnalyticsEvent {
  id: string;
  projectId: string;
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
  occurredAt: string;
}

export interface AnalyticsSummary {
  pageViews: number;
  featuredLinkClicks: number;
  followSubmits: number;
  subscriptions: number;
  channelPublishes: number;
  deliverySuccesses: number;
  deliveryFailures: number;
}

export interface WebhookDeliveryRecord {
  id: string;
  provider: WebhookProviderKind;
  deliveryId: string;
  workspaceId?: string;
  projectId?: string;
  event: string;
  repository?: string;
  ref?: string;
  compareBaseSha?: string;
  compareHeadSha?: string;
  receivedAt: string;
  status: WebhookDeliveryStatus;
  signatureStatus: WebhookSignatureStatus;
  jobIds: string[];
  note?: string;
}

export interface CloudJobRecord {
  id: string;
  kind: CloudJobKind;
  status: CloudJobStatus;
  source: 'webhook' | 'manual';
  workspaceId?: string;
  projectId?: string;
  deliveryId?: string;
  attemptCount?: number;
  maxAttempts?: number;
  claimToken?: string;
  leaseExpiresAt?: string;
  nextRunAt?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  summary: string;
  error?: string;
  payload?: Record<string, unknown>;
  result?: Record<string, unknown>;
}

export interface CloudJobAttemptRecord {
  id: string;
  jobId: string;
  workerId?: string;
  status: 'started' | 'completed' | 'failed';
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface BillingCustomerRecord {
  id: string;
  workspaceId: string;
  provider: 'stripe';
  customerId: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BillingSubscriptionRecord {
  id: string;
  workspaceId: string;
  customerId: string;
  provider: 'stripe';
  subscriptionId: string;
  status:
    | 'trialing'
    | 'active'
    | 'past_due'
    | 'canceled'
    | 'incomplete'
    | 'incomplete_expired'
    | 'unpaid';
  plan: Workspace['plan'];
  priceId: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  cancelAt?: string;
  canceledAt?: string;
  updatedAt: string;
}

export interface BillingEventRecord {
  id: string;
  workspaceId?: string;
  provider: 'stripe';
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
}

export interface ChannelCredentialRecord {
  id: string;
  workspaceId: string;
  projectId: string;
  channelId: string;
  channelKind: Extract<OutputChannelKind, 'slack' | 'discord' | 'email-digest'>;
  credentialKind: ChannelCredentialKind;
  encryptedValue: string;
  endpointHint: string;
  status: ChannelCredentialStatus;
  configuredAt: string;
  updatedAt: string;
  configuredByUserId?: string;
  updatedByLabel: string;
}

export type PublicArtifactKind =
  | 'hosted-page'
  | 'feed-json'
  | 'widget-json'
  | 'widget-script';

export interface PublicArtifactRecord {
  id: string;
  workspaceId: string;
  projectId: string;
  kind: PublicArtifactKind;
  path: string;
  contentType: string;
  body?: string;
  etag?: string;
  publishedAt: string;
  updatedAt: string;
  host?: string;
  customDomain?: string;
  domainStatus?: HostedDomainStatus;
}

export interface CloudProject {
  id: string;
  name: string;
  slug: string;
  workspace: Workspace;
  workspaceMembers: WorkspaceMemberProfile[];
  repository: RepositoryConnection;
  githubApp: GitHubAppOnboarding;
  environments: ProjectEnvironment[];
  channels: ProjectOutputChannel[];
  projectSetup: ProjectSetupState;
  drafts: DraftChangelogBatch[];
  publishedEntries: PublishedChangelogEntry[];
  subscribers: DiscoSubscriber[];
  reviewQueue: ReviewDecision[];
  overrideRules: OverrideRule[];
}

export interface CloudStateMetadata {
  lastPublishAt?: string;
  lastGitHubSyncAt?: string;
  lastGitHubSyncHeadSha?: string;
  stateVersion: 1;
}

export interface CloudState {
  feed: DiscoFeed;
  project: CloudProject;
  viewer: CloudViewerContext;
  approvedEntries: ApprovedEntriesDocument;
  webhookDeliveries: WebhookDeliveryRecord[];
  jobs: CloudJobRecord[];
  analyticsEvents: AnalyticsEvent[];
  lastWriteback?: WritebackResult;
  metadata: CloudStateMetadata;
}

export type { DiscoConfig, HostedPageSettingsUpdate };

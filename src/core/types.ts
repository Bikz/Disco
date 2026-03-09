export type BundlingMode = 'deploy' | 'weekly';
export type DiscoEntryKind = 'Improvement' | 'New' | 'Performance';
export type WebhookFormat = 'slack' | 'discord';
export type RepoProviderKind = 'github' | 'gitlab' | 'local';
export type DeployProviderKind = 'vercel' | 'render' | 'generic' | 'none';
export type DeployMode = 'webhook' | 'git-only' | 'manual';
export type ReviewMode = 'app-writeback' | 'repo-only' | 'dashboard-canonical';
export type WritebackStrategy = 'commit' | 'pull-request';
export type DraftReviewPolicy = 'single-approval' | 'all-assigned-reviewers';
export type HostedPageNameTreatment =
  | 'product-name'
  | 'wordmark'
  | 'logo-lockup';
export type HostedPageAccentTone = 'cyan' | 'lime' | 'peach' | 'rose';
export type HostedPageSurfaceTone = 'glass' | 'ink';
export type HostedPageDensity = 'airy' | 'compact';
export type OutputChannelKind =
  | 'hosted-page'
  | 'embed-feed'
  | 'widget'
  | 'slack'
  | 'discord'
  | 'email-digest';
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
export type HostedDomainStatus =
  | 'not-configured'
  | 'pending-verification'
  | 'verified'
  | 'attention';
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

export interface DiscoHighlight {
  headline: string;
  detail: string;
}

export interface DiscoSourceCommit {
  hash: string;
  subject: string;
  committedAt: string;
  type: string;
  scope: string | null;
}

export interface DiscoEntryDeploy {
  provider: DeployProviderKind;
  environment: string;
  commitHash: string;
  deployedAt: string;
  deploymentId?: string;
  deploymentUrl?: string;
  inferred: boolean;
}

export interface DiscoEntryLinks {
  siteUrl?: string;
  commitUrl?: string;
  pullRequestUrl?: string;
  deploymentUrl?: string;
}

export interface DiscoEntry {
  id: string;
  title: string;
  summary: string;
  shippedAt: string;
  kind: DiscoEntryKind;
  themes: string[];
  highlights: DiscoHighlight[];
  dayTitle?: string;
  dayDescription?: string;
  sources: DiscoSourceCommit[];
  deploy?: DiscoEntryDeploy;
  links?: DiscoEntryLinks;
}

export interface DiscoFeedProject {
  name: string;
  slug: string;
  targetRepo: string;
  generatedAt: string;
  publishedAt?: string;
  siteUrl?: string;
  sourceOfTruth: 'git';
  reviewMode: ReviewMode;
}

export interface DiscoFeedOverview {
  entries: number;
  commitsConsidered: number;
  customerVisibleCommits: number;
  shippingIntensity: string;
  mode?: BundlingMode;
  shippedAccuracy: 'deploy-correlated' | 'git-inferred';
}

export interface DiscoFeed {
  project: DiscoFeedProject;
  overview: DiscoFeedOverview;
  entries: DiscoEntry[];
}

export interface DiscoFilterConfig {
  customerPathHints?: string[];
  nonCustomerPathHints?: string[];
  internalPathHints?: string[];
  excludedSubjectHints?: string[];
  internalSubjectHints?: string[];
  userFacingRefactorHints?: string[];
  visibleExceptions?: string[];
}

export interface DiscoRepoConfig {
  provider?: RepoProviderKind;
  repositoryUrl?: string;
  owner?: string;
  name?: string;
  defaultBranch?: string;
}

export interface DiscoDeployConfig {
  mode?: DeployMode;
  provider?: DeployProviderKind;
  environment?: string;
  webhookSecretEnvVar?: string;
}

export interface DiscoHostedPageHeroConfig {
  eyebrow?: string;
  title?: string;
  summary?: string;
}

export interface DiscoHostedPageBrandingConfig {
  logoUrl?: string;
  logoAlt?: string;
  wordmark?: string;
  nameTreatment?: HostedPageNameTreatment;
}

export interface DiscoHostedPageThemeConfig {
  accentTone?: HostedPageAccentTone;
  surfaceTone?: HostedPageSurfaceTone;
  density?: HostedPageDensity;
}

export interface DiscoHostedPageFeaturedLink {
  label: string;
  url: string;
}

export interface DiscoHostedPageFollowConfig {
  enabled?: boolean;
  label?: string;
  url?: string;
  text?: string;
  confirmationMode?: 'none' | 'email';
  emailDigestDefault?: boolean;
  placeholder?: string;
}

export interface DiscoHostedPageContentConfig {
  aboutTitle?: string;
  aboutBody?: string;
  featuredLinks?: DiscoHostedPageFeaturedLink[];
  follow?: DiscoHostedPageFollowConfig;
}

export interface DiscoHostedPageConfig {
  enabled?: boolean;
  subdomain?: string;
  customDomain?: string;
  hero?: DiscoHostedPageHeroConfig;
  branding?: DiscoHostedPageBrandingConfig;
  theme?: DiscoHostedPageThemeConfig;
  content?: DiscoHostedPageContentConfig;
}

export interface DiscoOutputConfig {
  hostedPage?: DiscoHostedPageConfig;
  embed?: {
    enabled?: boolean;
    json?: boolean;
    widget?: boolean;
  };
  notifications?: {
    slack?: boolean;
    discord?: boolean;
    emailDigest?: boolean;
  };
  feedPath?: string;
  entriesPath?: string;
  entriesYamlPath?: string;
  projectSettingsPath?: string;
}

export interface DiscoReviewConfig {
  mode?: ReviewMode;
  writebackBranch?: string;
  writebackStrategy?: WritebackStrategy;
  autoPublishOnApproval?: boolean;
  reviewers?: string[];
}

export interface DiscoConfig {
  version?: 1;
  productName: string;
  repoPath: string;
  siteUrl?: string;
  includeSources?: boolean;
  webhookUrl?: string;
  webhookFormat?: WebhookFormat;
  bundling?: {
    mode?: BundlingMode;
    days?: number;
    maxEntries?: number;
  };
  filters?: DiscoFilterConfig;
  repo?: DiscoRepoConfig;
  deploy?: DiscoDeployConfig;
  outputs?: DiscoOutputConfig;
  review?: DiscoReviewConfig;
}

export interface RepoCommitRecord {
  hash: string;
  subject: string;
  body: string;
  author: string;
  committedAt: string;
  files: string[];
  type: string;
  scope: string | null;
}

export interface RepoPullRequestRecord {
  id: string;
  title: string;
  url?: string;
  mergedAt?: string;
  labels?: string[];
  commitHashes?: string[];
}

export interface DeployEvent {
  id: string;
  provider: DeployProviderKind;
  environment: string;
  commitHash: string;
  deployedAt: string;
  url?: string;
  status: 'success' | 'failed' | 'queued' | 'in_progress';
}

export interface RepoProvider {
  key: RepoProviderKind;
  label: string;
  listCommits(
    repoPath: string,
    days: number,
    maxCount: number,
  ): Promise<RepoCommitRecord[]>;
  listPullRequests?(
    repoPath: string,
    commitHashes: string[],
  ): Promise<RepoPullRequestRecord[]>;
}

export interface DeployProvider {
  key: DeployProviderKind;
  label: string;
  listDeployEvents?(input: {
    repoPath: string;
    commitHashes: string[];
  }): Promise<DeployEvent[]>;
  normalizeWebhookPayload?(payload: unknown): Promise<DeployEvent[]>;
}

export interface Publisher {
  key: OutputChannelKind;
  label: string;
  publish(feed: DiscoFeed, config: DiscoConfig): Promise<void>;
}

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
  generatedEntries?: DiscoEntry[];
  history?: DraftHistoryEvent[];
  entries: DiscoEntry[];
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

export interface ApprovedDiscoEntry {
  id: string;
  projectSlug: string;
  projectName: string;
  approvedAt: string;
  approvedFromDraftId: string;
  title: string;
  summary: string;
  shippedAt: string;
  kind: DiscoEntryKind;
  themes: string[];
  highlights: DiscoHighlight[];
  dayTitle?: string;
  dayDescription?: string;
  sources: DiscoSourceCommit[];
  deploy?: DiscoEntryDeploy;
  links?: DiscoEntryLinks;
}

export interface ApprovedEntriesDocument {
  version: 1;
  project: {
    name: string;
    slug: string;
    targetRepo: string;
  };
  updatedAt: string;
  entries: ApprovedDiscoEntry[];
}

export interface DiscoProjectSettingsDocument {
  version: 1;
  project: {
    name: string;
    slug: string;
    targetRepo: string;
  };
  updatedAt: string;
  hostedPage: HostedPageSettingsUpdate;
}

export interface WritebackResult {
  strategy: WritebackStrategy;
  branch: string;
  branchUrl?: string;
  commitSha?: string;
  commitUrl?: string;
  pullRequestNumber?: number;
  pullRequestUrl?: string;
  writtenPaths: string[];
  publishedAt: string;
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

export interface HostedPageSettingsUpdate {
  customDomain?: string;
  subdomain?: string;
  domainStatus?: HostedDomainStatus;
  hero?: DiscoHostedPageHeroConfig;
  branding?: DiscoHostedPageBrandingConfig;
  theme?: DiscoHostedPageThemeConfig;
  content?: DiscoHostedPageContentConfig;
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

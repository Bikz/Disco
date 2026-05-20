export type BundlingMode = 'deploy' | 'weekly';
export type DiscoEntryKind = 'Improvement' | 'New' | 'Performance';
export type WebhookFormat = 'slack' | 'discord';
export type RepoProviderKind = 'github' | 'gitlab' | 'bitbucket' | 'local';
export type DeployProviderKind = 'vercel' | 'render' | 'generic' | 'none';
export type DeployMode = 'webhook' | 'git-only' | 'manual';
export type ReviewMode = 'app-writeback' | 'repo-only' | 'dashboard-canonical';
export type WritebackStrategy = 'commit' | 'pull-request';
export type DiscoEnrichmentProvider =
  | 'google-genai'
  | 'vertex'
  | 'openai'
  | 'openrouter';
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
export type HostedDomainStatus =
  | 'not-configured'
  | 'pending-verification'
  | 'verified'
  | 'attention';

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

export type ChangelogEvidenceKind =
  | 'commit'
  | 'pull_request'
  | 'review'
  | 'label'
  | 'branch'
  | 'build'
  | 'deployment'
  | 'release_tag'
  | 'release_window';

export type ChangelogEntryCategory =
  | 'new'
  | 'improved'
  | 'fixed'
  | 'performance'
  | 'security'
  | 'breaking'
  | 'internal';

export type ChangelogEntryAudience =
  | 'external-users'
  | 'admins'
  | 'developers'
  | 'internal';

export type ChangelogPublishVisibility = 'public' | 'internal' | 'hidden';

export interface ChangelogEvidenceActor {
  name: string;
  email?: string;
  url?: string;
}

export interface ChangelogEvidenceRef {
  id: string;
  kind: ChangelogEvidenceKind;
  title: string;
  url?: string;
  provider?: string;
  occurredAt?: string;
  commitHash?: string;
  sourceId?: string;
}

export interface ChangelogEvidence {
  id: string;
  kind: ChangelogEvidenceKind;
  title: string;
  summary?: string;
  body?: string;
  url?: string;
  provider?: string;
  repository?: string;
  branch?: string;
  commitHash?: string;
  commitHashes?: string[];
  status?: string;
  environment?: string;
  labels?: string[];
  reviewers?: string[];
  files?: string[];
  actor?: ChangelogEvidenceActor;
  occurredAt: string;
  sourceId?: string;
  metadata?: Record<string, unknown>;
}

export interface ChangelogEntryFlags {
  breakingChange: boolean;
  security: boolean;
  internalOnly: boolean;
}

export interface ChangelogEntryGenerationMetadata {
  pipelineVersion: 'evidence-v1';
  source: 'deterministic' | 'ai-rewrite' | 'deterministic-fallback';
  generatedAt: string;
  groupingKey: string;
  rules: string[];
  cacheKey?: string;
  model?: string;
}

export interface GeneratedChangelogEntry {
  id: string;
  title: string;
  summary: string;
  category: ChangelogEntryCategory;
  audience: ChangelogEntryAudience;
  confidence: number;
  evidence: ChangelogEvidenceRef[];
  flags: ChangelogEntryFlags;
  visibility: ChangelogPublishVisibility;
  generation: ChangelogEntryGenerationMetadata;
}

export interface ChangelogBuildSignal {
  id: string;
  name: string;
  status: 'queued' | 'in_progress' | 'success' | 'failure' | 'cancelled';
  commitHash?: string;
  branch?: string;
  startedAt?: string;
  completedAt?: string;
  url?: string;
  provider?: string;
}

export interface ChangelogReleaseTag {
  name: string;
  title?: string;
  body?: string;
  targetCommitHash?: string;
  targetRef?: string;
  draft?: boolean;
  prerelease?: boolean;
  url?: string;
  publishedAt?: string;
  provider?: string;
}

export interface ChangelogReleaseWindow {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  description?: string;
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
  category?: ChangelogEntryCategory;
  audience?: ChangelogEntryAudience;
  confidence?: number;
  evidence?: ChangelogEvidenceRef[];
  flags?: ChangelogEntryFlags;
  visibility?: ChangelogPublishVisibility;
  generation?: ChangelogEntryGenerationMetadata;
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

export interface DiscoEnrichmentConfig {
  enabled?: boolean;
  provider?: DiscoEnrichmentProvider;
  model?: string;
  baseUrl?: string;
  maxConcurrency?: number;
  timeoutMs?: number;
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
  enrichment?: DiscoEnrichmentConfig;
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
  category?: ChangelogEntryCategory;
  audience?: ChangelogEntryAudience;
  confidence?: number;
  evidence?: ChangelogEvidenceRef[];
  flags?: ChangelogEntryFlags;
  visibility?: ChangelogPublishVisibility;
  generation?: ChangelogEntryGenerationMetadata;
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

export interface HostedPageSettingsUpdate {
  customDomain?: string;
  subdomain?: string;
  domainStatus?: HostedDomainStatus;
  hero?: DiscoHostedPageHeroConfig;
  branding?: DiscoHostedPageBrandingConfig;
  theme?: DiscoHostedPageThemeConfig;
  content?: DiscoHostedPageContentConfig;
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

import type { CloudSnapshot } from './cloud-store';
import type {
  CloudRole,
  CloudViewerSessionUpdate,
  DeployEvent,
  DraftBatchUpdate,
  GitHubAppOnboardingUpdate,
  HostedPageSettingsUpdate,
  ProjectChannelCredentialUpdate,
  ProjectChannelUpdate,
  ProjectEnvironmentUpdate,
  RepositoryConnectionUpdate,
} from './types';

const configuredBaseUrl = import.meta.env.VITE_DISCO_API_URL?.trim();
const baseUrl =
  configuredBaseUrl ||
  (import.meta.env.DEV ? 'http://localhost:8787' : undefined);

function resolveBaseUrl() {
  if (!baseUrl) {
    throw new Error(
      'VITE_DISCO_API_URL is required for hosted Disco Cloud requests.',
    );
  }

  return baseUrl;
}

export async function fetchCloudSnapshot() {
  return request<CloudSnapshot>('/api/project', {
    method: 'GET',
  });
}

export async function fetchCloudScopedProject(
  workspaceSlug: string,
  projectSlug: string,
) {
  return request<CloudSnapshot>(
    `/api/workspaces/${encodeURIComponent(workspaceSlug)}/projects/${encodeURIComponent(projectSlug)}`,
    {
      method: 'GET',
    },
  );
}

export async function fetchCloudSession() {
  return request<{
    authenticated: boolean;
    session: null | {
      user: {
        name: string;
        email: string;
        imageUrl?: string;
        authSubject: string;
      };
      workspaceSlug?: string;
      role?: CloudRole;
      expiresAt: string;
    };
  }>('/api/me', {
    method: 'GET',
  });
}

export function buildGitHubSignInUrl(input: {
  workspaceSlug: string;
  projectSlug?: string;
  returnTo?: string;
}) {
  const url = new URL('/api/auth/github/start', resolveBaseUrl());
  url.searchParams.set('workspaceSlug', input.workspaceSlug);
  if (input.projectSlug) {
    url.searchParams.set('projectSlug', input.projectSlug);
  }
  if (input.returnTo) {
    url.searchParams.set('returnTo', input.returnTo);
  }
  return url.toString();
}

export function getCloudSignOutUrl() {
  return new URL('/api/auth/logout', resolveBaseUrl()).toString();
}

export async function signOutCloudSession() {
  return request<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function createBillingCheckoutSession(
  plan: 'starter' | 'growth' | 'enterprise',
) {
  return request<{ url: string }>('/api/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ plan }),
  });
}

export async function createBillingPortalSession() {
  return request<{ url: string }>('/api/billing/portal', {
    method: 'POST',
  });
}

export async function syncCloudProject() {
  return request<CloudSnapshot>('/api/projects/sync', {
    method: 'POST',
  });
}

export async function backfillCloudProject(payload?: {
  days?: number;
  maxCount?: number;
}) {
  return request<CloudSnapshot>('/api/projects/backfill', {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });
}

export async function updateCloudViewerSession(
  payload: CloudViewerSessionUpdate,
) {
  return request<CloudSnapshot>('/api/viewer/session', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function inviteCloudWorkspaceMember(payload: {
  name: string;
  email: string;
  role: 'viewer' | 'editor' | 'publisher' | 'admin';
}) {
  return request<CloudSnapshot>('/api/workspace/members', {
    body: JSON.stringify(payload),
    method: 'POST',
  });
}

export async function updateCloudWorkspaceMemberRole(
  memberId: string,
  payload: {
    role: 'viewer' | 'editor' | 'publisher' | 'admin';
  },
) {
  return request<CloudSnapshot>(`/api/workspace/members/${memberId}`, {
    body: JSON.stringify(payload),
    method: 'PATCH',
  });
}

export async function fetchCloudAutomation() {
  return request<{
    jobs: CloudSnapshot['jobs'];
    webhookDeliveries: CloudSnapshot['webhookDeliveries'];
  }>('/api/jobs', {
    method: 'GET',
  });
}

export async function generateCloudDraft() {
  return request<CloudSnapshot>('/api/drafts/generate', {
    method: 'POST',
  });
}

export async function approveCloudDraft(draftId: string) {
  return request<CloudSnapshot>(`/api/drafts/${draftId}/approve`, {
    method: 'POST',
  });
}

export async function updateCloudDraft(
  draftId: string,
  payload: DraftBatchUpdate,
) {
  return request<CloudSnapshot>(`/api/drafts/${draftId}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendDeployEvent(
  payload: Partial<
    Pick<
      DeployEvent,
      'provider' | 'environment' | 'commitHash' | 'deployedAt' | 'url'
    >
  >,
) {
  return request<CloudSnapshot>('/api/deploy-events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendGitHubWebhook(payload: {
  deliveryId: string;
  event?: string;
  repository?: string;
  ref?: string;
}) {
  return request<{
    accepted: boolean;
    duplicate: boolean;
    delivery?: CloudSnapshot['webhookDeliveries'][number];
    queuedJobs: CloudSnapshot['jobs'];
  }>('/api/webhooks/github', {
    method: 'POST',
    headers: {
      'x-github-delivery': payload.deliveryId,
      'x-github-event': payload.event ?? 'push',
    },
    body: JSON.stringify({
      deliveryId: payload.deliveryId,
      event: payload.event ?? 'push',
      repository: payload.repository,
      ref: payload.ref,
    }),
  });
}

export async function runCloudJobs() {
  return request<CloudSnapshot>('/api/jobs/run', {
    method: 'POST',
  });
}

export async function updateCloudHostedPageSettings(
  payload: HostedPageSettingsUpdate,
) {
  return request<CloudSnapshot>('/api/projects/hosted-page', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function verifyCloudHostedDomain() {
  return request<CloudSnapshot>('/api/projects/hosted-page/verify', {
    method: 'POST',
  });
}

export async function subscribeToCloudProject(email: string) {
  return request<CloudSnapshot>('/api/subscribers', {
    method: 'POST',
    body: JSON.stringify({
      email,
      source: 'hosted-page',
    }),
  });
}

export async function publishCloudChannel(channelId: string) {
  return request<CloudSnapshot>(`/api/channels/${channelId}/publish`, {
    method: 'POST',
  });
}

export async function updateCloudChannel(
  channelId: string,
  payload: Omit<ProjectChannelUpdate, 'id'>,
) {
  return request<CloudSnapshot>(`/api/channels/${channelId}/settings`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCloudChannelCredentials(
  channelId: string,
  payload: Omit<ProjectChannelCredentialUpdate, 'id'>,
) {
  return request<CloudSnapshot>(`/api/channels/${channelId}/credentials`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function retryCloudChannel(channelId: string) {
  return request<CloudSnapshot>(`/api/channels/${channelId}/retry`, {
    method: 'POST',
  });
}

export async function updateCloudDraftReviewers(
  draftId: string,
  reviewers: Array<{ reviewerId: string; reviewerName: string }>,
) {
  return request<CloudSnapshot>(`/api/drafts/${draftId}/reviewers`, {
    method: 'POST',
    body: JSON.stringify({ reviewers }),
  });
}

export async function submitCloudDraftReview(
  draftId: string,
  payload: {
    reviewerId: string;
    reviewerName: string;
    state: 'approved' | 'changes_requested';
    note?: string;
  },
) {
  return request<CloudSnapshot>(`/api/drafts/${draftId}/reviews`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function addCloudChangeRequest(
  draftId: string,
  payload: { author: string; body: string },
) {
  return request<CloudSnapshot>(`/api/drafts/${draftId}/change-requests`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchCloudAnalytics() {
  return request<{
    pageViews: number;
    featuredLinkClicks: number;
    followSubmits: number;
    subscriptions: number;
    channelPublishes: number;
    deliverySuccesses: number;
    deliveryFailures: number;
  }>('/api/projects/current/analytics', {
    method: 'GET',
  });
}

export async function recordCloudAnalyticsEvent(payload: {
  kind:
    | 'page_view'
    | 'featured_link_click'
    | 'follow_submit'
    | 'subscription_success'
    | 'channel_publish'
    | 'delivery_success'
    | 'delivery_failure';
  channelKind?: string;
  metadata?: Record<string, string | number | boolean>;
}) {
  return request<{
    analytics: {
      pageViews: number;
      featuredLinkClicks: number;
      followSubmits: number;
      subscriptions: number;
      channelPublishes: number;
      deliverySuccesses: number;
      deliveryFailures: number;
    };
  }>('/api/analytics/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createCloudProject(payload: {
  name?: string;
  slug?: string;
}) {
  return request<CloudSnapshot>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function connectCloudRepository(projectId: string) {
  return request<CloudSnapshot>(`/api/projects/${projectId}/repository`, {
    method: 'POST',
  });
}

export async function updateCloudRepository(
  projectId: string,
  payload: RepositoryConnectionUpdate,
) {
  return request<CloudSnapshot>(`/api/projects/${projectId}/repository`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function configureCloudDeploy(projectId: string) {
  return request<CloudSnapshot>(`/api/projects/${projectId}/deploy`, {
    method: 'POST',
  });
}

export async function updateCloudDeploy(
  projectId: string,
  payload: ProjectEnvironmentUpdate,
) {
  return request<CloudSnapshot>(`/api/projects/${projectId}/deploy`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCloudGitHubApp(
  projectId: string,
  payload: GitHubAppOnboardingUpdate,
) {
  return request<CloudSnapshot>(`/api/projects/${projectId}/github`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function startCloudGitHubAppInstall(projectId: string) {
  return request<{
    snapshot: CloudSnapshot;
    installUrl?: string;
  }>(`/api/projects/${projectId}/github/install/start`, {
    method: 'POST',
  });
}

export async function completeCloudGitHubAppInstall(
  projectId: string,
  payload: {
    state?: string;
    installationId?: string;
    installation_id?: string;
    accountLogin?: string;
    accountType?: 'organization' | 'user';
  },
) {
  return request<CloudSnapshot>(
    `/api/projects/${projectId}/github/install/callback`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function discoverCloudGitHubRepositories(projectId: string) {
  return request<CloudSnapshot>(
    `/api/projects/${projectId}/github/repositories/discover`,
    {
      method: 'POST',
    },
  );
}

export async function configureCloudChannels(projectId: string) {
  return request<CloudSnapshot>(`/api/projects/${projectId}/channels`, {
    method: 'POST',
  });
}

export async function unsubscribeCloudSubscriber(subscriberId: string) {
  return request<CloudSnapshot>(
    `/api/subscribers/${subscriberId}/unsubscribe`,
    {
      method: 'POST',
    },
  );
}

async function request<T>(pathname: string, init: RequestInit) {
  const response = await fetch(`${resolveBaseUrl()}${pathname}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Cloud request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

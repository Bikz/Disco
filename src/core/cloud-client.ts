import type { CloudSnapshot } from './cloud-store';
import type {
  DeployEvent,
  DraftBatchUpdate,
  HostedPageSettingsUpdate,
} from './types';

const baseUrl = import.meta.env.VITE_DISCO_API_URL ?? 'http://localhost:8787';

export async function fetchCloudSnapshot() {
  return request<CloudSnapshot>('/api/project', {
    method: 'GET',
  });
}

export async function syncCloudProject() {
  return request<CloudSnapshot>('/api/projects/sync', {
    method: 'POST',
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

export async function updateCloudHostedPageSettings(
  payload: HostedPageSettingsUpdate,
) {
  return request<CloudSnapshot>('/api/projects/hosted-page', {
    method: 'POST',
    body: JSON.stringify(payload),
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

async function request<T>(pathname: string, init: RequestInit) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Cloud request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

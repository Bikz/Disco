import type {
  DeployEvent,
  DeployProvider,
  DeployProviderKind,
  RepoProvider,
  RepoProviderKind,
  RepoPullRequestRecord,
} from './types';

export const repoProviderCatalog: Array<{
  key: RepoProviderKind;
  label: string;
  status: 'stable' | 'beta' | 'planned';
  notes: string;
}> = [
  {
    key: 'github',
    label: 'GitHub App',
    status: 'stable',
    notes:
      'Primary hosted integration for repo sync, PR metadata, and writeback.',
  },
  {
    key: 'gitlab',
    label: 'GitLab',
    status: 'beta',
    notes:
      'Provider-neutral contracts exist, but self-serve hosted discovery, replay UI, writeback, deploy, and release parity remain beta-gated.',
  },
  {
    key: 'bitbucket',
    label: 'Bitbucket',
    status: 'beta',
    notes:
      'Provider-neutral contracts exist, but hosted adapter support remains beta-gated until discovery, replay UI, writeback, deploy, and release parity mature.',
  },
  {
    key: 'local',
    label: 'Local Git',
    status: 'stable',
    notes: 'CLI and CI fallback for teams without hosted repo installation.',
  },
];

export const deployProviderCatalog: Array<{
  key: DeployProviderKind;
  label: string;
  status: 'stable' | 'beta' | 'planned';
  notes: string;
}> = [
  {
    key: 'vercel',
    label: 'Vercel',
    status: 'beta',
    notes:
      'Configuration and webhook normalization are available; managed hosted deploy sync remains a Cloud workflow.',
  },
  {
    key: 'render',
    label: 'Render',
    status: 'beta',
    notes:
      'Configuration and webhook normalization are available; managed hosted deploy sync remains a Cloud workflow.',
  },
  {
    key: 'generic',
    label: 'Generic Webhook',
    status: 'stable',
    notes: 'Bring-your-own deployment event payload with normalized SHAs.',
  },
  {
    key: 'none',
    label: 'Git-only inferred',
    status: 'stable',
    notes: 'Fallback mode when no deploy signal exists yet.',
  },
];

export function detectRepoProviderFromUrl(
  repositoryUrl?: string,
): RepoProviderKind {
  if (!repositoryUrl) {
    return 'local';
  }

  if (repositoryUrl.includes('github.com')) {
    return 'github';
  }

  if (repositoryUrl.includes('gitlab.com')) {
    return 'gitlab';
  }

  if (repositoryUrl.includes('bitbucket.org')) {
    return 'bitbucket';
  }

  return 'local';
}

export function detectDeployProviderFromUrl(url?: string): DeployProviderKind {
  if (!url) {
    return 'none';
  }

  if (url.includes('vercel.app')) {
    return 'vercel';
  }

  if (url.includes('onrender.com')) {
    return 'render';
  }

  return 'generic';
}

export function createLocalRepoProvider(
  listCommits: RepoProvider['listCommits'] = createUnavailableCommitLoader(
    'local',
  ),
): RepoProvider {
  return {
    key: 'local',
    label: 'Local Git',
    listCommits,
  };
}

export function createGithubRepoProvider(
  listCommits: RepoProvider['listCommits'] = createUnavailableCommitLoader(
    'github',
  ),
  listPullRequests: RepoProvider['listPullRequests'] = createEmptyPullRequestLoader,
): RepoProvider {
  return {
    key: 'github',
    label: 'GitHub App',
    listCommits,
    listPullRequests,
  };
}

export function createGitlabRepoProvider(
  listCommits: RepoProvider['listCommits'] = createUnavailableCommitLoader(
    'gitlab',
  ),
  listPullRequests: RepoProvider['listPullRequests'] = createEmptyPullRequestLoader,
): RepoProvider {
  return {
    key: 'gitlab',
    label: 'GitLab',
    listCommits,
    listPullRequests,
  };
}

export function createBitbucketRepoProvider(
  listCommits: RepoProvider['listCommits'] = createUnavailableCommitLoader(
    'bitbucket',
  ),
  listPullRequests: RepoProvider['listPullRequests'] = createEmptyPullRequestLoader,
): RepoProvider {
  return {
    key: 'bitbucket',
    label: 'Bitbucket',
    listCommits,
    listPullRequests,
  };
}

export function createGenericDeployProvider(): DeployProvider {
  return {
    key: 'generic',
    label: 'Generic Webhook',
    async listDeployEvents() {
      return [];
    },
    async normalizeWebhookPayload(payload) {
      return normalizeGenericWebhookPayload(payload);
    },
  };
}

export function createVercelDeployProvider(): DeployProvider {
  return {
    key: 'vercel',
    label: 'Vercel',
    async listDeployEvents() {
      return [];
    },
    async normalizeWebhookPayload(payload) {
      return normalizeVercelWebhookPayload(payload);
    },
  };
}

export function createRenderDeployProvider(): DeployProvider {
  return {
    key: 'render',
    label: 'Render',
    async listDeployEvents() {
      return [];
    },
    async normalizeWebhookPayload(payload) {
      return normalizeRenderWebhookPayload(payload);
    },
  };
}

export function createNoopDeployProvider(
  key: DeployProviderKind,
  label: string,
): DeployProvider {
  return {
    key,
    label,
    async listDeployEvents() {
      return [];
    },
    async normalizeWebhookPayload() {
      return [];
    },
  };
}

export function resolveRepoProvider(kind: RepoProviderKind): RepoProvider {
  switch (kind) {
    case 'github':
      return createGithubRepoProvider();
    case 'gitlab':
      return createGitlabRepoProvider();
    case 'bitbucket':
      return createBitbucketRepoProvider();
    default:
      return createLocalRepoProvider();
  }
}

export function resolveDeployProvider(
  kind: DeployProviderKind,
): DeployProvider {
  switch (kind) {
    case 'vercel':
      return createVercelDeployProvider();
    case 'render':
      return createRenderDeployProvider();
    case 'generic':
      return createGenericDeployProvider();
    default:
      return createNoopDeployProvider('none', 'Git-only inferred');
  }
}

function createEmptyPullRequestLoader(): Promise<RepoPullRequestRecord[]> {
  return Promise.resolve([]);
}

function normalizeGenericWebhookPayload(payload: unknown): DeployEvent[] {
  const candidates = Array.isArray(payload) ? payload : [payload];

  return candidates
    .map((candidate, index) => normalizeGenericEvent(candidate, index))
    .filter((event): event is DeployEvent => Boolean(event));
}

function normalizeGenericEvent(
  payload: unknown,
  index: number,
): DeployEvent | null {
  if (!isRecord(payload)) {
    return null;
  }

  const commitHash = pickString(
    payload.commitHash,
    payload.commitSHA,
    payload.commitSha,
    payload.sha,
    payload.ref,
  );
  if (!commitHash) {
    return null;
  }

  return {
    id: pickString(payload.id, payload.deploymentId) ?? `generic_${index}`,
    provider:
      normalizeDeployProviderKind(pickString(payload.provider)) ??
      detectDeployProviderFromUrl(pickString(payload.url)),
    environment:
      pickString(payload.environment, payload.target) ?? 'production',
    commitHash,
    deployedAt:
      pickString(payload.deployedAt, payload.createdAt) ??
      new Date().toISOString(),
    url: pickString(payload.url),
    status: normalizeStatus(pickString(payload.status), 'success') ?? 'success',
  };
}

function normalizeVercelWebhookPayload(payload: unknown): DeployEvent[] {
  if (!isRecord(payload)) {
    return [];
  }

  const type = pickString(payload.type) ?? 'deployment.succeeded';
  const body = asRecord(payload.payload);
  const deployment = asRecord(body?.deployment);
  const meta = asRecord(deployment?.meta);
  const commitHash = pickString(
    meta?.githubCommitSha,
    meta?.githubCommitRef,
    meta?.commitSha,
    meta?.commitHash,
  );

  if (!commitHash) {
    return [];
  }

  const status = normalizeVercelStatus(type);
  if (!status) {
    return [];
  }

  return [
    {
      id: pickString(payload.id, deployment?.id) ?? 'vercel_webhook',
      provider: 'vercel',
      environment: pickString(body?.target) ?? 'production',
      commitHash,
      deployedAt:
        pickString(payload.createdAt, deployment?.createdAt) ??
        new Date().toISOString(),
      url: pickString(deployment?.url, asRecord(body?.links)?.deployment),
      status,
    },
  ];
}

function normalizeRenderWebhookPayload(payload: unknown): DeployEvent[] {
  if (!isRecord(payload)) {
    return [];
  }

  const type = pickString(payload.type, asRecord(payload.event)?.type);
  const status = normalizeRenderStatus(
    type,
    pickString(payload.status, asRecord(payload.payload)?.status),
  );
  if (!status) {
    return [];
  }

  const nestedPayload = asRecord(payload.payload);
  const nestedData = asRecord(payload.data);
  const commit = coalesceRecord(
    asRecord(payload.commit),
    asRecord(nestedPayload?.commit),
    asRecord(nestedData?.commit),
    asRecord(asRecord(nestedPayload?.service)?.commit),
  );
  const service = coalesceRecord(
    asRecord(payload.service),
    asRecord(nestedPayload?.service),
    asRecord(nestedData?.service),
  );
  const deploy = coalesceRecord(
    asRecord(payload.deploy),
    asRecord(nestedPayload?.deploy),
    asRecord(nestedData?.deploy),
  );
  const commitHash = pickString(commit?.sha, commit?.id, commit?.commit);

  if (!commitHash) {
    return [];
  }

  return [
    {
      id: pickString(payload.id, deploy?.id, service?.id) ?? 'render_webhook',
      provider: 'render',
      environment:
        pickString(
          payload.environment,
          nestedPayload?.environment,
          service?.environment,
        ) ?? 'production',
      commitHash,
      deployedAt:
        pickString(payload.createdAt, payload.timestamp, deploy?.createdAt) ??
        new Date().toISOString(),
      url: pickString(payload.url, service?.url, deploy?.url),
      status,
    },
  ];
}

function normalizeVercelStatus(type: string) {
  switch (type) {
    case 'deployment.created':
      return 'queued';
    case 'deployment.ready':
    case 'deployment.succeeded':
    case 'deployment-ready':
      return 'success';
    case 'deployment.error':
    case 'deployment-error':
      return 'failed';
    case 'deployment.canceled':
    case 'deployment-canceled':
      return 'failed';
    case 'deployment.prepared':
    case 'deployment-prepared':
      return 'in_progress';
    default:
      return null;
  }
}

function normalizeRenderStatus(type?: string, status?: string) {
  const normalizedStatus = normalizeStatus(status);
  if (normalizedStatus) {
    return normalizedStatus;
  }

  switch (type) {
    case 'deploy_started':
      return 'in_progress';
    case 'deploy_ended':
      return 'success';
    default:
      return null;
  }
}

function normalizeStatus(
  status: string | undefined,
  fallback: DeployEvent['status'] | null = null,
): DeployEvent['status'] | null {
  switch (status?.toLowerCase()) {
    case 'succeeded':
    case 'success':
    case 'ready':
      return 'success';
    case 'failed':
    case 'error':
      return 'failed';
    case 'queued':
    case 'created':
      return 'queued';
    case 'started':
    case 'in_progress':
    case 'building':
      return 'in_progress';
    case 'cancelled':
    case 'canceled':
      return 'failed';
    default:
      return fallback;
  }
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
}

function normalizeDeployProviderKind(value: string | undefined) {
  switch (value?.toLowerCase()) {
    case 'vercel':
      return 'vercel';
    case 'render':
      return 'render';
    case 'generic':
      return 'generic';
    case 'none':
      return 'none';
    default:
      return undefined;
  }
}

function asRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

function coalesceRecord(...values: Array<Record<string, unknown> | undefined>) {
  for (const value of values) {
    if (value) {
      return value;
    }
  }

  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function createUnavailableCommitLoader(kind: RepoProviderKind) {
  return async () => {
    throw new Error(
      `Repo provider "${kind}" requires a server runtime commit loader.`,
    );
  };
}

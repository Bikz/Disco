import type {
  DeployProvider,
  DeployProviderKind,
  Publisher,
  RepoProvider,
  RepoProviderKind,
} from './types';

export const repoProviderCatalog: Array<{
  key: RepoProviderKind;
  label: string;
  status: 'ready' | 'planned';
  notes: string;
}> = [
  {
    key: 'github',
    label: 'GitHub App',
    status: 'ready',
    notes:
      'Primary hosted integration for repo sync, PR metadata, and writeback.',
  },
  {
    key: 'gitlab',
    label: 'GitLab',
    status: 'ready',
    notes: 'First-class SCM option with equivalent repo sync expectations.',
  },
  {
    key: 'local',
    label: 'Local Git',
    status: 'ready',
    notes: 'CLI and CI fallback for teams without hosted repo installation.',
  },
];

export const deployProviderCatalog: Array<{
  key: DeployProviderKind;
  label: string;
  status: 'ready' | 'planned';
  notes: string;
}> = [
  {
    key: 'vercel',
    label: 'Vercel',
    status: 'ready',
    notes: 'Production deploy webhooks plus commit SHA correlation.',
  },
  {
    key: 'render',
    label: 'Render',
    status: 'ready',
    notes: 'Production deploy events via webhook or provider API polling.',
  },
  {
    key: 'generic',
    label: 'Generic Webhook',
    status: 'ready',
    notes: 'Bring-your-own deployment event payload with normalized SHAs.',
  },
  {
    key: 'none',
    label: 'Git-only inferred',
    status: 'ready',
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
  listCommits: RepoProvider['listCommits'],
): RepoProvider {
  return {
    key: 'local',
    label: 'Local Git',
    listCommits,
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

export function createNoopPublisher(
  key: Publisher['key'],
  label: string,
): Publisher {
  return {
    key,
    label,
    async publish() {
      return;
    },
  };
}

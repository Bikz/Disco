import { runQueuedJobs } from './cloud-store';
import {
  fetchGitHubBranchHeadSha,
  fetchGitHubComparedCommits,
  fetchGitHubRepoCommits,
} from './server-github';
import {
  bundleCommits,
  getVisibilityRules,
  inferShippingIntensity,
  isCustomerVisible,
} from './shared';
import type { CloudState, DiscoConfig, DiscoFeed } from './types';

export async function runAutomationJobsWithConfig(
  state: CloudState,
  config: DiscoConfig,
  options: {
    githubToken?: string;
    fetchImpl?: typeof fetch;
    now?: Date;
    at?: string;
  } = {},
) {
  const hasQueuedSync = state.jobs.some(
    (job) => job.kind === 'sync-project' && job.status === 'queued',
  );

  if (!hasQueuedSync) {
    return runQueuedJobs(state, options.at);
  }

  const refreshedState = await refreshCloudStateFromGitHub(
    state,
    config,
    options,
  );

  const repository = {
    owner: refreshedState.project.repository.owner,
    name: refreshedState.project.repository.name,
    branch: refreshedState.project.repository.branch,
  };
  void repository;
  return runQueuedJobs(refreshedState, options.at);
}

export async function refreshCloudStateFromGitHub(
  state: CloudState,
  config: DiscoConfig,
  options: {
    githubToken?: string;
    fetchImpl?: typeof fetch;
    now?: Date;
    daysOverride?: number;
    maxCountOverride?: number;
    mode?: 'auto' | 'backfill';
  } = {},
) {
  if (state.project.repository.provider !== 'github' || !options.githubToken) {
    return state;
  }

  const repository = {
    owner: state.project.repository.owner,
    name: state.project.repository.name,
    branch: state.project.repository.branch,
  };
  const pendingSyncDeliveries = state.webhookDeliveries.filter(
    (delivery) =>
      delivery.event === 'push' &&
      delivery.status === 'queued' &&
      delivery.repository?.toLowerCase() ===
        `${repository.owner}/${repository.name}`.toLowerCase() &&
      delivery.jobIds.some((jobId) =>
        state.jobs.some(
          (job) =>
            job.id === jobId &&
            job.kind === 'sync-project' &&
            job.status === 'queued',
        ),
      ),
  );
  const compareRange =
    options.mode === 'backfill'
      ? undefined
      : coalesceCompareRange(pendingSyncDeliveries);
  const recoveredRange =
    compareRange === undefined && options.mode !== 'backfill'
      ? await recoverGitHubCompareRange(repository, state, options)
      : undefined;
  const effectiveRange = compareRange ?? recoveredRange;
  const commits = effectiveRange
    ? await fetchGitHubComparedCommits(repository, {
        baseSha: effectiveRange.baseSha,
        headSha: effectiveRange.headSha,
        token: options.githubToken,
        fetchImpl: options.fetchImpl,
      })
    : await fetchGitHubRepoCommits(repository, {
        days: options.daysOverride ?? config.bundling?.days ?? 120,
        maxCount: options.maxCountOverride ?? getCollectionMaxCount(config),
        token: options.githubToken,
        fetchImpl: options.fetchImpl,
        now: options.now,
      });
  const visibilityRules = getVisibilityRules(config);
  const visibleCommits = commits.filter((commit) =>
    isCustomerVisible(commit, visibilityRules),
  );
  const entries = bundleCommits(visibleCommits, config);
  const generatedAt = (options.now ?? new Date()).toISOString();
  const syncedHeadSha =
    effectiveRange?.headSha ??
    commits[0]?.hash ??
    state.metadata.lastGitHubSyncHeadSha;
  const nextFeed: DiscoFeed = {
    project: {
      ...state.feed.project,
      generatedAt,
    },
    overview: {
      entries: entries.length,
      commitsConsidered: commits.length,
      customerVisibleCommits: visibleCommits.length,
      shippingIntensity: inferShippingIntensity(visibleCommits.length),
      mode: config.bundling?.mode ?? state.feed.overview.mode,
      shippedAccuracy:
        config.deploy?.mode === 'git-only' || config.deploy?.provider === 'none'
          ? 'git-inferred'
          : 'deploy-correlated',
    },
    entries,
  };

  return {
    ...state,
    feed: nextFeed,
    metadata: {
      ...state.metadata,
      lastPublishAt:
        state.metadata.lastPublishAt ?? nextFeed.project.publishedAt,
      lastGitHubSyncAt: generatedAt,
      lastGitHubSyncHeadSha: syncedHeadSha,
    },
  } satisfies CloudState;
}

function getCollectionMaxCount(config: DiscoConfig) {
  const maxEntries = config.bundling?.maxEntries ?? 36;
  const mode = config.bundling?.mode ?? 'deploy';
  return maxEntries * (mode === 'deploy' ? 4 : 14);
}

function coalesceCompareRange(
  deliveries: CloudState['webhookDeliveries'],
): { baseSha: string; headSha: string } | undefined {
  const compareDeliveries = deliveries.filter(
    (delivery) =>
      delivery.compareBaseSha &&
      delivery.compareHeadSha &&
      !/^0+$/u.test(delivery.compareBaseSha) &&
      !/^0+$/u.test(delivery.compareHeadSha),
  );

  if (compareDeliveries.length === 0) {
    return undefined;
  }

  const earliestDelivery = compareDeliveries[compareDeliveries.length - 1];
  const latestDelivery = compareDeliveries[0];
  if (!earliestDelivery?.compareBaseSha || !latestDelivery?.compareHeadSha) {
    return undefined;
  }

  return {
    baseSha: earliestDelivery.compareBaseSha,
    headSha: latestDelivery.compareHeadSha,
  };
}

async function recoverGitHubCompareRange(
  repository: {
    owner: string;
    name: string;
    branch: string;
  },
  state: CloudState,
  options: {
    githubToken?: string;
    fetchImpl?: typeof fetch;
  },
) {
  if (!state.metadata.lastGitHubSyncHeadSha || !options.githubToken) {
    return undefined;
  }

  const latestHeadSha = await fetchGitHubBranchHeadSha(repository, {
    token: options.githubToken,
    fetchImpl: options.fetchImpl,
  });
  if (
    !latestHeadSha ||
    latestHeadSha === state.metadata.lastGitHubSyncHeadSha
  ) {
    return undefined;
  }

  return {
    baseSha: state.metadata.lastGitHubSyncHeadSha,
    headSha: latestHeadSha,
  };
}

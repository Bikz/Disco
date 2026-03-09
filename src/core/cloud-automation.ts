import { runQueuedJobs } from './cloud-store';
import { fetchGitHubRepoCommits } from './server-github';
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

  if (
    !hasQueuedSync ||
    state.project.repository.provider !== 'github' ||
    !options.githubToken
  ) {
    return runQueuedJobs(state, options.at);
  }

  const commits = await fetchGitHubRepoCommits(
    {
      owner: state.project.repository.owner,
      name: state.project.repository.name,
      branch: state.project.repository.branch,
    },
    {
      days: config.bundling?.days ?? 120,
      maxCount: getCollectionMaxCount(config),
      token: options.githubToken,
      fetchImpl: options.fetchImpl,
      now: options.now,
    },
  );
  const visibilityRules = getVisibilityRules(config);
  const visibleCommits = commits.filter((commit) =>
    isCustomerVisible(commit, visibilityRules),
  );
  const entries = bundleCommits(visibleCommits, config);
  const generatedAt = (options.now ?? new Date()).toISOString();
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

  return runQueuedJobs(
    {
      ...state,
      feed: nextFeed,
    },
    options.at,
  );
}

function getCollectionMaxCount(config: DiscoConfig) {
  const maxEntries = config.bundling?.maxEntries ?? 36;
  const mode = config.bundling?.mode ?? 'deploy';
  return maxEntries * (mode === 'deploy' ? 4 : 14);
}

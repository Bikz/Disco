import type { DiscoConfig, DiscoEntry } from '../types';
import { buildDeployEntry, buildWeeklyEntry } from './entries';
import { getWeekKey, stampDayTitles } from './grouping';
import {
  type BundledCommitGroup,
  createGenerationContext,
  type GitCommit,
} from './types';

export function bundleCommits(
  commits: GitCommit[],
  config: DiscoConfig,
): DiscoEntry[] {
  const context = createGenerationContext(config);

  if (context.mode === 'weekly') {
    return bundleWeekly(commits, context);
  }

  const entries = commits
    .slice(0, context.maxEntries)
    .map((commit) => buildDeployEntry(commit, context));
  stampDayTitles(entries);
  return entries;
}

function bundleWeekly(
  commits: GitCommit[],
  context: ReturnType<typeof createGenerationContext>,
) {
  return createWeeklyGroups(commits)
    .slice(0, context.maxEntries)
    .map((group) =>
      buildWeeklyEntry(group.key, group.commits, group.index, context),
    );
}

function createWeeklyGroups(commits: GitCommit[]): BundledCommitGroup[] {
  const groups = new Map<string, GitCommit[]>();

  for (const commit of commits) {
    const groupKey = getWeekKey(commit.committedAt);
    const group = groups.get(groupKey) ?? [];
    group.push(commit);
    groups.set(groupKey, group);
  }

  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([key, groupedCommits], index) => ({
      key,
      commits: groupedCommits,
      index,
    }));
}

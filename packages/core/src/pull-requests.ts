import { detectRepoProviderFromUrl } from './providers';
import type {
  DiscoConfig,
  DiscoEntry,
  RepoProviderKind,
  RepoPullRequestRecord,
} from './types';

export function attachPullRequestLinks(
  entries: DiscoEntry[],
  pullRequests: RepoPullRequestRecord[],
  config: DiscoConfig,
) {
  if (pullRequests.length === 0) {
    return entries;
  }

  const repositoryUrl = config.repo?.repositoryUrl?.replace(/\.git$/, '');
  const provider =
    config.repo?.provider ??
    detectRepoProviderFromUrl(config.repo?.repositoryUrl);
  const pullRequestsByCommit = indexPullRequestsByCommit(pullRequests);

  return entries.map((entry) => {
    const matchedPullRequest = findPullRequestForEntry(
      entry,
      pullRequestsByCommit,
    );
    if (!matchedPullRequest) {
      return entry;
    }

    const pullRequestUrl =
      matchedPullRequest.url ??
      buildPullRequestUrl(provider, repositoryUrl, matchedPullRequest.id);
    if (!pullRequestUrl) {
      return entry;
    }

    return {
      ...entry,
      links: {
        ...entry.links,
        pullRequestUrl,
      },
    };
  });
}

export function buildPullRequestUrl(
  provider: RepoProviderKind,
  repositoryUrl: string | undefined,
  pullRequestId: string,
) {
  if (!repositoryUrl) {
    return undefined;
  }

  switch (provider) {
    case 'github':
      return `${repositoryUrl}/pull/${pullRequestId}`;
    case 'gitlab':
      return `${repositoryUrl}/-/merge_requests/${pullRequestId}`;
    case 'bitbucket':
      return `${repositoryUrl}/pull-requests/${pullRequestId}`;
    default:
      return undefined;
  }
}

function indexPullRequestsByCommit(pullRequests: RepoPullRequestRecord[]) {
  const byCommitHash = new Map<string, RepoPullRequestRecord>();
  const ordered = [...pullRequests].sort(comparePullRequests);

  for (const pullRequest of ordered) {
    for (const commitHash of pullRequest.commitHashes ?? []) {
      if (!byCommitHash.has(commitHash)) {
        byCommitHash.set(commitHash, pullRequest);
      }
    }
  }

  return byCommitHash;
}

function findPullRequestForEntry(
  entry: DiscoEntry,
  pullRequestsByCommit: Map<string, RepoPullRequestRecord>,
) {
  const candidateHashes = new Set<string>();

  candidateHashes.add(entry.id);
  if (entry.deploy?.commitHash) {
    candidateHashes.add(entry.deploy.commitHash);
  }
  for (const source of entry.sources) {
    candidateHashes.add(source.hash);
  }

  for (const hash of candidateHashes) {
    const pullRequest = pullRequestsByCommit.get(hash);
    if (pullRequest) {
      return pullRequest;
    }
  }

  return undefined;
}

function comparePullRequests(
  left: RepoPullRequestRecord,
  right: RepoPullRequestRecord,
) {
  if (left.mergedAt && right.mergedAt) {
    return left.mergedAt < right.mergedAt ? 1 : -1;
  }

  if (left.mergedAt) {
    return -1;
  }

  if (right.mergedAt) {
    return 1;
  }

  return 0;
}

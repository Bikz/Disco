import { collectCommitsInWindow } from './ingestion';
import {
  createGithubRepoProvider,
  createGitlabRepoProvider,
  createLocalRepoProvider,
} from './providers';
import type { RepoProvider, RepoProviderKind } from './types';

export function resolveServerRepoProvider(
  kind: RepoProviderKind,
): RepoProvider {
  switch (kind) {
    case 'github':
      return createGithubRepoProvider(listCommitsFromGit);
    case 'gitlab':
      return createGitlabRepoProvider(listCommitsFromGit);
    default:
      return createLocalRepoProvider(listCommitsFromGit);
  }
}

async function listCommitsFromGit(
  repoPath: string,
  days: number,
  maxCount: number,
) {
  return collectCommitsInWindow(repoPath, days, maxCount);
}

import { parseSubject } from './ingestion';
import type { RepoCommitRecord } from './types';

export interface GitHubRepositoryLocator {
  owner: string;
  name: string;
  branch: string;
}

interface GitHubCommitListItem {
  sha: string;
}

interface GitHubCompareResponse {
  commits?: Array<GitHubCommitListItem>;
}

interface GitHubCommitDetail {
  sha: string;
  commit?: {
    author?: {
      name?: string;
      date?: string;
    };
    message?: string;
  };
  author?: {
    login?: string;
  } | null;
  files?: Array<{
    filename?: string;
  }>;
}

export async function fetchGitHubRepoCommits(
  repository: GitHubRepositoryLocator,
  options: {
    days: number;
    maxCount: number;
    token: string;
    fetchImpl?: typeof fetch;
    now?: Date;
  },
): Promise<RepoCommitRecord[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const perPage = Math.min(options.maxCount, 100);
  const since = new Date(
    (options.now ?? new Date()).getTime() - options.days * 24 * 60 * 60 * 1000,
  ).toISOString();
  const commitList: GitHubCommitListItem[] = [];
  let page = 1;

  while (commitList.length < options.maxCount) {
    const pageItems = await requestGitHub<Array<GitHubCommitListItem>>(
      buildGitHubUrl(
        repository,
        `/commits?sha=${encodeURIComponent(repository.branch)}&since=${encodeURIComponent(since)}&per_page=${perPage}&page=${page}`,
      ),
      options.token,
      fetchImpl,
    );
    commitList.push(...pageItems);

    if (pageItems.length < perPage) {
      break;
    }

    page += 1;
  }

  return Promise.all(
    commitList.slice(0, options.maxCount).map(async (commit) => {
      const detail = await requestGitHub<GitHubCommitDetail>(
        buildGitHubUrl(repository, `/commits/${commit.sha}`),
        options.token,
        fetchImpl,
      );

      return toRepoCommitRecord(detail);
    }),
  );
}

export async function fetchGitHubComparedCommits(
  repository: GitHubRepositoryLocator,
  options: {
    baseSha: string;
    headSha: string;
    token: string;
    fetchImpl?: typeof fetch;
  },
): Promise<RepoCommitRecord[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const comparison = await requestGitHub<GitHubCompareResponse>(
    buildGitHubUrl(
      repository,
      `/compare/${encodeURIComponent(options.baseSha)}...${encodeURIComponent(options.headSha)}`,
    ),
    options.token,
    fetchImpl,
  );
  const compareCommits = comparison.commits ?? [];

  return Promise.all(
    compareCommits.map(async (commit) => {
      const detail = await requestGitHub<GitHubCommitDetail>(
        buildGitHubUrl(repository, `/commits/${commit.sha}`),
        options.token,
        fetchImpl,
      );

      return toRepoCommitRecord(detail);
    }),
  );
}

export async function fetchGitHubBranchHeadSha(
  repository: GitHubRepositoryLocator,
  options: {
    token: string;
    fetchImpl?: typeof fetch;
  },
) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const commitList = await requestGitHub<Array<GitHubCommitListItem>>(
    buildGitHubUrl(
      repository,
      `/commits?sha=${encodeURIComponent(repository.branch)}&per_page=1`,
    ),
    options.token,
    fetchImpl,
  );

  return commitList[0]?.sha;
}

function buildGitHubUrl(repository: GitHubRepositoryLocator, pathname: string) {
  return `https://api.github.com/repos/${repository.owner}/${repository.name}${pathname}`;
}

async function requestGitHub<T>(
  url: string,
  token: string,
  fetchImpl: typeof fetch,
) {
  const response = await fetchImpl(url, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'Disco Cloud',
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed with ${response.status}.`);
  }

  return (await response.json()) as T;
}

function toRepoCommitRecord(commit: GitHubCommitDetail): RepoCommitRecord {
  const message = commit.commit?.message ?? '';
  const [subject = 'update', ...bodyLines] = message.split('\n');
  const { type, scope } = parseSubject(subject);

  return {
    hash: commit.sha,
    subject,
    body: bodyLines.join('\n').trim(),
    author: commit.author?.login ?? commit.commit?.author?.name ?? 'GitHub',
    committedAt: commit.commit?.author?.date ?? new Date().toISOString(),
    files: (commit.files ?? [])
      .map((file) => file.filename?.trim())
      .filter((value): value is string => Boolean(value)),
    type,
    scope,
  };
}

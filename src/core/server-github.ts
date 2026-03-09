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

const DEFAULT_GITHUB_CONCURRENCY = 5;
const DEFAULT_GITHUB_RETRY_COUNT = 3;

export async function fetchGitHubRepoCommits(
  repository: GitHubRepositoryLocator,
  options: {
    days: number;
    maxCount: number;
    token: string;
    fetchImpl?: typeof fetch;
    now?: Date;
    concurrency?: number;
    retries?: number;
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

  return fetchCommitDetails(
    repository,
    commitList.slice(0, options.maxCount).map((commit) => commit.sha),
    {
      token: options.token,
      fetchImpl,
      concurrency: options.concurrency,
      retries: options.retries,
    },
  );
}

export async function fetchGitHubComparedCommits(
  repository: GitHubRepositoryLocator,
  options: {
    baseSha: string;
    headSha: string;
    token: string;
    fetchImpl?: typeof fetch;
    concurrency?: number;
    retries?: number;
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

  return fetchCommitDetails(
    repository,
    compareCommits.map((commit) => commit.sha),
    {
      token: options.token,
      fetchImpl,
      concurrency: options.concurrency,
      retries: options.retries,
    },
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
  retries = DEFAULT_GITHUB_RETRY_COUNT,
) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const response = await fetchImpl(url, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'user-agent': 'Disco Cloud',
      },
    });

    if (response.ok) {
      return (await response.json()) as T;
    }

    const retryDelayMs = resolveRetryDelayMs(response);
    const shouldRetry =
      attempt < retries &&
      (response.status === 429 ||
        response.status >= 500 ||
        (response.status === 403 && retryDelayMs !== undefined));
    if (shouldRetry) {
      await delay(retryDelayMs ?? 250 * (attempt + 1));
      continue;
    }

    throw new Error(`GitHub API request failed with ${response.status}.`);
  }
  throw new Error('GitHub API request failed unexpectedly.');
}

async function fetchCommitDetails(
  repository: GitHubRepositoryLocator,
  shas: string[],
  options: {
    token: string;
    fetchImpl: typeof fetch;
    concurrency?: number;
    retries?: number;
  },
) {
  const uniqueShas = [...new Set(shas)];
  const cache = new Map<string, GitHubCommitDetail>();
  const concurrency = Math.max(
    1,
    options.concurrency ?? DEFAULT_GITHUB_CONCURRENCY,
  );
  await mapWithConcurrency(uniqueShas, concurrency, async (sha) => {
    const detail = await requestGitHub<GitHubCommitDetail>(
      buildGitHubUrl(repository, `/commits/${sha}`),
      options.token,
      options.fetchImpl,
      options.retries,
    );
    cache.set(sha, detail);
  });

  return shas.map((sha) => {
    const detail = cache.get(sha);
    if (!detail) {
      throw new Error(`GitHub commit detail is missing for ${sha}.`);
    }

    return toRepoCommitRecord(detail);
  });
}

async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
) {
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (nextIndex < items.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        await worker(items[currentIndex] as T, currentIndex);
      }
    }),
  );
}

function resolveRetryDelayMs(response: Response) {
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number.parseInt(retryAfter, 10);
    if (!Number.isNaN(seconds)) {
      return seconds * 1000;
    }
  }

  const reset = response.headers.get('x-ratelimit-reset');
  if (reset) {
    const epochSeconds = Number.parseInt(reset, 10);
    if (!Number.isNaN(epochSeconds)) {
      return Math.max(0, epochSeconds * 1000 - Date.now());
    }
  }

  return undefined;
}

function delay(ms: number) {
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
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

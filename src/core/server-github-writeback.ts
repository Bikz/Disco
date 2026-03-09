import { createOrReuseGitHubPullRequest } from './server-github-writeback-pr';
import type { WritebackResult, WritebackStrategy } from './types';

class GitHubRequestError extends Error {
  status: number;
  responseBody: string;

  constructor(status: number, responseBody: string) {
    super(`GitHub API request failed with ${status}.`);
    this.name = 'GitHubRequestError';
    this.status = status;
    this.responseBody = responseBody;
  }
}

export async function commitGitHubWriteback(input: {
  repository: {
    owner: string;
    name: string;
    baseBranch: string;
    branch: string;
    repositoryUrl?: string;
  };
  files: Array<{
    path: string;
    content: string;
  }>;
  publishedAt: string;
  token: string;
  strategy?: WritebackStrategy;
  fetchImpl?: typeof fetch;
  commitMessage?: string;
}) {
  const fetchImpl = input.fetchImpl ?? fetch;
  const commitMessage =
    input.commitMessage ?? 'Publish Disco changelog updates';
  const strategy = input.strategy ?? 'commit';
  const branchState = await ensureBranch(
    input.repository,
    input.token,
    fetchImpl,
  );
  const baseTreeSha = await getCommitTreeSha(
    input.repository,
    branchState.headSha,
    input.token,
    fetchImpl,
  );
  const treeSha = await createTree(
    input.repository,
    branchState.headSha,
    baseTreeSha,
    input.files,
    input.token,
    fetchImpl,
  );
  const commitSha = await createCommit(
    input.repository,
    commitMessage,
    treeSha,
    branchState.headSha,
    input.token,
    fetchImpl,
  );
  await updateBranchRef(
    input.repository,
    input.repository.branch,
    branchState.headSha,
    commitSha,
    input.token,
    fetchImpl,
    branchState.created,
  );
  const pullRequest =
    strategy === 'pull-request'
      ? await createOrReuseGitHubPullRequest(
          input.repository,
          commitMessage,
          input.token,
          fetchImpl,
        )
      : undefined;

  return {
    strategy,
    branch: input.repository.branch,
    branchUrl: buildBranchUrl(
      input.repository.repositoryUrl,
      input.repository.branch,
    ),
    commitSha,
    commitUrl: buildCommitUrl(input.repository.repositoryUrl, commitSha),
    pullRequestNumber: pullRequest?.number,
    pullRequestUrl: pullRequest?.html_url,
    writtenPaths: input.files.map((file) => file.path),
    publishedAt: input.publishedAt,
  } satisfies WritebackResult;
}

async function ensureBranch(
  repository: {
    owner: string;
    name: string;
    baseBranch: string;
    branch: string;
  },
  token: string,
  fetchImpl: typeof fetch,
) {
  try {
    const current = await requestGitHubWriteback<{ object?: { sha?: string } }>(
      repository,
      `/git/ref/heads/${encodeURIComponent(repository.branch)}`,
      token,
      fetchImpl,
    );
    if (current.object?.sha) {
      return {
        headSha: current.object.sha,
        created: false,
      };
    }
  } catch (error) {
    if (!isNotFoundError(error)) {
      throw error;
    }
  }

  const base = await requestGitHubWriteback<{ object?: { sha?: string } }>(
    repository,
    `/git/ref/heads/${encodeURIComponent(repository.baseBranch)}`,
    token,
    fetchImpl,
  );
  const sha = base.object?.sha;
  if (!sha) {
    throw new Error('GitHub base branch head SHA is missing.');
  }

  await requestGitHubWriteback(
    repository,
    '/git/refs',
    token,
    fetchImpl,
    'POST',
    {
      ref: `refs/heads/${repository.branch}`,
      sha,
    },
  );

  return {
    headSha: sha,
    created: true,
  };
}

async function getCommitTreeSha(
  repository: {
    owner: string;
    name: string;
  },
  commitSha: string,
  token: string,
  fetchImpl: typeof fetch,
) {
  const commit = await requestGitHubWriteback<{ tree?: { sha?: string } }>(
    repository,
    `/git/commits/${commitSha}`,
    token,
    fetchImpl,
  );
  if (!commit.tree?.sha) {
    throw new Error('GitHub commit tree SHA is missing.');
  }

  return commit.tree.sha;
}

async function createTree(
  repository: {
    owner: string;
    name: string;
  },
  parentCommitSha: string,
  baseTreeSha: string,
  files: Array<{ path: string; content: string }>,
  token: string,
  fetchImpl: typeof fetch,
) {
  const tree = await requestGitHubWriteback<{ sha?: string }>(
    repository,
    '/git/trees',
    token,
    fetchImpl,
    'POST',
    {
      base_tree: baseTreeSha,
      tree: files.map((file) => ({
        path: file.path,
        mode: '100644',
        type: 'blob',
        content: file.content,
      })),
    },
  );
  if (!tree.sha) {
    throw new Error(
      `GitHub tree creation failed for parent ${parentCommitSha}.`,
    );
  }

  return tree.sha;
}

async function createCommit(
  repository: {
    owner: string;
    name: string;
  },
  message: string,
  treeSha: string,
  parentSha: string,
  token: string,
  fetchImpl: typeof fetch,
) {
  const commit = await requestGitHubWriteback<{ sha?: string }>(
    repository,
    '/git/commits',
    token,
    fetchImpl,
    'POST',
    {
      message,
      tree: treeSha,
      parents: [parentSha],
    },
  );
  if (!commit.sha) {
    throw new Error('GitHub commit creation failed.');
  }

  return commit.sha;
}

async function updateBranchRef(
  repository: {
    owner: string;
    name: string;
  },
  branch: string,
  expectedCurrentSha: string,
  commitSha: string,
  token: string,
  fetchImpl: typeof fetch,
  skipHeadVerification = false,
) {
  if (!skipHeadVerification) {
    const latestRef = await requestGitHubWriteback<{
      object?: { sha?: string };
    }>(
      repository,
      `/git/ref/heads/${encodeURIComponent(branch)}`,
      token,
      fetchImpl,
    );
    if (latestRef.object?.sha && latestRef.object.sha !== expectedCurrentSha) {
      throw new Error(
        'GitHub writeback branch changed remotely before Disco could publish. Re-run publish or choose a fresh writeback branch.',
      );
    }
  }

  try {
    await requestGitHubWriteback(
      repository,
      `/git/refs/heads/${encodeURIComponent(branch)}`,
      token,
      fetchImpl,
      'PATCH',
      {
        sha: commitSha,
        force: false,
      },
    );
  } catch (error) {
    if (error instanceof GitHubRequestError && error.status === 422) {
      throw new Error(
        'GitHub writeback branch changed remotely before Disco could publish. Re-run publish or choose a fresh writeback branch.',
      );
    }

    throw error;
  }
}

export async function requestGitHubWriteback<T>(
  repository: {
    owner: string;
    name: string;
  },
  pathname: string,
  token: string,
  fetchImpl: typeof fetch,
  method = 'GET',
  body?: unknown,
) {
  const response = await fetchImpl(
    `https://api.github.com/repos/${repository.owner}/${repository.name}${pathname}`,
    {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'Disco Cloud',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );

  if (!response.ok) {
    throw new GitHubRequestError(response.status, await response.text());
  }

  if (response.status === 204) {
    return {} as T;
  }

  return (await response.json()) as T;
}

function buildBranchUrl(repositoryUrl: string | undefined, branch: string) {
  if (!repositoryUrl) {
    return undefined;
  }

  return `${repositoryUrl.replace(/\\.git$/, '')}/tree/${encodeURIComponent(branch)}`;
}

function buildCommitUrl(repositoryUrl: string | undefined, sha: string) {
  if (!repositoryUrl) {
    return undefined;
  }

  return `${repositoryUrl.replace(/\\.git$/, '')}/commit/${sha}`;
}

function isNotFoundError(error: unknown) {
  return error instanceof GitHubRequestError && error.status === 404;
}

export { GitHubRequestError };

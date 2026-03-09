import type { WritebackResult, WritebackStrategy } from './types';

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
  const branchHeadSha = await ensureBranch(
    input.repository,
    input.token,
    fetchImpl,
  );
  const baseTreeSha = await getCommitTreeSha(
    input.repository,
    branchHeadSha,
    input.token,
    fetchImpl,
  );
  const treeSha = await createTree(
    input.repository,
    branchHeadSha,
    baseTreeSha,
    input.files,
    input.token,
    fetchImpl,
  );
  const commitSha = await createCommit(
    input.repository,
    commitMessage,
    treeSha,
    branchHeadSha,
    input.token,
    fetchImpl,
  );
  await updateBranchRef(
    input.repository,
    input.repository.branch,
    commitSha,
    input.token,
    fetchImpl,
  );

  return {
    strategy: input.strategy ?? 'commit',
    branch: input.repository.branch,
    branchUrl: buildBranchUrl(
      input.repository.repositoryUrl,
      input.repository.branch,
    ),
    commitSha,
    commitUrl: buildCommitUrl(input.repository.repositoryUrl, commitSha),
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
    const current = await requestGitHub<{ object?: { sha?: string } }>(
      repository,
      `/git/ref/heads/${encodeURIComponent(repository.branch)}`,
      token,
      fetchImpl,
    );
    if (current.object?.sha) {
      return current.object.sha;
    }
  } catch (error) {
    if (!isNotFoundError(error)) {
      throw error;
    }
  }

  const base = await requestGitHub<{ object?: { sha?: string } }>(
    repository,
    `/git/ref/heads/${encodeURIComponent(repository.baseBranch)}`,
    token,
    fetchImpl,
  );
  const sha = base.object?.sha;
  if (!sha) {
    throw new Error('GitHub base branch head SHA is missing.');
  }

  await requestGitHub(repository, '/git/refs', token, fetchImpl, 'POST', {
    ref: `refs/heads/${repository.branch}`,
    sha,
  });

  return sha;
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
  const commit = await requestGitHub<{ tree?: { sha?: string } }>(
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
  const tree = await requestGitHub<{ sha?: string }>(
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
  const commit = await requestGitHub<{ sha?: string }>(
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
  commitSha: string,
  token: string,
  fetchImpl: typeof fetch,
) {
  await requestGitHub(
    repository,
    `/git/refs/heads/${encodeURIComponent(branch)}`,
    token,
    fetchImpl,
    'PATCH',
    {
      sha: commitSha,
      force: true,
    },
  );
}

async function requestGitHub<T>(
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
    throw new Error(`GitHub API request failed with ${response.status}.`);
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
  return (
    error instanceof Error &&
    error.message.includes('GitHub API request failed with 404.')
  );
}

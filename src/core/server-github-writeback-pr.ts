import {
  GitHubRequestError,
  requestGitHubWriteback,
} from './server-github-writeback';

interface GitHubPullRequest {
  number?: number;
  html_url?: string;
}

export async function createOrReuseGitHubPullRequest(
  repository: {
    owner: string;
    name: string;
    baseBranch: string;
    branch: string;
  },
  commitMessage: string,
  token: string,
  fetchImpl: typeof fetch,
) {
  try {
    return await requestGitHubWriteback<GitHubPullRequest>(
      repository,
      '/pulls',
      token,
      fetchImpl,
      'POST',
      {
        title: commitMessage,
        head: repository.branch,
        base: repository.baseBranch,
        body: 'Disco generated these changelog artifacts from reviewed updates.',
      },
    );
  } catch (error) {
    if (!(error instanceof GitHubRequestError) || error.status !== 422) {
      throw error;
    }

    const existing = await requestGitHubWriteback<GitHubPullRequest[]>(
      repository,
      `/pulls?state=open&head=${encodeURIComponent(`${repository.owner}:${repository.branch}`)}&base=${encodeURIComponent(repository.baseBranch)}`,
      token,
      fetchImpl,
    );
    const pullRequest = existing[0];
    if (pullRequest) {
      return pullRequest;
    }

    throw new Error(
      'GitHub pull request writeback could not be created. Confirm the writeback branch still differs from the base branch and try again.',
    );
  }
}

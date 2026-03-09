export async function fetchGitHubRepositories(input: {
  accountLogin: string;
  accountType: 'organization' | 'user';
  token: string;
  installationId?: string;
  fetchImpl?: typeof fetch;
}) {
  const fetchImpl = input.fetchImpl ?? fetch;
  const repositories = input.installationId
    ? await fetchInstallationRepositories(
        input.installationId,
        input.token,
        fetchImpl,
      )
    : await fetchAccountRepositories(
        input.accountLogin,
        input.accountType,
        input.token,
        fetchImpl,
      );

  return repositories
    .map((repository) => ({
      fullName: repository.full_name?.trim(),
      defaultBranch: repository.default_branch?.trim() ?? 'main',
    }))
    .filter(
      (repository): repository is { fullName: string; defaultBranch: string } =>
        Boolean(repository.fullName),
    );
}

async function fetchInstallationRepositories(
  installationId: string,
  token: string,
  fetchImpl: typeof fetch,
) {
  const repositories: Array<{ full_name?: string; default_branch?: string }> =
    [];
  let page = 1;

  while (true) {
    const response = await fetchImpl(
      `https://api.github.com/installation/repositories?per_page=100&page=${page}`,
      {
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token}`,
          'user-agent': 'Disco Cloud',
          'x-github-api-version': '2022-11-28',
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        `GitHub installation repository discovery failed with ${response.status} for installation ${installationId}.`,
      );
    }

    const payload = (await response.json()) as {
      repositories?: Array<{ full_name?: string; default_branch?: string }>;
    };
    const pageRepositories = payload.repositories ?? [];
    repositories.push(...pageRepositories);

    if (pageRepositories.length < 100) {
      break;
    }

    page += 1;
  }

  return repositories;
}

async function fetchAccountRepositories(
  accountLogin: string,
  accountType: 'organization' | 'user',
  token: string,
  fetchImpl: typeof fetch,
) {
  const endpoint =
    accountType === 'organization'
      ? `https://api.github.com/orgs/${encodeURIComponent(accountLogin)}/repos?per_page=100&sort=updated`
      : `https://api.github.com/users/${encodeURIComponent(accountLogin)}/repos?per_page=100&sort=updated`;

  const response = await fetchImpl(endpoint, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'Disco Cloud',
    },
  });

  if (!response.ok) {
    throw new Error(
      `GitHub repository discovery failed with ${response.status}.`,
    );
  }

  return (await response.json()) as Array<{
    full_name?: string;
    default_branch?: string;
  }>;
}

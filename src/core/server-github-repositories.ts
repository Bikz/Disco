export async function fetchGitHubRepositories(input: {
  accountLogin: string;
  accountType: 'organization' | 'user';
  token: string;
  fetchImpl?: typeof fetch;
}) {
  const fetchImpl = input.fetchImpl ?? fetch;
  const endpoint =
    input.accountType === 'organization'
      ? `https://api.github.com/orgs/${encodeURIComponent(input.accountLogin)}/repos?per_page=100&sort=updated`
      : `https://api.github.com/users/${encodeURIComponent(input.accountLogin)}/repos?per_page=100&sort=updated`;

  const response = await fetchImpl(endpoint, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${input.token}`,
      'user-agent': 'Disco Cloud',
    },
  });

  if (!response.ok) {
    throw new Error(
      `GitHub repository discovery failed with ${response.status}.`,
    );
  }

  const repositories = (await response.json()) as Array<{
    full_name?: string;
    default_branch?: string;
  }>;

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

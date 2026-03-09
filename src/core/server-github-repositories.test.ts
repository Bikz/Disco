import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { fetchGitHubRepositories } from './server-github-repositories';

describe('server-github-repositories', () => {
  test('loads repositories through the installation-scoped endpoint', async () => {
    const result = await fetchGitHubRepositories({
      accountLogin: 'acme',
      accountType: 'organization',
      installationId: '12345',
      token: 'github-token',
      fetchImpl: (async (input) => {
        const url = String(input);
        assert.equal(
          url,
          'https://api.github.com/installation/repositories?per_page=100&page=1',
        );
        return new Response(
          JSON.stringify({
            repositories: [
              {
                full_name: 'acme/platform',
                default_branch: 'main',
              },
              {
                full_name: 'acme/marketing',
                default_branch: 'master',
              },
            ],
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.deepEqual(result, [
      {
        fullName: 'acme/platform',
        defaultBranch: 'main',
      },
      {
        fullName: 'acme/marketing',
        defaultBranch: 'master',
      },
    ]);
  });

  test('loads repositories for an installed organization account', async () => {
    const result = await fetchGitHubRepositories({
      accountLogin: 'acme',
      accountType: 'organization',
      token: 'github-token',
      fetchImpl: (async (input) => {
        const url = String(input);
        assert.equal(
          url,
          'https://api.github.com/orgs/acme/repos?per_page=100&sort=updated',
        );
        return new Response(
          JSON.stringify([
            {
              full_name: 'acme/platform',
              default_branch: 'main',
            },
            {
              full_name: 'acme/marketing',
              default_branch: 'master',
            },
          ]),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.deepEqual(result, [
      {
        fullName: 'acme/platform',
        defaultBranch: 'main',
      },
      {
        fullName: 'acme/marketing',
        defaultBranch: 'master',
      },
    ]);
  });
});

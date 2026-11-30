import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  createGenericDeployProvider,
  createGithubRepoProvider,
  createGitlabRepoProvider,
  createLocalRepoProvider,
  createRenderDeployProvider,
  createVercelDeployProvider,
  deployProviderCatalog,
  detectDeployProviderFromUrl,
  detectRepoProviderFromUrl,
  repoProviderCatalog,
  resolveDeployProvider,
  resolveRepoProvider,
} from './providers';
import type { RepoCommitRecord } from './types';

const baseCommit: RepoCommitRecord = {
  hash: 'provider123',
  subject: 'feat: launch public changelog page',
  body: '',
  author: 'Disco',
  committedAt: '2026-03-08T12:00:00.000Z',
  files: ['src/app/changelog/page.tsx'],
  type: 'feat',
  scope: null,
};

describe('providers', () => {
  test('keeps public provider promises aligned with GitHub-first GA', () => {
    assert.deepEqual(
      repoProviderCatalog.map((provider) => [provider.key, provider.status]),
      [
        ['github', 'stable'],
        ['gitlab', 'beta'],
        ['bitbucket', 'beta'],
        ['local', 'stable'],
      ],
    );
    assert.deepEqual(
      deployProviderCatalog.map((provider) => [provider.key, provider.status]),
      [
        ['vercel', 'beta'],
        ['render', 'beta'],
        ['generic', 'stable'],
        ['none', 'stable'],
      ],
    );
  });

  test('detects repo and deploy providers from URLs', () => {
    assert.equal(
      detectRepoProviderFromUrl('https://github.com/acme/app.git'),
      'github',
    );
    assert.equal(
      detectRepoProviderFromUrl('https://gitlab.com/acme/app.git'),
      'gitlab',
    );
    assert.equal(detectRepoProviderFromUrl('/tmp/acme'), 'local');

    assert.equal(
      detectDeployProviderFromUrl('https://acme.vercel.app'),
      'vercel',
    );
    assert.equal(
      detectDeployProviderFromUrl('https://acme.onrender.com'),
      'render',
    );
    assert.equal(
      detectDeployProviderFromUrl('https://deploy.acme.test'),
      'generic',
    );
    assert.equal(detectDeployProviderFromUrl(undefined), 'none');
  });

  test('repo providers delegate commit loading and expose expected keys', async () => {
    const listCommits = async () => [baseCommit];
    const listPullRequests = async () => [
      {
        id: '42',
        title: 'Launch public changelog',
        commitHashes: [baseCommit.hash],
      },
    ];

    const local = createLocalRepoProvider(listCommits);
    const github = createGithubRepoProvider(listCommits, listPullRequests);
    const gitlab = createGitlabRepoProvider(listCommits, listPullRequests);

    assert.equal(local.key, 'local');
    assert.equal(github.key, 'github');
    assert.equal(gitlab.key, 'gitlab');
    assert.deepEqual(await github.listCommits('/tmp/repo', 30, 10), [
      baseCommit,
    ]);
    assert.deepEqual(await gitlab.listPullRequests?.('/tmp/repo', ['abc']), [
      {
        id: '42',
        title: 'Launch public changelog',
        commitHashes: [baseCommit.hash],
      },
    ]);
    assert.equal(resolveRepoProvider('github').key, 'github');
    assert.equal(resolveRepoProvider('gitlab').key, 'gitlab');
    assert.equal(resolveRepoProvider('local').key, 'local');
  });

  test('generic provider normalizes manual deploy payloads', async () => {
    const provider = createGenericDeployProvider();
    const events =
      (await provider.normalizeWebhookPayload?.({
        id: 'evt_generic_1',
        provider: 'generic',
        environment: 'production',
        commitHash: baseCommit.hash,
        deployedAt: '2026-03-08T13:00:00.000Z',
        status: 'success',
        url: 'https://deploy.acme.test/builds/1',
      })) ?? [];

    assert.deepEqual(events, [
      {
        id: 'evt_generic_1',
        provider: 'generic',
        environment: 'production',
        commitHash: baseCommit.hash,
        deployedAt: '2026-03-08T13:00:00.000Z',
        status: 'success',
        url: 'https://deploy.acme.test/builds/1',
      },
    ]);
  });

  test('vercel provider normalizes deployment webhook payloads', async () => {
    const provider = createVercelDeployProvider();
    const events =
      (await provider.normalizeWebhookPayload?.({
        id: 'evt_vercel_1',
        type: 'deployment.succeeded',
        createdAt: '2026-03-08T14:00:00.000Z',
        payload: {
          target: 'production',
          deployment: {
            id: 'dpl_123',
            url: 'https://acme.vercel.app',
            meta: {
              githubCommitSha: baseCommit.hash,
            },
          },
        },
      })) ?? [];

    assert.deepEqual(events, [
      {
        id: 'evt_vercel_1',
        provider: 'vercel',
        environment: 'production',
        commitHash: baseCommit.hash,
        deployedAt: '2026-03-08T14:00:00.000Z',
        status: 'success',
        url: 'https://acme.vercel.app',
      },
    ]);
    assert.equal(resolveDeployProvider('vercel').key, 'vercel');
  });

  test('render provider normalizes enriched deploy payloads', async () => {
    const provider = createRenderDeployProvider();
    const events =
      (await provider.normalizeWebhookPayload?.({
        id: 'evt_render_1',
        type: 'deploy_ended',
        createdAt: '2026-03-08T15:00:00.000Z',
        payload: {
          status: 'succeeded',
          environment: 'production',
          service: {
            id: 'srv_123',
            url: 'https://acme.onrender.com',
          },
          commit: {
            sha: baseCommit.hash,
          },
        },
      })) ?? [];

    assert.deepEqual(events, [
      {
        id: 'evt_render_1',
        provider: 'render',
        environment: 'production',
        commitHash: baseCommit.hash,
        deployedAt: '2026-03-08T15:00:00.000Z',
        status: 'success',
        url: 'https://acme.onrender.com',
      },
    ]);
    assert.equal(resolveDeployProvider('render').key, 'render');
    assert.equal(resolveDeployProvider('generic').key, 'generic');
    assert.equal(resolveDeployProvider('none').key, 'none');
  });
});

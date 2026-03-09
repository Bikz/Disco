import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import { generateUpdates } from '../../scripts/generate-updates';
import {
  createGeneratedDraft,
  loadCloudState,
  loadDiscoConfig,
  persistCloudState,
  publishApprovedDraft,
  resolveCloudStatePath,
  resolveConfiguredOutputPath,
} from './server';
import type { DiscoFeed } from './types';

describe('cloud publish flow', () => {
  test('runs the local generate to approve writeback flow in a temp workspace', {
    timeout: 15000,
  }, async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'disco-e2e-'));
    const workspace = path.join(root, 'workspace');
    const targetRepo = path.join(root, 'target-repo');
    const publishedAt = '2026-03-08T20:00:00.000Z';

    await initRepo(workspace, {
      '.gitignore': '.disco\n',
      'README.md': '# Disco workspace\n',
      'disco.config.json': JSON.stringify(
        {
          productName: 'Acme',
          repoPath: targetRepo,
          bundling: {
            mode: 'deploy',
            days: 30,
            maxEntries: 12,
          },
          deploy: {
            provider: 'none',
            mode: 'git-only',
          },
          outputs: {
            feedPath: 'output/changelog-feed.json',
            entriesPath: 'output/disco.entries.json',
            entriesYamlPath: 'output/disco.entries.yaml',
          },
          review: {
            writebackBranch: 'disco/published-changelog',
            writebackStrategy: 'commit',
          },
        },
        null,
        2,
      ),
    });

    await initRepo(targetRepo, {
      'README.md': '# Target repo\n',
    });
    await commitFile(
      targetRepo,
      'src/app/changelog/page.tsx',
      'export const changelogPage = true;\n',
      'feat: launch hosted changelog page',
    );
    await commitFile(
      targetRepo,
      'src/components/widget.tsx',
      'export const widget = "ready";\n',
      'fix: polish embedded widget state',
    );

    const config = await loadDiscoConfig(workspace);
    const outputPath = resolveConfiguredOutputPath(config, workspace);
    const feed = await generateUpdates({
      config,
      outputPath,
      skipWebhook: true,
      skipEnrichment: true,
    });

    assert.ok(feed.entries.length > 0);
    assert.equal(feed.project.name, 'Acme');

    let state = await loadCloudState(feed, workspace, config);
    state = createGeneratedDraft(state);
    assert.ok(state.project.drafts[0]);
    await persistCloudState(state, workspace);

    const persistedDraftState = await loadCloudState(feed, workspace, config);
    const draft = persistedDraftState.project.drafts[0];
    assert.ok(draft);

    const result = await publishApprovedDraft(
      persistedDraftState,
      config,
      draft.id,
      workspace,
      publishedAt,
    );
    await persistCloudState(result.state, workspace);

    const publishedFeed = JSON.parse(
      await readFile(outputPath, 'utf8'),
    ) as DiscoFeed;
    const entriesDocument = JSON.parse(
      await readFile(path.join(workspace, 'output/disco.entries.json'), 'utf8'),
    ) as { entries: Array<{ id: string }> };
    const statePath = resolveCloudStatePath(workspace);
    const reloadedState = await loadCloudState(
      result.state.feed,
      workspace,
      config,
    );

    assert.equal(result.snapshot.feed.project.publishedAt, publishedAt);
    assert.equal(result.state.lastWriteback?.publishedAt, publishedAt);
    assert.equal(result.state.lastWriteback?.strategy, 'commit');
    assert.ok(result.state.lastWriteback?.commitSha);
    assert.equal(publishedFeed.project.publishedAt, publishedAt);
    assert.equal(entriesDocument.entries.length, publishedFeed.entries.length);
    assert.equal(
      reloadedState.lastWriteback?.commitSha,
      result.state.lastWriteback?.commitSha,
    );
    assert.ok(
      (await readFile(statePath, 'utf8')).includes('disco/published-changelog'),
    );
    assert.equal(
      runGit(workspace, ['branch', '--show-current']).trim(),
      'disco/published-changelog',
    );
    assert.equal(
      runGit(workspace, ['log', '-1', '--pretty=%s']).trim(),
      'Publish Disco changelog updates',
    );
    assert.equal(
      runGit(workspace, ['show', '--stat', '--oneline', 'HEAD']).includes(
        'output/disco.entries.json',
      ),
      true,
    );
    assert.equal(runGit(workspace, ['status', '--short']).trim(), '');
  });

  test('uses GitHub API writeback when a hosted token is provided', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'disco-e2e-'));
    const workspace = path.join(root, 'workspace');
    const targetRepo = path.join(root, 'target-repo');
    const publishedAt = '2026-03-08T21:30:00.000Z';

    await initRepo(workspace, {
      '.gitignore': '.disco\n',
      'README.md': '# Disco workspace\n',
      'disco.config.json': JSON.stringify(
        {
          productName: 'Acme',
          repoPath: targetRepo,
          bundling: {
            mode: 'deploy',
            days: 30,
            maxEntries: 12,
          },
          repo: {
            provider: 'github',
            repositoryUrl: 'https://github.com/acme/platform',
          },
          deploy: {
            provider: 'none',
            mode: 'git-only',
          },
          outputs: {
            feedPath: 'output/changelog-feed.json',
            entriesPath: 'output/disco.entries.json',
            entriesYamlPath: 'output/disco.entries.yaml',
            projectSettingsPath: 'output/disco.project.json',
          },
          review: {
            writebackBranch: 'disco/published-changelog',
            writebackStrategy: 'commit',
          },
        },
        null,
        2,
      ),
    });

    await initRepo(targetRepo, {
      'README.md': '# Target repo\n',
    });
    await commitFile(
      targetRepo,
      'src/app/changelog/page.tsx',
      'export const changelogPage = true;\n',
      'feat: launch hosted changelog page',
    );

    const config = await loadDiscoConfig(workspace);
    const outputPath = resolveConfiguredOutputPath(config, workspace);
    const feed = await generateUpdates({
      config,
      outputPath,
      skipWebhook: true,
      skipEnrichment: true,
    });
    let state = await loadCloudState(feed, workspace, config);
    state = createGeneratedDraft(state);
    const draft = state.project.drafts[0];
    assert.ok(draft);

    let branchLookups = 0;
    const result = await publishApprovedDraft(
      state,
      config,
      draft.id,
      workspace,
      publishedAt,
      {
        githubToken: 'github-token',
        fetchImpl: (async (input, init) => {
          const url = String(input);
          if (url.endsWith('/git/ref/heads/disco%2Fpublished-changelog')) {
            branchLookups += 1;
            if (branchLookups === 1) {
              return new Response('{}', { status: 404 });
            }

            return new Response(
              JSON.stringify({
                object: {
                  sha: 'base-sha',
                },
              }),
              { status: 200 },
            );
          }

          if (url.endsWith('/git/ref/heads/main')) {
            return new Response(
              JSON.stringify({
                object: {
                  sha: 'base-sha',
                },
              }),
              { status: 200 },
            );
          }

          if (url.endsWith('/git/refs')) {
            return new Response(JSON.stringify({}), { status: 201 });
          }

          if (url.endsWith('/git/commits/base-sha')) {
            return new Response(
              JSON.stringify({
                tree: {
                  sha: 'base-tree',
                },
              }),
              { status: 200 },
            );
          }

          if (url.endsWith('/git/trees')) {
            return new Response(
              JSON.stringify({
                sha: 'tree-sha',
              }),
              { status: 201 },
            );
          }

          if (url.endsWith('/git/commits')) {
            return new Response(
              JSON.stringify({
                sha: 'remote-commit-sha',
              }),
              { status: 201 },
            );
          }

          if (
            url.endsWith('/git/refs/heads/disco%2Fpublished-changelog') &&
            init?.method === 'PATCH'
          ) {
            return new Response(null, { status: 204 });
          }

          throw new Error(`Unexpected GitHub writeback request: ${url}`);
        }) as typeof fetch,
      },
    );

    assert.equal(result.state.lastWriteback?.commitSha, 'remote-commit-sha');
    assert.equal(
      result.state.lastWriteback?.commitUrl,
      'https://github.com/acme/platform/commit/remote-commit-sha',
    );
    assert.equal(
      result.state.lastWriteback?.branchUrl,
      'https://github.com/acme/platform/tree/disco%2Fpublished-changelog',
    );
    await assert.rejects(
      access(path.join(workspace, 'output/disco.entries.json')),
      /ENOENT/u,
    );
  });

  test('uses GitHub PR writeback when configured', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'disco-e2e-'));
    const workspace = path.join(root, 'workspace');
    const targetRepo = path.join(root, 'target-repo');
    const publishedAt = '2026-03-08T21:45:00.000Z';

    await initRepo(workspace, {
      '.gitignore': '.disco\n',
      'README.md': '# Disco workspace\n',
      'disco.config.json': JSON.stringify(
        {
          productName: 'Acme',
          repoPath: targetRepo,
          bundling: {
            mode: 'deploy',
            days: 30,
            maxEntries: 12,
          },
          repo: {
            provider: 'github',
            repositoryUrl: 'https://github.com/acme/platform',
          },
          deploy: {
            provider: 'none',
            mode: 'git-only',
          },
          outputs: {
            feedPath: 'output/changelog-feed.json',
            entriesPath: 'output/disco.entries.json',
            entriesYamlPath: 'output/disco.entries.yaml',
            projectSettingsPath: 'output/disco.project.json',
          },
          review: {
            writebackBranch: 'disco/published-changelog',
            writebackStrategy: 'pull-request',
          },
        },
        null,
        2,
      ),
    });

    await initRepo(targetRepo, {
      'README.md': '# Target repo\n',
    });
    await commitFile(
      targetRepo,
      'src/app/changelog/page.tsx',
      'export const changelogPage = true;\n',
      'feat: launch hosted changelog page',
    );

    const config = await loadDiscoConfig(workspace);
    const outputPath = resolveConfiguredOutputPath(config, workspace);
    const feed = await generateUpdates({
      config,
      outputPath,
      skipWebhook: true,
      skipEnrichment: true,
    });
    let state = await loadCloudState(feed, workspace, config);
    state = createGeneratedDraft(state);
    const draft = state.project.drafts[0];
    assert.ok(draft);

    let branchLookups = 0;
    const result = await publishApprovedDraft(
      state,
      config,
      draft.id,
      workspace,
      publishedAt,
      {
        githubToken: 'github-token',
        fetchImpl: (async (input, init) => {
          const url = String(input);
          if (url.endsWith('/git/ref/heads/disco%2Fpublished-changelog')) {
            branchLookups += 1;
            if (branchLookups === 1) {
              return new Response('{}', { status: 404 });
            }

            return new Response(
              JSON.stringify({
                object: {
                  sha: 'base-sha',
                },
              }),
              { status: 200 },
            );
          }

          if (url.endsWith('/git/ref/heads/main')) {
            return new Response(
              JSON.stringify({
                object: {
                  sha: 'base-sha',
                },
              }),
              { status: 200 },
            );
          }

          if (url.endsWith('/git/refs')) {
            return new Response(JSON.stringify({}), { status: 201 });
          }

          if (url.endsWith('/git/commits/base-sha')) {
            return new Response(
              JSON.stringify({
                tree: {
                  sha: 'base-tree',
                },
              }),
              { status: 200 },
            );
          }

          if (url.endsWith('/git/trees')) {
            return new Response(
              JSON.stringify({
                sha: 'tree-sha',
              }),
              { status: 201 },
            );
          }

          if (url.endsWith('/git/commits')) {
            return new Response(
              JSON.stringify({
                sha: 'remote-commit-sha',
              }),
              { status: 201 },
            );
          }

          if (
            url.endsWith('/git/refs/heads/disco%2Fpublished-changelog') &&
            init?.method === 'PATCH'
          ) {
            return new Response(null, { status: 204 });
          }

          if (url.endsWith('/pulls') && init?.method === 'POST') {
            return new Response(
              JSON.stringify({
                number: 52,
                html_url: 'https://github.com/acme/platform/pull/52',
              }),
              { status: 201 },
            );
          }

          throw new Error(`Unexpected GitHub writeback request: ${url}`);
        }) as typeof fetch,
      },
    );

    assert.equal(result.state.lastWriteback?.strategy, 'pull-request');
    assert.equal(result.state.lastWriteback?.pullRequestNumber, 52);
    assert.equal(
      result.state.lastWriteback?.pullRequestUrl,
      'https://github.com/acme/platform/pull/52',
    );
    await assert.rejects(
      access(path.join(workspace, 'output/disco.entries.json')),
      /ENOENT/u,
    );
  });
});

async function initRepo(
  cwd: string,
  files: Record<string, string>,
): Promise<void> {
  runGit(path.dirname(cwd), ['init', cwd]);
  runGit(cwd, ['config', 'user.email', 'disco@example.com']);
  runGit(cwd, ['config', 'user.name', 'Disco']);

  for (const [filePath, content] of Object.entries(files)) {
    await writeRepoFile(cwd, filePath, content);
  }

  runGit(cwd, ['add', '.']);
  runGit(cwd, ['commit', '-m', 'Initial commit']);
}

async function commitFile(
  cwd: string,
  filePath: string,
  content: string,
  message: string,
) {
  await writeRepoFile(cwd, filePath, content);
  runGit(cwd, ['add', filePath]);
  runGit(cwd, ['commit', '-m', message]);
}

async function writeRepoFile(cwd: string, filePath: string, content: string) {
  const absolutePath = path.join(cwd, filePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, content, { flag: 'w' });
}

function runGit(cwd: string, args: string[]) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || `git ${args.join(' ')} failed`);
  }

  return result.stdout;
}

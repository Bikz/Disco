import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import type { CloudProject, DiscoFeed, RepoCommitRecord } from './types';
import {
  buildFeedFromApprovedEntries,
  commitWriteback,
  createApprovedEntriesDocument,
  createProjectSettingsDocument,
  ensureCleanWriteback,
  ensureWritebackBranch,
  mergeApprovedEntries,
  toApprovedEntry,
  writeApprovedArtifacts,
  writeProjectSettingsArtifact,
} from './writeback';

const baseCommit: RepoCommitRecord = {
  hash: 'writeback123456',
  subject: 'feat: launch changelog approvals',
  body: '',
  author: 'Disco',
  committedAt: '2026-03-08T16:00:00.000Z',
  files: ['src/app/changelog/page.tsx'],
  type: 'feat',
  scope: null,
};

describe('writeback', () => {
  test('writes canonical entries artifacts and commits them on the writeback branch', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'disco-writeback-'));
    runGit(cwd, ['init']);
    runGit(cwd, ['config', 'user.email', 'disco@example.com']);
    runGit(cwd, ['config', 'user.name', 'Disco']);
    await writeFile(path.join(cwd, 'README.md'), '# Disco test\n');
    runGit(cwd, ['add', 'README.md']);
    runGit(cwd, ['commit', '-m', 'Initial commit']);

    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      repo: {
        provider: 'github',
        repositoryUrl: 'https://github.com/acme/app.git',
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
    });

    const seedFeed: DiscoFeed = {
      project: {
        name: 'Acme',
        slug: 'acme',
        targetRepo: '../acme',
        generatedAt: new Date().toISOString(),
        publishedAt: new Date().toISOString(),
        sourceOfTruth: 'git',
        reviewMode: 'app-writeback',
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet',
        mode: 'deploy',
        shippedAccuracy: 'git-inferred',
      },
      entries: bundleCommits([baseCommit], config),
    };

    const approved = mergeApprovedEntries(
      createApprovedEntriesDocument(seedFeed),
      [
        toApprovedEntry(
          seedFeed,
          'draft_1',
          seedFeed.entries[0],
          new Date().toISOString(),
        ),
      ],
    );
    const feed = buildFeedFromApprovedEntries(approved, seedFeed);
    const project: CloudProject = {
      id: 'proj_1',
      name: 'Acme',
      slug: 'acme',
      workspace: {
        id: 'ws_1',
        name: 'Acme',
        slug: 'acme',
        plan: 'growth' as const,
      },
      workspaceMembers: [],
      repository: {
        id: 'repo_1',
        provider: 'github' as const,
        owner: 'acme',
        name: 'app',
        branch: 'main',
        status: 'connected' as const,
      },
      githubApp: {
        status: 'installed',
        appSlug: 'disco',
        appName: 'Disco GitHub App',
        installUrl: 'https://github.com/apps/disco/installations/new',
        installationId: '123456',
        accountLogin: 'acme',
        accountType: 'organization',
        repositorySelection: 'selected',
        selectedRepositories: ['acme/app'],
        webhookStatus: 'ready',
      },
      environments: [],
      channels: [
        {
          id: 'channel_hosted',
          kind: 'hosted-page' as const,
          label: 'Hosted changelog',
          status: 'live' as const,
          customDomain: 'updates.acme.test',
          subdomain: 'acme',
          heroOverrides: {
            title: 'What shipped in Acme',
          },
          brandingOverrides: {
            wordmark: 'Acme Launches',
          },
          themeOverrides: {
            accentTone: 'lime',
            surfaceTone: 'ink',
            density: 'compact',
          },
        },
      ],
      projectSetup: {
        repoConnected: true,
        deployConfigured: false,
        hostedConfigured: true,
        reviewReady: true,
        publishReady: true,
      },
      drafts: [],
      publishedEntries: [],
      subscribers: [],
      reviewQueue: [],
      overrideRules: [],
    };
    const projectSettings = createProjectSettingsDocument(feed, project);
    const managedPaths = [
      path.join(cwd, 'output/changelog-feed.json'),
      path.join(cwd, 'output/disco.entries.json'),
      path.join(cwd, 'output/disco.entries.yaml'),
      path.join(cwd, 'output/disco.project.json'),
    ];

    ensureCleanWriteback(cwd, managedPaths);
    ensureWritebackBranch(config, cwd);
    const writtenPaths = await writeApprovedArtifacts(
      config,
      approved,
      feed,
      cwd,
    );
    writtenPaths.push(
      await writeProjectSettingsArtifact(config, projectSettings, cwd),
    );
    const result = commitWriteback(
      config,
      cwd,
      writtenPaths,
      approved.updatedAt,
    );

    assert.equal(result.branch, 'disco/published-changelog');
    assert.equal(result.strategy, 'commit');
    assert.ok(result.commitSha);
    assert.equal(
      result.branchUrl,
      'https://github.com/acme/app/tree/disco%2Fpublished-changelog',
    );
    assert.equal(
      result.commitUrl,
      `https://github.com/acme/app/commit/${result.commitSha}`,
    );
    assert.equal(feed.overview.commitsConsidered, 1);
    assert.equal(feed.overview.customerVisibleCommits, 1);
    assert.equal(feed.overview.shippingIntensity, 'quiet');
    assert.equal(
      runGit(cwd, ['branch', '--show-current']).trim(),
      'disco/published-changelog',
    );
    assert.equal(
      runGit(cwd, ['show', '--stat', '--oneline', 'HEAD']).includes(
        'output/disco.entries.json',
      ),
      true,
    );
    assert.equal(
      runGit(cwd, ['show', 'HEAD:output/disco.entries.json']).includes(
        '"hash": "writeback123456"',
      ),
      true,
    );
    assert.equal(
      runGit(cwd, ['show', 'HEAD:output/disco.project.json']).includes(
        '"customDomain": "updates.acme.test"',
      ),
      true,
    );
    assert.equal(
      runGit(cwd, ['show', 'HEAD:output/disco.project.json']).includes(
        '"accentTone": "lime"',
      ),
      true,
    );
  });

  test('allows untracked parent directories when they only contain managed writeback files', async () => {
    const cwd = await mkdtemp(path.join(tmpdir(), 'disco-writeback-'));
    runGit(cwd, ['init']);
    runGit(cwd, ['config', 'user.email', 'disco@example.com']);
    runGit(cwd, ['config', 'user.name', 'Disco']);
    await writeFile(path.join(cwd, 'README.md'), '# Disco test\n');
    runGit(cwd, ['add', 'README.md']);
    runGit(cwd, ['commit', '-m', 'Initial commit']);
    await mkdir(path.join(cwd, 'output'), { recursive: true });
    await writeFile(path.join(cwd, 'output', 'changelog-feed.json'), '{}');

    assert.doesNotThrow(() =>
      ensureCleanWriteback(cwd, [path.join(cwd, 'output/changelog-feed.json')]),
    );
  });
});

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

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import { generateUpdates } from '../../scripts/generate-updates';
import { createDiscoCloudApiServer } from './cloud-api';
import type { CloudSnapshot } from './cloud-store';
import {
  loadCloudState,
  loadDiscoConfig,
  resolveCloudStatePath,
  resolveConfiguredOutputPath,
} from './server';

describe('cloud api', () => {
  test('serves the local draft generation and approval flow over HTTP', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'disco-api-'));
    const workspace = path.join(root, 'workspace');
    const targetRepo = path.join(root, 'target-repo');
    const publishedAt = '2026-03-08T21:00:00.000Z';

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
    const state = await loadCloudState(feed, workspace);
    const server = createDiscoCloudApiServer({
      config,
      initialState: state,
      seedFeed: feed,
      repoRoot: workspace,
      now: () => publishedAt,
    });

    await new Promise<void>((resolve) => server.listen(0, resolve));

    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const generated = await requestJson(`${baseUrl}/api/drafts/generate`, {
        method: 'POST',
      });
      const updatedHostedPage = await requestJson(
        `${baseUrl}/api/projects/hosted-page`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            customDomain: 'updates.acme.test',
            subdomain: 'acme-launches',
            hero: {
              title: 'What shipped in Acme',
              summary: 'Reviewed updates for every production ship.',
            },
            branding: {
              wordmark: 'Acme Launches',
            },
            theme: {
              accentTone: 'peach',
              surfaceTone: 'ink',
              density: 'compact',
            },
            content: {
              aboutTitle: 'About Acme',
              aboutBody:
                'Acme ships customer-facing improvements continuously.',
              featuredLinks: [
                {
                  label: 'Docs',
                  url: 'https://docs.acme.test',
                },
              ],
              follow: {
                label: 'Follow updates',
                url: 'https://updates.acme.test/follow',
                text: 'Share this changelog with your team.',
              },
            },
          }),
        },
      );
      const subscribed = await requestJson(`${baseUrl}/api/subscribers`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          email: 'team@acme.test',
        }),
      });
      const draftId = generated.project.drafts[0]?.id;
      assert.ok(draftId);
      const editedDraft = await requestJson(
        `${baseUrl}/api/drafts/${draftId}`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Customer-ready release batch',
            entries: [
              {
                id: generated.project.drafts[0]?.entries[0]?.id,
                title: 'Hosted changelog is live',
                summary:
                  'Customers can now follow reviewed product updates in one place.',
              },
            ],
          }),
        },
      );

      const approved = await requestJson(
        `${baseUrl}/api/drafts/${draftId}/approve`,
        {
          method: 'POST',
        },
      );
      const emailPublished = await requestJson(
        `${baseUrl}/api/channels/channel_email/publish`,
        {
          method: 'POST',
        },
      );
      const deployed = await requestJson(`${baseUrl}/api/deploy-events`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          type: 'deployment.succeeded',
          createdAt: publishedAt,
          payload: {
            target: 'production',
            deployment: {
              id: 'dpl_test_1',
              url: 'https://acme.vercel.app',
              meta: {
                githubCommitSha: feed.entries[0]?.sources[0]?.hash,
              },
            },
          },
        }),
      });
      const project = await requestJson(`${baseUrl}/api/project`);
      const persistedState = await readFile(
        resolveCloudStatePath(workspace),
        'utf8',
      );
      const persistedProjectSettings = await readFile(
        path.join(workspace, 'output/disco.project.json'),
        'utf8',
      );

      assert.equal(approved.feed.project.publishedAt, publishedAt);
      assert.equal(approved.writeback?.publishedAt, publishedAt);
      assert.equal(approved.writeback?.strategy, 'commit');
      assert.ok(approved.writeback?.commitSha);
      assert.equal(
        editedDraft.project.drafts[0]?.title,
        'Customer-ready release batch',
      );
      assert.equal(
        editedDraft.project.drafts[0]?.entries[0]?.title,
        'Hosted changelog is live',
      );
      assert.equal(
        editedDraft.project.drafts[0]?.history?.at(-1)?.kind,
        'edited',
      );
      assert.equal(
        updatedHostedPage.hosted.publishing.customDomain,
        'updates.acme.test',
      );
      assert.equal(updatedHostedPage.hosted.hero.title, 'What shipped in Acme');
      assert.equal(updatedHostedPage.hosted.branding.wordmark, 'Acme Launches');
      assert.equal(updatedHostedPage.hosted.theme.accentTone, 'peach');
      assert.equal(updatedHostedPage.hosted.theme.surfaceTone, 'ink');
      assert.equal(updatedHostedPage.hosted.theme.density, 'compact');
      assert.equal(updatedHostedPage.hosted.content.aboutTitle, 'About Acme');
      assert.equal(
        updatedHostedPage.hosted.content.featuredLinks[0]?.url,
        'https://docs.acme.test',
      );
      assert.equal(
        updatedHostedPage.hosted.content.follow.label,
        'Follow updates',
      );
      assert.equal(subscribed.project.subscribers[0]?.email, 'team@acme.test');
      assert.equal(subscribed.hosted.content.follow.subscriberCount, 1);
      assert.equal(
        emailPublished.project.channels.find(
          (channel) => channel.id === 'channel_email',
        )?.publishStatus,
        'published',
      );
      assert.equal(deployed.feed.overview.shippedAccuracy, 'deploy-correlated');
      const deployedEntry = deployed.feed.entries.find(
        (entry) =>
          entry.deploy?.commitHash === feed.entries[0]?.sources[0]?.hash,
      );
      assert.equal(deployedEntry?.deploy?.provider, 'vercel');
      assert.equal(
        deployedEntry?.deploy?.commitHash,
        feed.entries[0]?.sources[0]?.hash,
      );
      assert.equal(project.writeback?.commitSha, approved.writeback?.commitSha);
      assert.equal(
        runGit(workspace, ['branch', '--show-current']).trim(),
        'disco/published-changelog',
      );
      assert.equal(
        runGit(workspace, ['log', '-1', '--pretty=%s']).trim(),
        'Publish Disco changelog updates',
      );
      assert.match(persistedState, /"lastWriteback"/);
      assert.match(persistedState, /updates\.acme\.test/);
      assert.match(persistedState, /team@acme\.test/);
      assert.match(persistedProjectSettings, /"accentTone": "peach"/);
      assert.match(persistedProjectSettings, /Acme Launches/);
      assert.match(persistedProjectSettings, /https:\/\/docs\.acme\.test/);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  test.todo(
    'supports reviewer assignment and changes-request workflows over HTTP before a draft can be approved',
  );

  test.todo(
    'returns channel delivery logs with retry metadata after a publish attempt fails and is retried',
  );

  test.todo(
    'accepts subscriber unsubscribe requests and reflects active audience counts in the hosted snapshot',
  );

  test.todo(
    'returns analytics event summaries and project setup readiness in the project snapshot payload',
  );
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

async function requestJson(
  input: string,
  init?: RequestInit,
): Promise<CloudSnapshot> {
  const response = await fetch(input, init);
  const body = await response.text();
  assert.equal(response.ok, true, body);
  return JSON.parse(body) as CloudSnapshot;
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

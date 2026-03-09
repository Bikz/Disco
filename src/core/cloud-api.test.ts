import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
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
import type { CloudRole } from './types';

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
    const state = await loadCloudState(feed, workspace, config);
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

      const generated = await requestJson<CloudSnapshot>(
        `${baseUrl}/api/drafts/generate`,
        {
          method: 'POST',
        },
      );
      const updatedHostedPage = await requestJson<CloudSnapshot>(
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
      const subscribed = await requestJson<CloudSnapshot>(
        `${baseUrl}/api/subscribers`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            email: 'team@acme.test',
          }),
        },
      );
      const draftId = generated.project.drafts[0]?.id;
      assert.ok(draftId);
      const editedDraft = await requestJson<CloudSnapshot>(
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

      const approved = await requestJson<CloudSnapshot>(
        `${baseUrl}/api/drafts/${draftId}/approve`,
        {
          method: 'POST',
        },
      );
      const emailPublished = await requestJson<CloudSnapshot>(
        `${baseUrl}/api/channels/channel_email/publish`,
        {
          method: 'POST',
        },
      );
      const deployed = await requestJson<CloudSnapshot>(
        `${baseUrl}/api/deploy-events`,
        {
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
        },
      );
      const project = await requestJson<CloudSnapshot>(
        `${baseUrl}/api/project`,
      );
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

  test('supports reviewer workflows, unsubscribe, analytics, and setup state over HTTP', async () => {
    const harness = await createApiHarness();

    try {
      const generated = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/generate`,
        {
          method: 'POST',
        },
      );
      const draftId = generated.project.drafts[0]?.id;
      assert.ok(draftId);

      const reviewers = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/${draftId}/reviewers`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            reviewers: [{ reviewerId: 'pm', reviewerName: 'Product lead' }],
          }),
        },
      );
      assert.equal(
        reviewers.project.drafts[0]?.assignedReviewers?.[0]?.reviewerName,
        'Product lead',
      );

      const changeRequested = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/${draftId}/change-requests`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            author: 'Product lead',
            body: 'Clarify the customer benefit before publishing.',
          }),
        },
      );
      assert.equal(
        changeRequested.project.drafts[0]?.status,
        'changes_requested',
      );
      assert.equal(
        changeRequested.project.drafts[0]?.publishReadiness?.ready,
        false,
      );

      const blockedApprove = await fetch(
        `${harness.baseUrl}/api/drafts/${draftId}/approve`,
        { method: 'POST' },
      );
      assert.equal(blockedApprove.status, 400);

      const approvedByReviewer = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/${draftId}/reviews`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            reviewerId: 'pm',
            reviewerName: 'Product lead',
            state: 'approved',
            note: 'Copy is ready now.',
          }),
        },
      );
      assert.equal(
        approvedByReviewer.project.drafts[0]?.publishReadiness?.ready,
        true,
      );

      const subscribed = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/subscribers`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'team@acme.test' }),
        },
      );
      const subscriberId = subscribed.project.subscribers[0]?.id;
      assert.ok(subscriberId);

      const unsubscribed = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/subscribers/${subscriberId}/unsubscribe`,
        {
          method: 'POST',
        },
      );
      assert.equal(unsubscribed.project.subscribers[0]?.status, 'unsubscribed');

      await requestJson<{ analytics: CloudSnapshot['analytics'] }>(
        `${harness.baseUrl}/api/analytics/events`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'page_view',
            metadata: { slug: 'acme' },
          }),
        },
      );
      const analytics = await requestJson<CloudSnapshot['analytics']>(
        `${harness.baseUrl}/api/projects/current/analytics`,
      );
      assert.equal(analytics.pageViews >= 1, true);
      assert.equal(analytics.followSubmits >= 1, true);

      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'trunk',
          }),
        },
      );
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/deploy`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            provider: 'render',
            name: 'Production',
          }),
        },
      );
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            status: 'installed',
            accountLogin: 'acme-inc',
            accountType: 'organization',
            installationId: '123456',
            repositorySelection: 'selected',
            selectedRepositories: ['acme/platform'],
            webhookStatus: 'ready',
          }),
        },
      );
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/channels/channel_slack/settings`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            destinationLabel: '#product-updates',
          }),
        },
      );
      const credentialed = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/channels/channel_slack/credentials`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            secretValue:
              'https://hooks.slack.com/services/T000/B000/secret-token',
          }),
        },
      );
      const setup = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/channels`,
        { method: 'POST' },
      );
      assert.equal(setup.project.repository.provider, 'github');
      assert.equal(setup.project.repository.owner, 'acme');
      assert.equal(setup.project.repository.name, 'platform');
      assert.equal(setup.project.repository.branch, 'trunk');
      assert.equal(setup.project.environments[0]?.provider, 'render');
      assert.equal(setup.project.environments[0]?.name, 'Production');
      assert.equal(setup.project.githubApp.status, 'installed');
      assert.equal(setup.project.githubApp.accountLogin, 'acme-inc');
      assert.equal(setup.project.githubApp.installationId, '123456');
      assert.equal(setup.project.githubApp.repositorySelection, 'selected');
      assert.deepEqual(setup.project.githubApp.selectedRepositories, [
        'acme/platform',
      ]);
      assert.equal(setup.project.githubApp.webhookStatus, 'ready');
      assert.equal(
        setup.project.channels.find((channel) => channel.id === 'channel_slack')
          ?.destinationLabel,
        '#product-updates',
      );
      assert.equal(
        setup.project.channels.find((channel) => channel.id === 'channel_slack')
          ?.credentialStatus,
        'configured',
      );
      assert.ok(
        credentialed.project.channels.find(
          (channel) => channel.id === 'channel_slack',
        )?.credentialEndpointHint,
      );
      assert.doesNotMatch(JSON.stringify(credentialed), /secret-token/);
      assert.deepEqual(setup.project.projectSetup, {
        repoConnected: true,
        deployConfigured: true,
        hostedConfigured: true,
        reviewReady: true,
        publishReady: true,
      });
    } finally {
      await closeServer(harness.server);
    }
  });

  test('returns delivery logs after publish failure and retry', async () => {
    const harness = await createApiHarness();

    try {
      const generated = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/generate`,
        { method: 'POST' },
      );
      const draftId = generated.project.drafts[0]?.id;
      assert.ok(draftId);
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/${draftId}/approve`,
        { method: 'POST' },
      );

      const failedPublish = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/channels/channel_slack/publish`,
        { method: 'POST' },
      );
      assert.equal(
        failedPublish.project.channels.find(
          (channel) => channel.id === 'channel_slack',
        )?.deliveryState,
        'failed',
      );

      const retried = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/channels/channel_hosted/retry`,
        { method: 'POST' },
      );
      assert.equal(
        retried.project.channels.find(
          (channel) => channel.id === 'channel_hosted',
        )?.deliveryState,
        'delivered',
      );

      const deliveries = await requestJson<{
        deliveries: Array<{ action: string; status: string }>;
      }>(`${harness.baseUrl}/api/channels/channel_slack/deliveries`);
      assert.equal(deliveries.deliveries.length >= 1, true);
      assert.equal(deliveries.deliveries[0]?.action, 'publish');
      assert.equal(deliveries.deliveries[0]?.status, 'failed');
    } finally {
      await closeServer(harness.server);
    }
  });

  test('queues GitHub webhook jobs and runs them through the local automation endpoint', async () => {
    const harness = await createApiHarness();

    try {
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );
      const webhook = await requestJson<{
        accepted: boolean;
        duplicate: boolean;
        queuedJobs: Array<{ status: string }>;
      }>(`${harness.baseUrl}/api/webhooks/github`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-github-delivery': 'delivery_123',
          'x-github-event': 'push',
        },
        body: JSON.stringify({
          repository: {
            full_name: 'acme/platform',
          },
          ref: 'refs/heads/main',
        }),
      });
      assert.equal(webhook.accepted, true);
      assert.equal(webhook.duplicate, false);
      assert.equal(webhook.queuedJobs.length, 2);

      const duplicate = await requestJson<{
        accepted: boolean;
        duplicate: boolean;
      }>(`${harness.baseUrl}/api/webhooks/github`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-github-delivery': 'delivery_123',
          'x-github-event': 'push',
        },
        body: JSON.stringify({
          repository: {
            full_name: 'acme/platform',
          },
          ref: 'refs/heads/main',
        }),
      });
      assert.equal(duplicate.accepted, false);
      assert.equal(duplicate.duplicate, true);

      const ranJobs = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/jobs/run`,
        {
          method: 'POST',
        },
      );
      assert.equal(
        ranJobs.jobs.every((job) => job.status === 'completed'),
        true,
      );
      assert.equal(ranJobs.webhookDeliveries[0]?.status, 'processed');
      assert.equal(ranJobs.project.drafts.length >= 1, true);
    } finally {
      await closeServer(harness.server);
    }
  });

  test('updates GitHub onboarding state from installation webhooks and ignores unrelated push syncs', async () => {
    const harness = await createApiHarness();

    try {
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );

      const installation = await requestJson<{
        accepted: boolean;
        duplicate: boolean;
        delivery?: { status: string; note?: string };
        queuedJobs: Array<{ status: string }>;
      }>(`${harness.baseUrl}/api/webhooks/github`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-github-delivery': 'delivery_install_1',
          'x-github-event': 'installation',
        },
        body: JSON.stringify({
          action: 'created',
          installation: {
            id: 123456,
            repository_selection: 'selected',
            account: {
              login: 'acme',
              type: 'Organization',
            },
          },
          repositories: [
            {
              full_name: 'acme/platform',
            },
            {
              full_name: 'acme/docs',
            },
          ],
        }),
      });
      assert.equal(installation.accepted, true);
      assert.equal(installation.queuedJobs.length, 0);
      assert.equal(installation.delivery?.status, 'received');

      const projectAfterInstall = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/project`,
      );
      assert.equal(projectAfterInstall.project.githubApp.status, 'installed');
      assert.equal(
        projectAfterInstall.project.githubApp.installationId,
        '123456',
      );
      assert.deepEqual(
        projectAfterInstall.project.githubApp.selectedRepositories,
        ['acme/platform', 'acme/docs'],
      );

      const unrelatedPush = await requestJson<{
        accepted: boolean;
        duplicate: boolean;
        delivery?: { status: string; note?: string };
        queuedJobs: Array<{ status: string }>;
      }>(`${harness.baseUrl}/api/webhooks/github`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-github-delivery': 'delivery_push_ignored',
          'x-github-event': 'push',
        },
        body: JSON.stringify({
          repository: {
            full_name: 'acme/docs',
          },
          ref: 'refs/heads/main',
        }),
      });

      assert.equal(unrelatedPush.accepted, true);
      assert.equal(unrelatedPush.queuedJobs.length, 0);
      assert.equal(unrelatedPush.delivery?.status, 'received');
      assert.match(
        unrelatedPush.delivery?.note ?? '',
        /does not match the connected Disco project repository/i,
      );
    } finally {
      await closeServer(harness.server);
    }
  });

  test('updates the viewer session over HTTP for attributable demo access', async () => {
    const harness = await createApiHarness();

    try {
      const generated = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/generate`,
        {
          method: 'POST',
        },
      );
      const session = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/viewer/session`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            name: 'Avery Product',
            email: 'avery@acme.test',
            authSubject: 'demo:avery@acme.test',
            role: 'publisher',
          }),
        },
      );
      const draftId = generated.project.drafts[0]?.id;
      assert.ok(draftId);
      const approved = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/drafts/${draftId}/approve`,
        {
          method: 'POST',
        },
      );
      const project = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/project`,
      );

      assert.equal(session.viewer.user.name, 'Avery Product');
      assert.equal(session.viewer.user.email, 'avery@acme.test');
      assert.equal(session.viewer.membership.role, 'publisher');
      assert.equal(project.viewer.user.authSubject, 'demo:avery@acme.test');
      assert.equal(
        approved.project.drafts[0]?.history?.at(-1)?.actor,
        'Avery Product',
      );
    } finally {
      await closeServer(harness.server);
    }
  });

  test('manages workspace members over HTTP', async () => {
    const harness = await createApiHarness();

    try {
      const invited = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/workspace/members`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            name: 'Taylor Launch',
            email: 'taylor@acme.test',
            role: 'editor',
          }),
        },
      );
      const memberId = invited.project.workspaceMembers.find(
        (member) => member.email === 'taylor@acme.test',
      )?.id;
      assert.ok(memberId);

      const updated = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/workspace/members/${memberId}`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            role: 'publisher',
          }),
        },
      );

      const invitedMember = updated.project.workspaceMembers.find(
        (member) => member.id === memberId,
      );
      assert.equal(invitedMember?.status, 'invited');
      assert.equal(invitedMember?.role, 'publisher');
    } finally {
      await closeServer(harness.server);
    }
  });

  test('prepares and completes the GitHub App install flow over HTTP', async () => {
    const harness = await createApiHarness();

    try {
      const githubProject = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );
      const prepared = await requestJson<{
        snapshot: CloudSnapshot;
        installUrl?: string;
      }>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github/install/start`,
        {
          method: 'POST',
        },
      );
      const callbackState = prepared.snapshot.project.githubApp.callbackState;
      assert.ok(callbackState);
      const completed = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github/install/callback`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            state: callbackState,
            installation_id: '123456',
          }),
        },
      );

      assert.equal(githubProject.project.githubApp.status, 'ready-to-install');
      assert.equal(prepared.snapshot.project.githubApp.status, 'installing');
      assert.ok(prepared.installUrl?.includes('state='));
      assert.equal(completed.project.githubApp.status, 'installed');
      assert.equal(completed.project.githubApp.installationId, '123456');
      assert.equal(completed.project.githubApp.webhookStatus, 'ready');
    } finally {
      await closeServer(harness.server);
    }
  });

  test('discovers installed GitHub repositories and syncs the default branch', async () => {
    const harness = await createApiHarness();
    const originalFetch = globalThis.fetch;
    const originalGitHubToken = process.env.DISCO_GITHUB_TOKEN;
    process.env.DISCO_GITHUB_TOKEN = 'github-token';
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if (
        url ===
        'https://api.github.com/orgs/acme/repos?per_page=100&sort=updated'
      ) {
        assert.equal(
          init?.headers ? new Headers(init.headers).get('authorization') : null,
          'Bearer github-token',
        );
        return new Response(
          JSON.stringify([
            {
              full_name: 'acme/platform',
              default_branch: 'trunk',
            },
            {
              full_name: 'acme/docs',
              default_branch: 'main',
            },
          ]),
          { status: 200 },
        );
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            status: 'installed',
            accountLogin: 'acme',
            accountType: 'organization',
            repositorySelection: 'selected',
            webhookStatus: 'ready',
          }),
        },
      );

      const discovered = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github/repositories/discover`,
        {
          method: 'POST',
        },
      );

      assert.deepEqual(discovered.project.githubApp.selectedRepositories, [
        'acme/platform',
        'acme/docs',
      ]);
      assert.equal(discovered.project.githubApp.lastError, undefined);
      assert.equal(discovered.project.repository.branch, 'trunk');
      assert.ok(discovered.project.githubApp.lastSyncedAt);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalGitHubToken === undefined) {
        delete process.env.DISCO_GITHUB_TOKEN;
      } else {
        process.env.DISCO_GITHUB_TOKEN = originalGitHubToken;
      }
      await closeServer(harness.server);
    }
  });

  test('uses GitHub App installation tokens for repository discovery when available', async () => {
    const harness = await createApiHarness();
    const originalFetch = globalThis.fetch;
    const originalAppId = process.env.DISCO_GITHUB_APP_ID;
    const originalPrivateKey = process.env.DISCO_GITHUB_APP_PRIVATE_KEY;
    const originalGitHubToken = process.env.DISCO_GITHUB_TOKEN;
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    process.env.DISCO_GITHUB_APP_ID = '123456';
    process.env.DISCO_GITHUB_APP_PRIVATE_KEY = privateKey
      .export({ type: 'pkcs1', format: 'pem' })
      .toString()
      .replaceAll('\n', '\\n');
    delete process.env.DISCO_GITHUB_TOKEN;

    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if (
        url === 'https://api.github.com/app/installations/123456/access_tokens'
      ) {
        const authHeader = init?.headers
          ? new Headers(init.headers).get('authorization')
          : null;
        assert.ok(authHeader?.startsWith('Bearer '));
        return new Response(
          JSON.stringify({
            token: 'installation-token',
          }),
          { status: 201 },
        );
      }

      if (
        url ===
        'https://api.github.com/orgs/acme/repos?per_page=100&sort=updated'
      ) {
        assert.equal(
          init?.headers ? new Headers(init.headers).get('authorization') : null,
          'Bearer installation-token',
        );
        return new Response(
          JSON.stringify([
            {
              full_name: 'acme/platform',
              default_branch: 'trunk',
            },
          ]),
          { status: 200 },
        );
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            status: 'installed',
            installationId: '123456',
            accountLogin: 'acme',
            accountType: 'organization',
            repositorySelection: 'selected',
            webhookStatus: 'ready',
          }),
        },
      );

      const discovered = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/github/repositories/discover`,
        {
          method: 'POST',
        },
      );

      assert.deepEqual(discovered.project.githubApp.selectedRepositories, [
        'acme/platform',
      ]);
      assert.equal(discovered.project.repository.branch, 'trunk');
    } finally {
      globalThis.fetch = originalFetch;
      if (originalAppId === undefined) {
        delete process.env.DISCO_GITHUB_APP_ID;
      } else {
        process.env.DISCO_GITHUB_APP_ID = originalAppId;
      }
      if (originalPrivateKey === undefined) {
        delete process.env.DISCO_GITHUB_APP_PRIVATE_KEY;
      } else {
        process.env.DISCO_GITHUB_APP_PRIVATE_KEY = originalPrivateKey;
      }
      if (originalGitHubToken === undefined) {
        delete process.env.DISCO_GITHUB_TOKEN;
      } else {
        process.env.DISCO_GITHUB_TOKEN = originalGitHubToken;
      }
      await closeServer(harness.server);
    }
  });

  test('uses GitHub refresh recovery when manually syncing a connected project', async () => {
    const harness = await createApiHarness();
    const originalFetch = globalThis.fetch;
    const originalGitHubToken = process.env.DISCO_GITHUB_TOKEN;
    process.env.DISCO_GITHUB_TOKEN = 'github-token';
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      if (url.includes('/commits?sha=main&since=')) {
        return new Response(JSON.stringify([{ sha: 'seed999' }]), {
          status: 200,
        });
      }

      if (url.endsWith('/commits/seed999')) {
        return new Response(
          JSON.stringify({
            sha: 'seed999',
            commit: {
              author: {
                name: 'Bikram',
                date: '2026-03-08T22:00:00.000Z',
              },
              message: 'feat: recover hosted sync manually',
            },
            author: {
              login: 'bikram',
            },
            files: [
              {
                filename: 'src/core/cloud-api.ts',
              },
            ],
          }),
          { status: 200 },
        );
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );

      const synced = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/sync`,
        {
          method: 'POST',
        },
      );

      assert.equal(synced.feed.entries[0]?.sources[0]?.hash, 'seed999');
      assert.equal(synced.feed.entries[0]?.title.length > 0, true);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalGitHubToken === undefined) {
        delete process.env.DISCO_GITHUB_TOKEN;
      } else {
        process.env.DISCO_GITHUB_TOKEN = originalGitHubToken;
      }
      await closeServer(harness.server);
    }
  });

  test('runs an explicit GitHub history backfill for connected projects', async () => {
    const harness = await createApiHarness();
    const originalGitHubToken = process.env.DISCO_GITHUB_TOKEN;
    const originalFetch = globalThis.fetch;
    process.env.DISCO_GITHUB_TOKEN = 'github-token';

    globalThis.fetch = (async (input, init) => {
      const url = String(input);

      if (url.includes('/commits?sha=main&since=') && url.endsWith('page=1')) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 100 }, (_, index) => ({
              sha: `backfill-${index + 1}`,
            })),
          ),
          { status: 200 },
        );
      }

      if (url.includes('/commits?sha=main&since=') && url.endsWith('page=2')) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 20 }, (_, index) => ({
              sha: `backfill-${index + 101}`,
            })),
          ),
          { status: 200 },
        );
      }

      if (url.includes('/compare/')) {
        return new Response(JSON.stringify({ commits: [] }), { status: 200 });
      }

      if (url.includes('/commits?sha=main&per_page=1')) {
        return new Response(JSON.stringify([{ sha: 'head999' }]), {
          status: 200,
        });
      }

      if (url.includes('/commits/backfill-')) {
        const sha = url.split('/commits/')[1];
        return new Response(
          JSON.stringify({
            sha,
            commit: {
              author: {
                name: 'Bikram',
                date: '2026-03-08T22:10:00.000Z',
              },
              message: `feat: ${sha}`,
            },
            author: {
              login: 'bikram',
            },
            files: [
              {
                filename: 'src/core/cloud-api.ts',
              },
            ],
          }),
          { status: 200 },
        );
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/${harness.state.project.id}/repository`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            provider: 'github',
            owner: 'acme',
            name: 'platform',
            branch: 'main',
          }),
        },
      );

      const backfilled = await requestJson<CloudSnapshot>(
        `${harness.baseUrl}/api/projects/backfill`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            days: 180,
            maxCount: 120,
          }),
        },
      );

      assert.equal(backfilled.feed.overview.commitsConsidered, 120);
      assert.equal(backfilled.feed.entries[0]?.sources[0]?.hash, 'backfill-1');
    } finally {
      globalThis.fetch = originalFetch;
      if (originalGitHubToken === undefined) {
        delete process.env.DISCO_GITHUB_TOKEN;
      } else {
        process.env.DISCO_GITHUB_TOKEN = originalGitHubToken;
      }
      await closeServer(harness.server);
    }
  });

  test('enforces role-based permissions for protected control-plane actions', async () => {
    const harness = await createApiHarness({ role: 'viewer' });

    try {
      const generateDraft = await fetch(
        `${harness.baseUrl}/api/drafts/generate`,
        {
          method: 'POST',
        },
      );
      assert.equal(generateDraft.status, 403);

      const saveIdentity = await fetch(`${harness.baseUrl}/api/projects`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Blocked rename' }),
      });
      assert.equal(saveIdentity.status, 403);

      const unsubscribe = await fetch(
        `${harness.baseUrl}/api/subscribers/sub_missing/unsubscribe`,
        {
          method: 'POST',
        },
      );
      assert.equal(unsubscribe.status, 403);
    } finally {
      await closeServer(harness.server);
    }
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

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const body = await response.text();
  assert.equal(response.ok, true, body);
  return JSON.parse(body) as T;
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

async function createApiHarness(options?: { role?: CloudRole }) {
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
  const state = await loadCloudState(feed, workspace, config);
  if (options?.role) {
    state.viewer = {
      ...state.viewer,
      membership: {
        ...state.viewer.membership,
        role: options.role,
      },
    };
  }
  const server = createDiscoCloudApiServer({
    config,
    initialState: state,
    seedFeed: feed,
    repoRoot: workspace,
    now: () => publishedAt,
  });

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    config,
    feed,
    server,
    state,
    workspace,
  };
}

async function closeServer(
  server: ReturnType<typeof createDiscoCloudApiServer>,
) {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

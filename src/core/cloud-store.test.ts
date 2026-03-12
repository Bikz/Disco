import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createCloudProject, getReviewDecisionIdForDraft } from './cloud';
import {
  addDraftChangeRequest,
  approveDraft,
  assignDraftReviewers,
  completeGitHubAppInstall,
  createCloudSnapshot,
  createGeneratedDraft,
  getChannelDeliveryLog,
  ingestDeployEvent,
  inviteWorkspaceMember,
  prepareGitHubAppInstall,
  publishChannel,
  queueGitHubWebhookDelivery,
  runQueuedJobs,
  seedCloudStateFromFeed,
  submitDraftReview,
  subscribeToProject,
  summarizeAnalytics,
  syncCloudState,
  unsubscribeSubscriber,
  updateDraftBatch,
  updateGitHubAppOnboarding,
  updateHostedPageSettings,
  updateProjectChannelCredential,
  updateProjectChannelSettings,
  updateProjectEnvironment,
  updateProjectSetup,
  updateRepositoryConnection,
  updateViewerSession,
  updateWorkspaceMemberRole,
} from './cloud-store';
import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import type { RepoCommitRecord } from './types';

const commits: RepoCommitRecord[] = [
  {
    hash: 'feed1234567890',
    subject: 'feat: launch hosted changelog page',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T15:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
  {
    hash: 'feedabcdef12345',
    subject: 'fix: polish embedded widget state',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T14:00:00.000Z',
    files: ['src/components/widget.tsx'],
    type: 'fix',
    scope: null,
  },
];

function createTestState() {
  const config = mergeConfig({
    productName: 'Acme',
    repoPath: '../acme',
    outputs: {
      hostedPage: {
        customDomain: 'updates.acme.test',
        subdomain: 'acme',
        hero: {
          title: 'What shipped in Acme',
        },
        branding: {
          wordmark: 'Acme Cloud',
          nameTreatment: 'wordmark',
        },
      },
      notifications: {
        slack: true,
      },
    },
    deploy: {
      provider: 'none',
      mode: 'git-only',
    },
  });

  const feed = {
    project: {
      name: 'Acme',
      slug: 'acme',
      targetRepo: '../acme',
      generatedAt: new Date().toISOString(),
      publishedAt: new Date().toISOString(),
      sourceOfTruth: 'git' as const,
      reviewMode: 'app-writeback' as const,
    },
    overview: {
      entries: commits.length,
      commitsConsidered: commits.length,
      customerVisibleCommits: commits.length,
      shippingIntensity: 'quiet',
      mode: 'deploy' as const,
      shippedAccuracy: 'git-inferred' as const,
    },
    entries: bundleCommits(commits, config),
  };

  return {
    config,
    feed,
    state: seedCloudStateFromFeed(
      feed,
      createCloudProject(feed, undefined, config),
    ),
  };
}

describe('cloud-store', () => {
  test('derives publish state for each channel from output configuration', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      outputs: {
        hostedPage: {
          enabled: false,
          subdomain: 'acme',
        },
        embed: {
          enabled: false,
          widget: true,
        },
        notifications: {
          slack: true,
          discord: false,
          emailDigest: true,
        },
      },
      deploy: {
        provider: 'none',
        mode: 'git-only',
      },
    });
    const feed = {
      project: {
        name: 'Acme',
        slug: 'acme',
        targetRepo: '../acme',
        generatedAt: '2026-03-08T15:30:00.000Z',
        publishedAt: '2026-03-08T16:00:00.000Z',
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 0,
        commitsConsidered: 0,
        customerVisibleCommits: 0,
        shippingIntensity: 'quiet' as const,
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: [],
    };
    const project = createCloudProject(feed, undefined, config);

    const hostedChannel = project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const embedChannel = project.channels.find(
      (channel) => channel.kind === 'embed-feed',
    );
    const widgetChannel = project.channels.find(
      (channel) => channel.kind === 'widget',
    );
    const slackChannel = project.channels.find(
      (channel) => channel.kind === 'slack',
    );
    const discordChannel = project.channels.find(
      (channel) => channel.kind === 'discord',
    );
    const emailChannel = project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );

    assert.equal(hostedChannel?.status, 'draft');
    assert.equal(hostedChannel?.publishStatus, 'draft');
    assert.equal(hostedChannel?.lastPublishedAt, undefined);
    assert.equal(hostedChannel?.destinationLabel, 'acme.disco.page');
    assert.equal(embedChannel?.status, 'draft');
    assert.equal(embedChannel?.publishStatus, 'draft');
    assert.equal(embedChannel?.lastPublishedAt, undefined);
    assert.equal(embedChannel?.destinationLabel, 'Product embed feed');
    assert.equal(widgetChannel?.status, 'live');
    assert.equal(widgetChannel?.publishStatus, 'published');
    assert.equal(widgetChannel?.lastPublishedAt, '2026-03-08T16:00:00.000Z');
    assert.equal(widgetChannel?.destinationLabel, 'Embeddable widget ready');
    assert.equal(slackChannel?.status, 'attention');
    assert.equal(slackChannel?.publishStatus, 'draft');
    assert.equal(slackChannel?.lastPublishedAt, undefined);
    assert.equal(discordChannel?.status, 'attention');
    assert.equal(discordChannel?.publishStatus, 'draft');
    assert.equal(discordChannel?.lastPublishedAt, undefined);
    assert.equal(emailChannel?.status, 'attention');
    assert.equal(emailChannel?.publishStatus, 'draft');
    assert.equal(emailChannel?.lastPublishedAt, undefined);
  });

  test('creates drafts, approves the matching review item, and upgrades shipped accuracy', () => {
    let { state } = createTestState();
    const hostedChannel = state.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    assert.equal(hostedChannel?.customDomain, 'updates.acme.test');
    assert.equal(hostedChannel?.brandingOverrides?.wordmark, 'Acme Cloud');

    state = createGeneratedDraft(state);
    assert.ok(state.project.drafts.length > 0);
    const generatedDraft = state.project.drafts[0];
    const generatedReviewId = getReviewDecisionIdForDraft(generatedDraft.id);
    const manualEntry = state.feed.entries[1];
    assert.equal(state.project.reviewQueue[0]?.id, generatedReviewId);
    assert.ok(manualEntry);

    state.project.drafts.push({
      id: 'draft_manual',
      title: 'Manual review batch',
      shippedAt: manualEntry.shippedAt,
      status: 'needs_review',
      reviewMode: 'app-writeback',
      entries: [manualEntry],
    });
    state.project.reviewQueue.push({
      id: getReviewDecisionIdForDraft('draft_manual'),
      reviewer: 'Human reviewer',
      state: 'pending',
    });

    state = approveDraft(state, 'draft_manual');
    const approvedDraft = state.project.drafts.find(
      (draft) => draft.id === 'draft_manual',
    );
    const originalDraft = state.project.drafts.find(
      (draft) => draft.id === generatedDraft.id,
    );

    assert.equal(approvedDraft?.status, 'published');
    assert.equal(approvedDraft?.history?.at(-1)?.kind, 'approved');
    assert.equal(originalDraft?.status, 'needs_review');
    assert.equal(
      state.project.reviewQueue.find(
        (decision) =>
          decision.id === getReviewDecisionIdForDraft('draft_manual'),
      )?.state,
      'approved',
    );
    assert.equal(
      state.project.reviewQueue.find(
        (decision) => decision.id === generatedReviewId,
      )?.state,
      'pending',
    );
    assert.ok(state.project.publishedEntries.length > 0);

    state = ingestDeployEvent(state, {
      provider: 'vercel',
      environment: 'production',
      commitHash: commits[1].hash,
      deployedAt: new Date().toISOString(),
    });

    const snapshot = createCloudSnapshot(state);
    assert.equal(snapshot.feed.overview.shippedAccuracy, 'deploy-correlated');
    assert.equal(snapshot.project.environments[0]?.provider, 'vercel');
    assert.equal(snapshot.feed.entries[0]?.deploy?.provider, 'none');
    assert.equal(snapshot.feed.entries[1]?.deploy?.provider, 'vercel');
    assert.equal(snapshot.feed.entries[1]?.deploy?.commitHash, commits[1].hash);
  });

  test('syncCloudState preserves existing project state while refreshing feed data', () => {
    const { state, feed } = createTestState();
    const initialDraft = createGeneratedDraft(state);
    initialDraft.project.repository.owner = 'custom-owner';
    initialDraft.project.overrideRules = [
      {
        id: 'rule_1',
        kind: 'ignore-commit',
        label: 'Ignore telemetry',
        value: 'telemetry',
      },
    ];

    const refreshedFeed = {
      ...feed,
      project: {
        ...feed.project,
        generatedAt: '2026-03-09T10:00:00.000Z',
      },
      entries: feed.entries.map((entry: (typeof feed.entries)[number]) =>
        entry.id === commits[0].hash
          ? {
              ...entry,
              title: 'Hosted changelog page launched',
            }
          : entry,
      ),
    };

    const synced = syncCloudState(initialDraft, refreshedFeed);

    assert.equal(synced.project.repository.owner, 'custom-owner');
    assert.equal(
      synced.project.drafts.length,
      initialDraft.project.drafts.length,
    );
    assert.equal(
      synced.project.drafts[0]?.entries[0]?.title,
      'Hosted changelog page launched',
    );
    assert.equal(synced.project.overrideRules.length, 1);
    assert.equal(synced.feed.project.generatedAt, '2026-03-09T10:00:00.000Z');
  });

  test('updates hosted-page channel settings in cloud state', () => {
    const { state } = createTestState();
    const updated = updateHostedPageSettings(state, {
      customDomain: 'release.acme.test',
      subdomain: 'acme-launches',
      hero: {
        title: 'What shipped in Acme',
      },
      branding: {
        wordmark: 'Acme Launches',
      },
      theme: {
        accentTone: 'lime',
        surfaceTone: 'ink',
        density: 'compact',
      },
      content: {
        aboutTitle: 'About Acme',
        featuredLinks: [
          {
            label: 'Docs',
            url: 'https://docs.acme.test',
          },
        ],
        follow: {
          label: 'Follow updates',
          url: 'https://updates.acme.test',
        },
      },
    });
    const hostedChannel = updated.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );

    assert.equal(hostedChannel?.customDomain, 'release.acme.test');
    assert.equal(hostedChannel?.subdomain, 'acme-launches');
    assert.equal(hostedChannel?.destinationLabel, 'release.acme.test');
    assert.equal(hostedChannel?.publishedUrl, 'https://release.acme.test');
    assert.equal(hostedChannel?.heroOverrides?.title, 'What shipped in Acme');
    assert.equal(hostedChannel?.brandingOverrides?.wordmark, 'Acme Launches');
    assert.equal(hostedChannel?.themeOverrides?.accentTone, 'lime');
    assert.equal(hostedChannel?.themeOverrides?.surfaceTone, 'ink');
    assert.equal(hostedChannel?.themeOverrides?.density, 'compact');
    assert.equal(hostedChannel?.contentOverrides?.aboutTitle, 'About Acme');
    assert.equal(
      hostedChannel?.contentOverrides?.featuredLinks?.[0]?.label,
      'Docs',
    );
    assert.equal(
      hostedChannel?.contentOverrides?.follow?.url,
      'https://updates.acme.test',
    );
  });

  test('preserves hosted domain wiring when only the verification state changes', () => {
    const { state } = createTestState();
    const configured = updateHostedPageSettings(state, {
      customDomain: 'release.acme.test',
      subdomain: 'acme-launches',
    });
    const verified = updateHostedPageSettings(configured, {
      domainStatus: 'verified',
    });
    const hostedChannel = verified.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );

    assert.equal(hostedChannel?.customDomain, 'release.acme.test');
    assert.equal(hostedChannel?.subdomain, 'acme-launches');
    assert.equal(hostedChannel?.domainStatus, 'verified');
    assert.equal(hostedChannel?.publishedUrl, 'https://release.acme.test');
  });

  test('stores subscribers and reflects counts on hosted and email surfaces', () => {
    const { state } = createTestState();

    const subscribed = subscribeToProject(
      subscribeToProject(state, 'first@acme.test'),
      'second@acme.test',
    );
    const hostedChannel = subscribed.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const emailChannel = subscribed.project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );
    const snapshot = createCloudSnapshot(subscribed);

    assert.equal(subscribed.project.subscribers.length, 2);
    assert.equal(hostedChannel?.subscriberCount, 2);
    assert.equal(emailChannel?.subscriberCount, 2);
    assert.equal(snapshot.hosted.content.follow.subscriberCount, 2);
    assert.equal(
      snapshot.hosted.content.follow.subscriberLabel,
      '2 subscribers',
    );
  });

  test('re-activates an unsubscribed subscriber when they subscribe again', () => {
    const { state } = createTestState();
    const unsubscribedState = {
      ...state,
      project: {
        ...state.project,
        subscribers: [
          {
            id: 'sub_existing',
            email: 'returning@acme.test',
            source: 'hosted-page' as const,
            status: 'unsubscribed' as const,
            createdAt: '2026-03-07T10:00:00.000Z',
          },
        ],
      },
    };

    const nextState = subscribeToProject(
      unsubscribedState,
      'returning@acme.test',
    );
    const subscriber = nextState.project.subscribers[0];
    const hostedChannel = nextState.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const emailChannel = nextState.project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );

    assert.equal(nextState.project.subscribers.length, 1);
    assert.equal(subscriber?.status, 'active');
    assert.equal(subscriber?.confirmedAt !== undefined, true);
    assert.equal(hostedChannel?.subscriberCount, 1);
    assert.equal(emailChannel?.subscriberCount, 1);
  });

  test('publishes a single channel and updates published entry surfaces', () => {
    let { state } = createTestState();
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];

    assert.ok(latestDraft);
    state = approveDraft(state, latestDraft.id);

    const publishedAt = '2026-03-08T22:00:00.000Z';
    const nextState = publishChannel(state, 'channel_email', publishedAt);
    const emailChannel = nextState.project.channels.find(
      (channel) => channel.id === 'channel_email',
    );

    assert.equal(emailChannel?.publishStatus, 'published');
    assert.equal(emailChannel?.lastPublishedAt, publishedAt);
    assert.equal(
      nextState.project.publishedEntries[0]?.channelKinds.includes(
        'email-digest',
      ),
      true,
    );
    assert.equal(nextState.feed.project.publishedAt, publishedAt);
  });

  test('approveDraft updates live channel delivery summaries for current publish state', () => {
    let { state } = createTestState();
    state = subscribeToProject(state, 'team@acme.test');
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];

    assert.ok(latestDraft);
    const nextState = approveDraft(state, latestDraft.id);
    const hostedChannel = nextState.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const slackChannel = nextState.project.channels.find(
      (channel) => channel.kind === 'slack',
    );

    assert.match(
      hostedChannel?.deliverySummary ?? '',
      /changelog entries are live/i,
    );
    assert.match(
      hostedChannel?.deliverySummary ?? '',
      /1 followers? are subscribed/i,
    );
    assert.match(
      slackChannel?.deliverySummary ?? '',
      /secure delivery credential/i,
    );
    assert.equal(
      hostedChannel?.lastPublishedAt,
      nextState.feed.project.publishedAt,
    );
    assert.equal(slackChannel?.lastPublishedAt, undefined);
  });

  test('updates draft copy before approval', () => {
    let { state } = createTestState();
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];

    assert.ok(latestDraft);
    assert.ok(latestDraft.entries[0]);
    const nextState = updateDraftBatch(state, latestDraft.id, {
      title: 'Customer-ready release batch',
      entries: [
        {
          id: latestDraft.entries[0].id,
          title: 'Hosted changelog is live',
          summary:
            'Customers can now follow reviewed product updates in one place.',
        },
      ],
    });
    const updatedDraft = nextState.project.drafts.find(
      (draft) => draft.id === latestDraft.id,
    );

    assert.equal(updatedDraft?.title, 'Customer-ready release batch');
    assert.equal(updatedDraft?.entries[0]?.title, 'Hosted changelog is live');
    assert.equal(
      updatedDraft?.entries[0]?.summary,
      'Customers can now follow reviewed product updates in one place.',
    );
    assert.ok(updatedDraft?.editedAt);
    assert.equal(updatedDraft?.generatedTitle, latestDraft.title);
    assert.equal(updatedDraft?.history?.[0]?.kind, 'generated');
    assert.equal(updatedDraft?.history?.at(-1)?.kind, 'edited');
  });

  test('assigns reviewers and blocks approval until the policy is satisfied', () => {
    let { state } = createTestState();
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];
    assert.ok(latestDraft);

    state = assignDraftReviewers(state, latestDraft.id, [
      { reviewerId: 'pm', reviewerName: 'Product lead' },
      { reviewerId: 'eng', reviewerName: 'Engineering lead' },
    ]);
    state = {
      ...state,
      project: {
        ...state.project,
        drafts: state.project.drafts.map((draft) =>
          draft.id === latestDraft.id
            ? { ...draft, reviewPolicy: 'all-assigned-reviewers' as const }
            : draft,
        ),
      },
    };

    assert.throws(() => approveDraft(state, latestDraft.id), /must approve/i);

    state = submitDraftReview(state, latestDraft.id, {
      reviewerId: 'pm',
      reviewerName: 'Product lead',
      state: 'approved',
      note: 'Looks good from product.',
    });
    assert.throws(() => approveDraft(state, latestDraft.id), /must approve/i);

    state = submitDraftReview(state, latestDraft.id, {
      reviewerId: 'eng',
      reviewerName: 'Engineering lead',
      state: 'approved',
    });
    const approvedState = approveDraft(state, latestDraft.id);
    const approvedDraft = approvedState.project.drafts.find(
      (draft) => draft.id === latestDraft.id,
    );

    assert.equal(approvedDraft?.status, 'published');
    assert.equal(
      approvedDraft?.assignedReviewers?.every(
        (reviewer) => reviewer.state === 'approved',
      ),
      true,
    );
  });

  test('records change requests and keeps the draft blocked from publish', () => {
    let { state } = createTestState();
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];
    assert.ok(latestDraft);

    state = assignDraftReviewers(state, latestDraft.id, [
      { reviewerId: 'pm', reviewerName: 'Product lead' },
    ]);
    state = addDraftChangeRequest(state, latestDraft.id, {
      author: 'Product lead',
      body: 'Clarify the customer-facing benefit before publishing.',
    });

    const draft = state.project.drafts.find(
      (entry) => entry.id === latestDraft.id,
    );
    assert.equal(draft?.status, 'changes_requested');
    assert.equal(draft?.publishReadiness?.ready, false);
    assert.match(draft?.publishReadiness?.reason ?? '', /change/i);
    assert.equal(draft?.reviewComments?.at(-1)?.kind, 'change_request');
    assert.throws(
      () => approveDraft(state, latestDraft.id),
      /approve|resolve/i,
    );
  });

  test('tracks delivery logs and analytics across failed publish and retry flows', () => {
    let { state } = createTestState();
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];
    assert.ok(latestDraft);
    state = approveDraft(state, latestDraft.id);

    state = publishChannel(state, 'channel_slack', '2026-03-08T21:00:00.000Z', {
      action: 'publish',
      status: 'failed',
      summary: 'Slack delivery failed.',
      error: 'Webhook returned 500.',
    });
    state = publishChannel(state, 'channel_slack', '2026-03-08T21:05:00.000Z', {
      action: 'retry',
      status: 'delivered',
      summary: 'Slack delivery succeeded.',
    });

    const logs = getChannelDeliveryLog(state, 'channel_slack');
    const analytics = summarizeAnalytics(state);
    const slackChannel = state.project.channels.find(
      (channel) => channel.id === 'channel_slack',
    );

    assert.equal(logs.length, 2);
    assert.equal(logs[0]?.status, 'failed');
    assert.equal(logs[1]?.action, 'retry');
    assert.equal(slackChannel?.deliveryState, 'delivered');
    assert.equal(analytics.channelPublishes, 2);
    assert.equal(analytics.deliveryFailures, 1);
    assert.equal(analytics.deliverySuccesses, 1);
  });

  test('unsubscribes a subscriber and removes them from active channel counts', () => {
    let { state } = createTestState();
    state = subscribeToProject(state, 'first@acme.test');
    state = subscribeToProject(state, 'second@acme.test');
    const firstSubscriber = state.project.subscribers.find(
      (subscriber) => subscriber.email === 'first@acme.test',
    );
    assert.ok(firstSubscriber);

    const nextState = unsubscribeSubscriber(state, firstSubscriber.id);
    const hostedChannel = nextState.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const emailChannel = nextState.project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );
    const unsubscribed = nextState.project.subscribers.find(
      (subscriber) => subscriber.id === firstSubscriber.id,
    );

    assert.equal(unsubscribed?.status, 'unsubscribed');
    assert.ok(unsubscribed?.unsubscribedAt);
    assert.equal(hostedChannel?.subscriberCount, 1);
    assert.equal(emailChannel?.subscriberCount, 1);
  });

  test('computes project setup readiness from onboarding updates', () => {
    let { state } = createTestState();

    state = updateProjectSetup(state, {
      repoConnected: true,
      deployConfigured: true,
      hostedConfigured: true,
      reviewReady: true,
      publishReady: true,
    });

    assert.deepEqual(state.project.projectSetup, {
      repoConnected: true,
      deployConfigured: true,
      hostedConfigured: true,
      reviewReady: true,
      publishReady: true,
    });
  });

  test('updates repository and deploy settings for onboarding flows', () => {
    const { state } = createTestState();

    const withRepository = updateRepositoryConnection(state, {
      provider: 'github',
      owner: 'acme',
      name: 'platform',
      branch: 'trunk',
    });
    const withDeploy = updateProjectEnvironment(withRepository, {
      provider: 'render',
      name: 'Production',
    });

    assert.equal(withDeploy.project.repository.provider, 'github');
    assert.equal(withDeploy.project.repository.owner, 'acme');
    assert.equal(withDeploy.project.repository.name, 'platform');
    assert.equal(withDeploy.project.repository.branch, 'trunk');
    assert.equal(withDeploy.project.repository.status, 'connected');
    assert.equal(withDeploy.project.projectSetup.repoConnected, true);
    assert.equal(withDeploy.project.environments[0]?.provider, 'render');
    assert.equal(withDeploy.project.environments[0]?.name, 'Production');
    assert.equal(withDeploy.project.projectSetup.deployConfigured, true);
  });

  test('updates viewer identity and role for attributable sessions', () => {
    const { state } = createTestState();

    const updated = updateViewerSession(state, {
      name: 'Avery Product',
      email: 'avery@acme.test',
      authSubject: 'demo:avery@acme.test',
      role: 'publisher',
    });

    assert.equal(updated.viewer.user.name, 'Avery Product');
    assert.equal(updated.viewer.user.email, 'avery@acme.test');
    assert.equal(updated.viewer.user.authSubject, 'demo:avery@acme.test');
    assert.equal(updated.viewer.membership.role, 'publisher');
    assert.ok(updated.viewer.user.lastSeenAt);
    assert.equal(updated.project.workspaceMembers[0]?.email, 'avery@acme.test');
    assert.equal(updated.project.workspaceMembers[0]?.role, 'publisher');
    assert.equal(updated.project.workspaceMembers[0]?.status, 'active');
  });

  test('invites workspace members and updates their roles', () => {
    const { state } = createTestState();
    const invited = inviteWorkspaceMember(state, {
      name: 'Taylor Launch',
      email: 'taylor@acme.test',
      role: 'editor',
    });

    assert.equal(invited.project.workspaceMembers.length, 2);
    assert.equal(
      invited.project.workspaceMembers[0]?.email,
      'taylor@acme.test',
    );
    assert.equal(invited.project.workspaceMembers[0]?.status, 'invited');

    const invitedMemberId = invited.project.workspaceMembers[0]?.id;
    assert.ok(invitedMemberId);

    const updatedRole = updateWorkspaceMemberRole(
      invited,
      invitedMemberId,
      'publisher',
    );

    assert.equal(updatedRole.project.workspaceMembers[0]?.role, 'publisher');
  });

  test('tracks GitHub App onboarding across provider changes', () => {
    let { state } = createTestState();

    state = updateRepositoryConnection(state, {
      provider: 'github',
    });

    assert.equal(state.project.githubApp.status, 'ready-to-install');
    assert.equal(state.project.githubApp.webhookStatus, 'missing');

    state = updateGitHubAppOnboarding(state, {
      status: 'installed',
      accountLogin: 'acme-inc',
      accountType: 'organization',
      installationId: '123456',
      repositorySelection: 'selected',
      selectedRepositories: ['acme/app', 'acme/docs', 'acme/app'],
      webhookStatus: 'ready',
      installedAt: '2026-03-08T16:00:00.000Z',
      lastSyncedAt: '2026-03-08T16:15:00.000Z',
    });

    assert.equal(state.project.githubApp.status, 'installed');
    assert.equal(state.project.githubApp.accountLogin, 'acme-inc');
    assert.equal(state.project.githubApp.accountType, 'organization');
    assert.equal(state.project.githubApp.installationId, '123456');
    assert.deepEqual(state.project.githubApp.selectedRepositories, [
      'acme/app',
      'acme/docs',
    ]);
    assert.equal(state.project.githubApp.webhookStatus, 'ready');

    state = updateRepositoryConnection(state, {
      provider: 'gitlab',
    });

    assert.equal(state.project.githubApp.status, 'not-configured');
    assert.equal(state.project.githubApp.webhookStatus, 'unknown');
    assert.deepEqual(state.project.githubApp.selectedRepositories, []);
  });

  test('prepares and completes a GitHub App install lifecycle', () => {
    const { state } = createTestState();
    const githubState = updateRepositoryConnection(state, {
      provider: 'github',
      owner: 'acme',
      name: 'platform',
      branch: 'main',
    });
    const prepared = prepareGitHubAppInstall(githubState, {
      startedAt: '2026-03-08T22:30:00.000Z',
    });
    const callbackState = prepared.project.githubApp.callbackState;
    assert.ok(callbackState);
    assert.equal(prepared.project.githubApp.status, 'installing');
    assert.ok(
      prepared.project.githubApp.installUrl?.includes(
        `state=${encodeURIComponent(callbackState)}`,
      ),
    );

    const completed = completeGitHubAppInstall(prepared, {
      callbackState,
      installationId: '123456',
      accountLogin: 'acme',
      accountType: 'organization',
      completedAt: '2026-03-08T22:35:00.000Z',
    });

    assert.equal(completed.project.githubApp.status, 'installed');
    assert.equal(completed.project.githubApp.installationId, '123456');
    assert.equal(completed.project.githubApp.accountLogin, 'acme');
    assert.equal(completed.project.githubApp.webhookStatus, 'ready');
    assert.equal(completed.project.githubApp.callbackState, undefined);
    assert.equal(completed.project.githubApp.lastError, undefined);
  });

  test('updates channel destinations for onboarding flows', () => {
    const { state } = createTestState();

    const nextState = updateProjectChannelSettings(state, {
      id: 'channel_slack',
      destinationLabel: '#product-updates',
    });

    const slackChannel = nextState.project.channels.find(
      (channel) => channel.id === 'channel_slack',
    );
    assert.equal(slackChannel?.destinationLabel, '#product-updates');
    assert.equal(slackChannel?.status, 'attention');
  });

  test('stores secure channel credential metadata without exposing the secret', () => {
    const { state } = createTestState();

    const nextState = updateProjectChannelCredential(
      updateProjectChannelSettings(state, {
        id: 'channel_slack',
        destinationLabel: '#product-updates',
      }),
      {
        id: 'channel_slack',
        secretValue: 'encrypted-value',
        credentialLabel: 'Slack webhook configured',
        endpointHint: 'hooks.slack.com/.../ABC123',
        updatedAt: '2026-03-09T10:00:00.000Z',
        updatedBy: 'Bikram',
      },
    );

    const slackChannel = nextState.project.channels.find(
      (channel) => channel.id === 'channel_slack',
    );
    assert.equal(slackChannel?.credentialStatus, 'configured');
    assert.equal(slackChannel?.credentialLabel, 'Slack webhook configured');
    assert.equal(
      slackChannel?.credentialEndpointHint,
      'hooks.slack.com/.../ABC123',
    );
    assert.equal(slackChannel?.credentialUpdatedBy, 'Bikram');
    assert.equal(slackChannel?.status, 'draft');
  });

  test('includes operational metadata in generated snapshots', () => {
    const { state } = createTestState();
    state.metadata.lastPublishAt = '2026-03-09T08:00:00.000Z';
    state.metadata.lastGitHubSyncAt = '2026-03-09T08:15:00.000Z';
    state.metadata.lastGitHubSyncHeadSha = 'head_789';

    const snapshot = createCloudSnapshot(state);

    assert.deepEqual(snapshot.metadata, state.metadata);
  });

  test('aggregates analytics for subscriptions and deliveries', () => {
    let { state } = createTestState();
    state = subscribeToProject(state, 'team@acme.test');
    state = createGeneratedDraft(state);
    const latestDraft = state.project.drafts[0];
    assert.ok(latestDraft);
    state = approveDraft(state, latestDraft.id);
    state = publishChannel(state, 'channel_email', '2026-03-08T22:00:00.000Z');

    const analytics = summarizeAnalytics(state);
    assert.equal(analytics.followSubmits, 1);
    assert.equal(analytics.subscriptions, 1);
    assert.equal(analytics.channelPublishes, 1);
    assert.equal(analytics.deliverySuccesses, 1);
  });

  test('queues and processes GitHub webhook jobs idempotently', () => {
    let { state } = createTestState();

    state = queueGitHubWebhookDelivery(state, {
      deliveryId: 'delivery_1',
      event: 'push',
      repository: 'acme/platform',
      ref: 'refs/heads/main',
      signatureStatus: 'verified',
      receivedAt: '2026-03-08T17:00:00.000Z',
    });

    assert.equal(state.webhookDeliveries.length, 1);
    assert.equal(state.jobs.length, 2);
    assert.equal(state.webhookDeliveries[0]?.status, 'queued');

    const duplicateState = queueGitHubWebhookDelivery(state, {
      deliveryId: 'delivery_1',
      event: 'push',
    });
    assert.equal(duplicateState.webhookDeliveries.length, 1);
    assert.equal(duplicateState.jobs.length, 2);

    state = runQueuedJobs(state, '2026-03-08T17:05:00.000Z');

    assert.equal(state.webhookDeliveries[0]?.status, 'processed');
    assert.equal(
      state.jobs.every((job) => job.status === 'completed'),
      true,
    );
    assert.equal(state.project.drafts.length >= 1, true);
  });
});

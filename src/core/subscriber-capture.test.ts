import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createCloudProject } from './cloud';
import {
  seedCloudStateFromFeed,
  subscribeToProject,
  updateHostedPageSettings,
} from './cloud-store';
import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import { buildHostedSurfaceModel } from './output';
import type { DiscoFeed, RepoCommitRecord } from './types';

const commits: RepoCommitRecord[] = [
  {
    hash: 'subscriber123456',
    subject: 'feat: launch subscriber capture',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T16:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
];

function createSubscriberCaptureState() {
  const config = mergeConfig({
    productName: 'Acme',
    repoPath: '../acme',
    outputs: {
      hostedPage: {
        subdomain: 'acme',
        content: {
          follow: {
            label: 'Follow Acme updates',
            text: 'Join the changelog list.',
            confirmationMode: 'none',
            emailDigestDefault: true,
            placeholder: 'team@acme.test',
          },
        },
      },
      notifications: {
        emailDigest: true,
      },
    },
    deploy: {
      provider: 'none',
      mode: 'git-only',
    },
  });

  const feed: DiscoFeed = {
    project: {
      name: 'Acme',
      slug: 'acme',
      targetRepo: '../acme',
      generatedAt: '2026-03-08T16:05:00.000Z',
      publishedAt: '2026-03-08T16:10:00.000Z',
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
    entries: bundleCommits(commits, config),
  };

  const project = createCloudProject(feed, undefined, config);
  const state = seedCloudStateFromFeed(feed, project);

  return { config, feed, project, state };
}

describe('subscriber capture flow', () => {
  test('persists hosted-page subscriber capture settings in cloud state and keeps per-channel publish metadata intact', () => {
    const { state } = createSubscriberCaptureState();
    const initialHosted = state.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const initialEmail = state.project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );

    assert.ok(initialHosted);
    assert.ok(initialEmail);

    const configured = updateHostedPageSettings(state, {
      content: {
        follow: {
          enabled: true,
          confirmationMode: 'email',
          emailDigestDefault: false,
          placeholder: 'release-notes@acme.test',
          label: 'Follow release notes',
          text: 'Confirm your email before we send digests.',
        },
      },
    });
    const hostedChannel = configured.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const emailChannel = configured.project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );

    assert.equal(hostedChannel?.contentOverrides?.follow?.enabled, true);
    assert.equal(
      hostedChannel?.contentOverrides?.follow?.confirmationMode,
      'email',
    );
    assert.equal(
      hostedChannel?.contentOverrides?.follow?.emailDigestDefault,
      false,
    );
    assert.equal(
      hostedChannel?.contentOverrides?.follow?.placeholder,
      'release-notes@acme.test',
    );
    assert.equal(hostedChannel?.publishStatus, initialHosted.publishStatus);
    assert.equal(emailChannel?.publishStatus, initialEmail.publishStatus);

    const subscribed = subscribeToProject(configured, 'team@acme.test');
    const pendingSubscriber = subscribed.project.subscribers[0];
    const subscribedHosted = subscribed.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const subscribedEmail = subscribed.project.channels.find(
      (channel) => channel.kind === 'email-digest',
    );

    assert.equal(pendingSubscriber?.status, 'pending_confirmation');
    assert.equal(pendingSubscriber?.deliveryPreferences?.emailDigest, false);
    assert.equal(subscribedHosted?.subscriberCount, 0);
    assert.equal(subscribedEmail?.subscriberCount, 0);
  });

  test('projects subscriber capture settings into the hosted surface model without changing the public feed schema', () => {
    const { config, feed, state } = createSubscriberCaptureState();
    const configured = updateHostedPageSettings(state, {
      content: {
        follow: {
          enabled: false,
          confirmationMode: 'email',
          emailDigestDefault: false,
          placeholder: 'follow@acme.test',
          label: 'Follow product updates',
          text: 'Subscriber capture is paused while we refresh the list.',
        },
      },
    });
    const hostedChannel = configured.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const surface = buildHostedSurfaceModel(feed, config, hostedChannel);

    assert.equal(surface.content.follow.enabled, false);
    assert.equal(surface.content.follow.confirmationMode, 'email');
    assert.equal(surface.content.follow.emailDigestDefault, false);
    assert.equal(surface.content.follow.placeholder, 'follow@acme.test');
    assert.equal(surface.content.follow.label, 'Follow product updates');
    assert.equal(
      surface.content.follow.text,
      'Subscriber capture is paused while we refresh the list.',
    );
    assert.equal(
      'follow' in (feed.project as unknown as Record<string, unknown>),
      false,
    );
    assert.equal(
      'follow' in (feed.entries[0] as unknown as Record<string, unknown>),
      false,
    );
  });
});

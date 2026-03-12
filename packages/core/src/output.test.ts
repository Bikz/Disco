import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import {
  buildDiscordWebhookBody,
  buildSlackWebhookBody,
  buildWidgetSurfaceModel,
  resolveWebhookFormat,
} from './output';
import type { DiscoFeed } from './types';

const feed: DiscoFeed = {
  project: {
    name: 'Acme',
    slug: 'acme',
    targetRepo: '../acme',
    generatedAt: '2026-03-08T12:00:00.000Z',
    publishedAt: '2026-03-08T12:30:00.000Z',
    siteUrl: 'https://updates.acme.test',
    sourceOfTruth: 'git',
    reviewMode: 'app-writeback',
  },
  overview: {
    entries: 2,
    commitsConsidered: 4,
    customerVisibleCommits: 2,
    shippingIntensity: 'steady',
    mode: 'deploy',
    shippedAccuracy: 'deploy-correlated',
  },
  entries: [
    {
      id: 'entry_1',
      title: 'Improved search speed',
      summary: 'Search now responds faster across larger workspaces.',
      shippedAt: '2026-03-08T12:00:00.000Z',
      kind: 'Performance',
      themes: ['Search'],
      highlights: [],
      sources: [],
      dayTitle: 'Search feels faster',
      dayDescription: 'Customers now get faster results on larger workspaces.',
    },
    {
      id: 'entry_2',
      title: 'Smarter empty states',
      summary: 'Empty states now point customers to the next useful step.',
      shippedAt: '2026-03-08T13:00:00.000Z',
      kind: 'Improvement',
      themes: ['Onboarding'],
      highlights: [],
      sources: [],
    },
  ],
};

describe('output', () => {
  test('builds a compact widget model from the published feed', () => {
    const widget = buildWidgetSurfaceModel(feed);

    assert.equal(widget.project, 'Acme');
    assert.equal(widget.count, 2);
    assert.equal(widget.latest[0]?.id, 'entry_1');
    assert.equal(widget.latest[0]?.summary, feed.entries[0]?.summary);
  });

  test('infers slack and discord webhook formats and payloads', () => {
    const slackConfig = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      webhookUrl: 'https://hooks.slack.com/services/T000/B000/XXX',
    });
    const discordConfig = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      webhookUrl: 'https://discord.com/api/webhooks/123/456',
      webhookFormat: 'discord',
    });

    assert.equal(resolveWebhookFormat(slackConfig), 'slack');
    assert.equal(resolveWebhookFormat(discordConfig), 'discord');
    assert.match(
      buildSlackWebhookBody(feed, slackConfig).text,
      /Acme changelog update/,
    );
    assert.match(
      buildDiscordWebhookBody(feed, discordConfig).content,
      /Search feels faster/,
    );
  });
});

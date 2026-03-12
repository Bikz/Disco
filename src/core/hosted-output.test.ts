import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import { buildHostedSurfaceModel } from './hosted-output';
import type { DiscoFeed, ProjectOutputChannel } from './types';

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
    entries: 1,
    commitsConsidered: 1,
    customerVisibleCommits: 1,
    shippingIntensity: 'quiet',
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
    },
  ],
};

describe('output', () => {
  test('applies hosted-page config branding and hero overrides', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      outputs: {
        hostedPage: {
          subdomain: 'acme-updates',
          customDomain: 'updates.acme.test',
          hero: {
            eyebrow: 'Release notes',
            title: 'Acme releases',
            summary: 'Everything customers should know after deploy.',
          },
          branding: {
            logoUrl: 'https://cdn.acme.test/logo.png',
            logoAlt: 'Acme mark',
            wordmark: 'Acme Cloud',
            nameTreatment: 'logo-lockup',
          },
          theme: {
            accentTone: 'peach',
            surfaceTone: 'ink',
            density: 'compact',
          },
          content: {
            aboutTitle: 'About Acme',
            aboutBody: 'Acme ships reviewed product updates every week.',
            featuredLinks: [
              {
                label: 'Product docs',
                url: 'https://docs.acme.test',
              },
            ],
            follow: {
              label: 'Follow Acme updates',
              url: 'https://updates.acme.test/follow',
              text: 'Subscribe for release updates.',
            },
          },
        },
      },
    });

    const channel: ProjectOutputChannel = {
      id: 'channel_hosted',
      kind: 'hosted-page',
      label: 'Hosted changelog',
      status: 'live',
      publishStatus: 'published',
      destinationLabel: 'Customer changelog',
      publishedUrl: 'https://updates.acme.test',
      lastPublishedAt: '2026-03-08T12:31:00.000Z',
      domainStatus: 'verified',
      subscriberCount: 42,
      heroOverrides: {
        title: 'What shipped in Acme',
      },
      themeOverrides: {
        accentTone: 'rose',
      },
      contentOverrides: {
        aboutTitle: 'Inside Acme',
      },
    };

    const surface = buildHostedSurfaceModel(feed, config, channel);

    assert.equal(surface.hero.eyebrow, 'Release notes');
    assert.equal(surface.hero.title, 'What shipped in Acme');
    assert.equal(
      surface.hero.summary,
      'Everything customers should know after deploy.',
    );
    assert.equal(surface.hero.wordmark, 'Acme Cloud');
    assert.equal(surface.hero.nameTreatment, 'logo-lockup');
    assert.equal(surface.publishing.status, 'published');
    assert.equal(surface.publishing.destinationLabel, 'Customer changelog');
    assert.equal(surface.publishing.customDomain, 'updates.acme.test');
    assert.equal(surface.publishing.domainStatus, 'verified');
    assert.equal(surface.publishing.subdomain, 'acme-updates');
    assert.equal(surface.theme.accentTone, 'rose');
    assert.equal(surface.theme.surfaceTone, 'ink');
    assert.equal(surface.theme.density, 'compact');
    assert.equal(surface.content.aboutTitle, 'Inside Acme');
    assert.equal(
      surface.content.aboutBody,
      'Acme ships reviewed product updates every week.',
    );
    assert.equal(surface.content.featuredLinks[0]?.label, 'Product docs');
    assert.equal(surface.content.follow.label, 'Follow Acme updates');
    assert.equal(surface.content.follow.subscriberCount, 42);
    assert.equal(surface.content.follow.subscriberLabel, '42 subscribers');
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';

import type { CloudSnapshot } from '../core/cloud-store';
import type { ApprovedEntriesDocument, DiscoFeed } from '../core/types';
import {
  buildPublishedArtifactBodies,
  buildWidgetLoaderScript,
} from './public-artifacts';

test('buildWidgetLoaderScript matches the published widget payload shape without innerHTML injection', () => {
  const script = buildWidgetLoaderScript('https://disco.example');

  assert.match(script, /payload\.project\+' updates'/);
  assert.match(script, /payload\.latest\?\.\[0\]\?\.summary/);
  assert.doesNotMatch(script, /innerHTML/);
});

test('buildPublishedArtifactBodies pins public artifacts to approved changelog entries', () => {
  const feed: DiscoFeed = {
    project: {
      name: 'Acme',
      slug: 'platform',
      targetRepo: 'acme/platform',
      generatedAt: '2026-03-09T12:00:00.000Z',
      sourceOfTruth: 'git',
      reviewMode: 'dashboard-canonical',
    },
    overview: {
      entries: 2,
      commitsConsidered: 2,
      customerVisibleCommits: 2,
      shippingIntensity: 'steady',
      shippedAccuracy: 'deploy-correlated',
    },
    entries: [
      {
        id: 'draft-only',
        title: 'Unreviewed draft',
        summary: 'Should not be served publicly.',
        shippedAt: '2026-03-09T11:00:00.000Z',
        kind: 'Improvement',
        themes: [],
        highlights: [],
        sources: [],
      },
    ],
  };
  const approvedEntries: ApprovedEntriesDocument = {
    version: 1,
    updatedAt: '2026-03-09T12:30:00.000Z',
    project: {
      name: 'Acme',
      slug: 'platform',
      targetRepo: 'acme/platform',
    },
    entries: [
      {
        id: 'published-1',
        projectSlug: 'platform',
        projectName: 'Acme',
        approvedAt: '2026-03-09T12:30:00.000Z',
        approvedFromDraftId: 'draft_1',
        title: 'Reviewed change',
        summary: 'Only approved changes should be published.',
        shippedAt: '2026-03-09T10:00:00.000Z',
        kind: 'Improvement',
        themes: ['public'],
        highlights: [],
        dayTitle: 'Today',
        dayDescription: 'Approved release notes',
        sources: [
          {
            hash: 'abcdef1234567890',
            subject: 'feat: reviewed change',
            committedAt: '2026-03-09T09:30:00.000Z',
            type: 'feat',
            scope: null,
          },
        ],
      },
    ],
  };

  const artifacts = buildPublishedArtifactBodies(
    {
      feed,
      approvedEntries,
      viewer: {
        role: 'admin',
        user: {
          id: 'user_1',
          name: 'Avery',
          email: 'avery@acme.test',
        },
        workspace: {
          id: 'workspace_1',
          name: 'Acme',
          slug: 'acme',
          plan: 'growth',
        },
      },
      project: {
        id: 'project_1',
        name: 'Platform',
        slug: 'platform',
        workspace: {
          id: 'workspace_1',
          name: 'Acme',
          slug: 'acme',
          plan: 'growth',
        },
        workspaceMembers: [],
        repository: {
          provider: 'github',
          owner: 'acme',
          name: 'platform',
          branch: 'main',
          repositoryUrl: 'https://github.com/acme/platform',
          connectionStatus: 'connected',
        },
        githubApp: {
          status: 'installed',
          accountLogin: 'acme',
          accountType: 'organization',
          repositorySelection: 'selected',
          webhookStatus: 'ready',
        },
        environments: [],
        channels: [],
        projectSetup: {
          repoConnected: true,
          deployConfigured: true,
          hostedConfigured: true,
          reviewReady: true,
          publishReady: true,
        },
        drafts: [],
        publishedEntries: [],
        subscribers: [],
        reviewQueue: [],
        overrideRules: [],
      },
      webhookDeliveries: [],
      jobs: [],
      metadata: {
        stateVersion: 1,
      },
    } as unknown as CloudSnapshot,
    'https://disco.example',
  );

  assert.match(artifacts.feed.body, /Reviewed change/);
  assert.doesNotMatch(artifacts.feed.body, /Unreviewed draft/);
  assert.match(artifacts.page.body, /Reviewed change/);
  assert.doesNotMatch(artifacts.page.body, /Unreviewed draft/);
  assert.match(artifacts.widget.body, /Reviewed change/);
});

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { CloudSnapshot } from '../core/cloud-store';
import type { ApprovedEntriesDocument, DiscoFeed } from '../core/types';
import {
  buildPublishedFeed,
  hasValidInternalWorkerSecret,
  resolveScopedProjectAccess,
} from './api-security';

describe('api-security', () => {
  test('builds public feeds from approved entries instead of live snapshot feed', () => {
    const currentFeed: DiscoFeed = {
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
          title: 'Unreviewed update',
          summary: 'This should not leak publicly.',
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
          title: 'Reviewed update',
          summary: 'Only approved changelog content is public.',
          shippedAt: '2026-03-09T10:00:00.000Z',
          kind: 'Improvement',
          themes: ['public'],
          highlights: [],
          dayTitle: 'Today',
          dayDescription: 'Published changes',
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

    const feed = buildPublishedFeed({
      feed: currentFeed,
      approvedEntries,
    } as CloudSnapshot);

    assert.equal(feed.entries.length, 1);
    assert.equal(feed.entries[0]?.id, 'published-1');
    assert.equal(feed.entries[0]?.title, 'Reviewed update');
    assert.equal(feed.project.publishedAt, '2026-03-09T12:30:00.000Z');
  });

  test('rejects cross-workspace access attempts', () => {
    assert.throws(
      () =>
        resolveScopedProjectAccess(
          {
            workspaceSlug: 'acme',
            projectSlug: 'platform',
          },
          'other-workspace',
          'platform',
        ),
      /cannot access that workspace/u,
    );
  });

  test('accepts valid internal worker secrets from header or bearer auth', () => {
    const headerRequest = new Request('https://disco.test/api/internal/jobs', {
      headers: {
        'x-disco-internal-secret': 'secret',
      },
    });
    const bearerRequest = new Request('https://disco.test/api/internal/jobs', {
      headers: {
        authorization: 'Bearer secret',
      },
    });

    assert.equal(hasValidInternalWorkerSecret(headerRequest, 'secret'), true);
    assert.equal(hasValidInternalWorkerSecret(bearerRequest, 'secret'), true);
    assert.equal(hasValidInternalWorkerSecret(headerRequest, 'wrong'), false);
  });
});

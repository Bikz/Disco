import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  buildDiscologsUrls,
  createDiscologsClient,
  DiscologsClientError,
  type DiscologsFetch,
} from './index';

describe('@discologs/js client', () => {
  test('builds hosted artifact URLs from a project reference', () => {
    assert.deepEqual(
      buildDiscologsUrls({
        baseUrl: 'https://discologs.example/',
        project: 'acme/platform',
      }),
      {
        feedUrl: 'https://discologs.example/public/acme/platform/feed.json',
        widgetUrl: 'https://discologs.example/public/acme/platform/widget.json',
      },
    );
  });

  test('fetches feed, widget, and latest entries', async () => {
    const feed = {
      project: {
        name: 'Platform',
        slug: 'platform',
        targetRepo: '.',
        generatedAt: '2026-05-21T12:00:00.000Z',
        sourceOfTruth: 'git',
        reviewMode: 'app-writeback',
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'steady',
        shippedAccuracy: 'git-inferred',
      },
      entries: [
        {
          id: 'entry_1',
          title: 'Faster search',
          summary: 'Search now responds faster.',
          shippedAt: '2026-05-21T12:00:00.000Z',
          kind: 'Performance',
          themes: ['Search'],
          highlights: [],
          sources: [],
        },
      ],
    };
    const widget = {
      project: 'Platform',
      count: 1,
      latest: [
        {
          id: 'entry_1',
          title: 'Faster search',
          summary: 'Search now responds faster.',
          shippedAt: '2026-05-21T12:00:00.000Z',
          kind: 'Performance',
        },
      ],
    };
    const fetchImpl: DiscologsFetch = async (url) =>
      new Response(
        JSON.stringify(String(url).includes('widget') ? widget : feed),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      );

    const client = createDiscologsClient({
      baseUrl: 'https://discologs.example',
      project: 'acme/platform',
      fetchImpl,
    });

    assert.equal((await client.getFeed()).project.name, 'Platform');
    assert.equal((await client.getWidget()).count, 1);
    assert.equal((await client.getWidget({ limit: 1 })).latest.length, 1);
    assert.equal(
      (await client.getLatestEntries({ limit: 1 }))[0]?.id,
      'entry_1',
    );
  });

  test('reports fetch and configuration failures with artifact context', async () => {
    const fetchImpl: DiscologsFetch = async () =>
      new Response('', { status: 404 });
    const client = createDiscologsClient({
      feedUrl: '/feed.json',
      widgetUrl: '/widget.json',
      fetchImpl,
    });

    await assert.rejects(() => client.getFeed(), {
      name: 'DiscologsClientError',
      status: 404,
      url: '/feed.json',
    });
    assert.throws(
      () => buildDiscologsUrls({ project: 'not-a-project' }),
      DiscologsClientError,
    );
  });
});

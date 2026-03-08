import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { resolveDiscoCloudRuntime } from './convex-runtime';

describe('convex runtime', () => {
  test('falls back to the local API when no Convex url is configured', () => {
    const runtime = resolveDiscoCloudRuntime({});

    assert.equal(runtime.mode, 'local-api');
    assert.equal(runtime.configured, false);
    assert.equal(runtime.authStrategy, 'none');
    assert.equal(runtime.label, 'Local API');
  });

  test('marks Convex as ready when a deployment url is present', () => {
    const runtime = resolveDiscoCloudRuntime({
      VITE_CONVEX_URL: 'https://steady-otter-123.convex.cloud',
    });

    assert.equal(runtime.mode, 'convex-ready');
    assert.equal(runtime.configured, true);
    assert.equal(runtime.authStrategy, 'convex');
    assert.equal(runtime.convexUrl, 'https://steady-otter-123.convex.cloud');
  });
});

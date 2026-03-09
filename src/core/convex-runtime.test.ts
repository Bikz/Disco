import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { resolveDiscoCloudRuntime } from './convex-runtime';

describe('convex runtime', () => {
  test('falls back to the local API when no Convex url is configured', () => {
    const runtime = resolveDiscoCloudRuntime({});

    assert.equal(runtime.mode, 'local-api');
    assert.equal(runtime.configured, false);
    assert.equal(runtime.authStrategy, 'none');
    assert.equal(runtime.authMode, 'demo-fallback');
    assert.equal(runtime.label, 'Local API');
  });

  test('treats an api-only runtime as hosted-ready without local demo storage', () => {
    const runtime = resolveDiscoCloudRuntime({
      VITE_DISCO_API_URL: 'https://api.disco.test',
    });

    assert.equal(runtime.mode, 'local-api');
    assert.equal(runtime.configured, true);
    assert.equal(runtime.label, 'Hosted API');
    assert.equal(runtime.apiUrl, 'https://api.disco.test');
  });

  test('marks Convex as ready when a deployment url is present', () => {
    const runtime = resolveDiscoCloudRuntime({
      VITE_CONVEX_URL: 'https://steady-otter-123.convex.cloud',
    });

    assert.equal(runtime.mode, 'convex-ready');
    assert.equal(runtime.configured, true);
    assert.equal(runtime.authStrategy, 'convex');
    assert.equal(runtime.authMode, 'demo-fallback');
    assert.equal(runtime.convexUrl, 'https://steady-otter-123.convex.cloud');
  });

  test('supports optional hosted auth when a sign-in url is configured', () => {
    const runtime = resolveDiscoCloudRuntime({
      VITE_CONVEX_URL: 'https://steady-otter-123.convex.cloud',
      VITE_DISCO_AUTH_SIGN_IN_URL: 'https://auth.disco.test/sign-in',
      VITE_DISCO_AUTH_SIGN_OUT_URL: 'https://auth.disco.test/sign-out',
    });

    assert.equal(runtime.authMode, 'hosted-optional');
    assert.equal(runtime.signInUrl, 'https://auth.disco.test/sign-in');
    assert.equal(runtime.signOutUrl, 'https://auth.disco.test/sign-out');
  });

  test('supports required hosted auth for production runtime gating', () => {
    const runtime = resolveDiscoCloudRuntime({
      VITE_CONVEX_URL: 'https://steady-otter-123.convex.cloud',
      VITE_DISCO_AUTH_MODE: 'required',
      VITE_DISCO_AUTH_SIGN_IN_URL: 'https://auth.disco.test/sign-in',
    });

    assert.equal(runtime.authMode, 'hosted-required');
    assert.equal(runtime.signInUrl, 'https://auth.disco.test/sign-in');
  });

  test('fails closed when production has no hosted backend configured', () => {
    const runtime = resolveDiscoCloudRuntime({
      NODE_ENV: 'production',
      PROD: true,
    });

    assert.equal(runtime.mode, 'production-misconfigured');
    assert.equal(runtime.configured, false);
    assert.equal(runtime.authMode, 'hosted-required');
    assert.equal(runtime.label, 'Production config required');
  });
});

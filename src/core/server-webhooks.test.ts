import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, test } from 'node:test';

import {
  hasGitHubWebhookDelivery,
  normalizeGitHubWebhookSignature,
  verifyGitHubWebhookSignature,
} from './server-webhooks';

describe('server-webhooks', () => {
  test('verifies GitHub webhook signatures when a secret exists', () => {
    const body = JSON.stringify({ zen: 'ship it' });
    const secret = 'super-secret';
    const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

    assert.equal(
      verifyGitHubWebhookSignature(body, signature, secret),
      'verified',
    );
    assert.equal(
      verifyGitHubWebhookSignature(body, 'sha256=deadbeef', secret),
      'invalid',
    );
  });

  test('skips signature verification when no secret is configured', () => {
    assert.equal(
      verifyGitHubWebhookSignature('{}', undefined, undefined),
      'skipped',
    );
  });

  test('normalizes GitHub signatures and can check delivery id presence', () => {
    assert.equal(
      normalizeGitHubWebhookSignature(' SHA256=ABC123 '),
      'sha256=abc123',
    );
    assert.equal(
      hasGitHubWebhookDelivery(['one', 'two', 'three'], 'two'),
      true,
    );
    assert.equal(hasGitHubWebhookDelivery(['one'], 'two'), false);
  });
});

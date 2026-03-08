import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { DEFAULT_CONFIG, mergeConfig, validateDiscoConfig } from './config';

describe('config', () => {
  test('merges nested config with defaults', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      review: {
        writebackStrategy: 'commit',
      },
      outputs: {
        notifications: {
          slack: true,
        },
      },
    });

    assert.equal(config.review?.mode, DEFAULT_CONFIG.review?.mode);
    assert.equal(config.review?.writebackStrategy, 'commit');
    assert.equal(config.outputs?.notifications?.slack, true);
    assert.equal(config.outputs?.embed?.widget, true);
  });

  test('validates incompatible review and deploy settings', () => {
    const errors = validateDiscoConfig(
      mergeConfig({
        productName: 'Acme',
        repoPath: '../acme',
        webhookUrl: 'https://hooks.slack.com/services/test',
        review: {
          mode: 'dashboard-canonical',
          writebackStrategy: 'pull-request',
        },
        deploy: {
          provider: 'vercel',
          mode: 'manual',
        },
      }),
    );

    assert.ok(errors.length > 0);
    assert.match(errors.join(' '), /pull-request/);
    assert.match(errors.join(' '), /deploy mode/);
  });
});

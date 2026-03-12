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
        hostedPage: {
          customDomain: 'updates.acme.test',
          hero: {
            title: 'Acme releases',
          },
          branding: {
            nameTreatment: 'wordmark',
            wordmark: 'Acme Cloud',
          },
        },
        notifications: {
          slack: true,
        },
      },
    });

    assert.equal(config.review?.mode, DEFAULT_CONFIG.review?.mode);
    assert.equal(config.review?.writebackStrategy, 'commit');
    assert.equal(config.outputs?.notifications?.slack, true);
    assert.equal(config.outputs?.embed?.widget, true);
    assert.equal(config.outputs?.hostedPage?.customDomain, 'updates.acme.test');
    assert.equal(config.outputs?.hostedPage?.hero?.title, 'Acme releases');
    assert.equal(config.outputs?.hostedPage?.hero?.eyebrow, 'Hosted changelog');
    assert.equal(config.outputs?.hostedPage?.branding?.wordmark, 'Acme Cloud');
    assert.equal(
      config.outputs?.hostedPage?.branding?.nameTreatment,
      'wordmark',
    );
    assert.equal(config.enrichment?.enabled, true);
    assert.equal(config.enrichment?.maxConcurrency, 5);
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

  test('validates vertex enrichment env requirements', () => {
    const previousProject = process.env.GOOGLE_CLOUD_PROJECT;
    const previousLocation = process.env.GOOGLE_CLOUD_LOCATION;
    delete process.env.GOOGLE_CLOUD_PROJECT;
    delete process.env.GOOGLE_CLOUD_LOCATION;

    const errors = validateDiscoConfig(
      mergeConfig({
        productName: 'Acme',
        repoPath: '../acme',
        enrichment: {
          provider: 'vertex',
        },
      }),
    );

    if (previousProject) {
      process.env.GOOGLE_CLOUD_PROJECT = previousProject;
    }
    if (previousLocation) {
      process.env.GOOGLE_CLOUD_LOCATION = previousLocation;
    }

    assert.match(errors.join(' '), /GOOGLE_CLOUD_PROJECT/);
  });
});

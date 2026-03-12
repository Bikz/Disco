import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

import { mergeConfig } from '../config';

import {
  detectProviderFromEnv,
  resolveEnrichmentProvider,
} from './provider-resolution';

const ORIGINAL_ENV = { ...process.env };

describe('enrichment provider resolution', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  test('uses explicit provider selection over env auto-detect', () => {
    process.env.OPENAI_API_KEY = 'openai-key';
    process.env.GOOGLE_GENERATIVE_AI_KEY = 'google-key';
    process.env.OPENROUTER_API_KEY = 'openrouter-key';

    const resolved = resolveEnrichmentProvider(
      mergeConfig({
        productName: 'Acme',
        repoPath: '../acme',
        enrichment: {
          provider: 'openrouter',
        },
      }),
    );

    assert.equal(resolved?.provider, 'openrouter');
    assert.equal(resolved?.model, 'openai/gpt-4.1-mini');
  });

  test('detects providers from env in the expected order', () => {
    process.env.OPENAI_API_KEY = 'openai-key';
    process.env.OPENROUTER_API_KEY = 'openrouter-key';
    assert.equal(detectProviderFromEnv(), 'openai');

    process.env.GOOGLE_GENERATIVE_AI_KEY = 'google-key';
    assert.equal(detectProviderFromEnv(), 'google-genai');

    process.env.GOOGLE_CLOUD_PROJECT = 'acme-prod';
    process.env.GOOGLE_CLOUD_LOCATION = 'us-central1';
    assert.equal(detectProviderFromEnv(), 'vertex');
  });

  test('returns null when enrichment is disabled', () => {
    process.env.OPENAI_API_KEY = 'openai-key';

    const resolved = resolveEnrichmentProvider(
      mergeConfig({
        productName: 'Acme',
        repoPath: '../acme',
        enrichment: {
          enabled: false,
        },
      }),
    );

    assert.equal(resolved, null);
  });

  test('returns null when no supported provider credentials exist', () => {
    delete process.env.GOOGLE_CLOUD_PROJECT;
    delete process.env.GOOGLE_CLOUD_LOCATION;
    delete process.env.GOOGLE_GENERATIVE_AI_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;

    const resolved = resolveEnrichmentProvider(
      mergeConfig({
        productName: 'Acme',
        repoPath: '../acme',
      }),
    );

    assert.equal(resolved, null);
  });
});

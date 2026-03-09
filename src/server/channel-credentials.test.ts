import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { DiscoConfig } from '../core/types';
import {
  applyChannelCredentialToConfig,
  decryptChannelCredential,
  encryptChannelCredential,
  summarizeChannelCredentialEndpoint,
  validateChannelCredential,
} from './channel-credentials';

describe('channel credentials', () => {
  test('encrypts and decrypts secure channel credentials', () => {
    const encrypted = encryptChannelCredential(
      'https://hooks.slack.com/services/T000/B000/secret-token',
      'test-secret',
    );

    assert.notEqual(
      encrypted,
      'https://hooks.slack.com/services/T000/B000/secret-token',
    );
    assert.equal(
      decryptChannelCredential(encrypted, 'test-secret'),
      'https://hooks.slack.com/services/T000/B000/secret-token',
    );
  });

  test('validates webhook credentials and applies them to runtime config', () => {
    const credential = validateChannelCredential(
      'slack',
      'https://hooks.slack.com/services/T000/B000/secret-token',
    );
    const baseConfig: Pick<
      DiscoConfig,
      'siteUrl' | 'webhookUrl' | 'webhookFormat'
    > = {
      siteUrl: 'https://disco.test',
    };
    const config = applyChannelCredentialToConfig(
      {
        channelId: 'channel_slack',
        kind: 'slack',
        credentialKind: 'webhook-url',
        secret: credential,
        updatedAt: '2026-03-09T10:00:00.000Z',
        endpointHint: summarizeChannelCredentialEndpoint('slack', credential),
      },
      baseConfig,
    );

    assert.equal(config.webhookFormat, 'slack');
    assert.equal(config.webhookUrl, credential);
  });
});

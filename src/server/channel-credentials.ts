import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

import type {
  ChannelCredentialKind,
  OutputChannelKind,
  ResolvedChannelCredential,
} from '../core/types';

const IV_BYTES = 12;

export function requiresSecureChannelCredential(kind: OutputChannelKind) {
  return kind === 'slack' || kind === 'discord' || kind === 'email-digest';
}

export function validateChannelCredential(
  kind: OutputChannelKind,
  secretValue: string,
) {
  const normalized = secretValue.trim();
  if (!normalized) {
    throw new Error('A secure delivery credential is required.');
  }

  if (kind === 'slack') {
    if (!/^https:\/\/hooks\.slack\.com\/services\/.+/iu.test(normalized)) {
      throw new Error('Slack credentials must use a Slack webhook URL.');
    }
    return normalized;
  }

  if (kind === 'discord') {
    if (
      !/^https:\/\/(?:discord(?:app)?\.com)\/api\/webhooks\/.+/iu.test(
        normalized,
      )
    ) {
      throw new Error('Discord credentials must use a Discord webhook URL.');
    }
    return normalized;
  }

  if (kind === 'email-digest') {
    if (normalized.length < 12) {
      throw new Error(
        'Email digest credentials must use a provider API key or token.',
      );
    }
    return normalized;
  }

  throw new Error('This channel does not accept a secure credential.');
}

export function resolveChannelCredentialKind(
  kind: Extract<OutputChannelKind, 'slack' | 'discord' | 'email-digest'>,
): ChannelCredentialKind {
  return kind === 'email-digest' ? 'provider-token' : 'webhook-url';
}

export function encryptChannelCredential(
  secretValue: string,
  secretKey: string,
) {
  const iv = randomBytes(IV_BYTES);
  const key = deriveKey(secretKey);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(secretValue, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return JSON.stringify({
    iv: iv.toString('base64url'),
    tag: tag.toString('base64url'),
    value: encrypted.toString('base64url'),
  });
}

export function decryptChannelCredential(
  encryptedValue: string,
  secretKey: string,
) {
  const payload = JSON.parse(encryptedValue) as {
    iv?: string;
    tag?: string;
    value?: string;
  };
  if (!payload.iv || !payload.tag || !payload.value) {
    throw new Error('Stored channel credentials are invalid.');
  }

  const decipher = createDecipheriv(
    'aes-256-gcm',
    deriveKey(secretKey),
    Buffer.from(payload.iv, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.value, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function summarizeChannelCredentialEndpoint(
  kind: Extract<OutputChannelKind, 'slack' | 'discord' | 'email-digest'>,
  secretValue: string,
) {
  if (kind === 'email-digest') {
    return `email-token-…${secretValue.slice(-6)}`;
  }

  const url = new URL(secretValue);
  const pathSegments = url.pathname.split('/').filter(Boolean);
  const lastSegment = pathSegments.at(-1) ?? 'configured';
  const tail = lastSegment.slice(-6);
  return kind === 'slack'
    ? `hooks.slack.com/.../${tail}`
    : `${url.hostname}/.../${tail}`;
}

export function buildChannelCredentialLabel(
  kind: Extract<OutputChannelKind, 'slack' | 'discord' | 'email-digest'>,
) {
  if (kind === 'slack') {
    return 'Slack webhook configured';
  }
  if (kind === 'discord') {
    return 'Discord webhook configured';
  }
  return 'Email provider token configured';
}

export function applyChannelCredentialToConfig<
  T extends {
    [key: string]: unknown;
    webhookUrl?: string;
    webhookFormat?: 'slack' | 'discord';
  },
>(
  credential: ResolvedChannelCredential | null,
  config: T,
): T & {
  webhookUrl?: string;
  webhookFormat?: 'slack' | 'discord';
} {
  if (!credential) {
    return config;
  }

  if (credential.kind === 'slack' || credential.kind === 'discord') {
    return {
      ...config,
      webhookUrl: credential.secret,
      webhookFormat: credential.kind,
    };
  }

  return config;
}

function deriveKey(secretKey: string) {
  return createHash('sha256').update(secretKey).digest();
}

import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { describe, test } from 'node:test';

import {
  clearGitHubInstallationTokenCache,
  createGitHubAppJwt,
  requestGitHubInstallationAccessToken,
  resolveGitHubServerAccessToken,
} from './server-github-app-auth';

describe('server-github-app-auth', () => {
  test.afterEach(() => {
    clearGitHubInstallationTokenCache();
  });

  test('creates a GitHub App JWT with the expected claims', () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const jwt = createGitHubAppJwt({
      appId: '123456',
      privateKeyPem: privateKey
        .export({ type: 'pkcs1', format: 'pem' })
        .toString(),
      now: new Date('2026-03-08T12:00:00.000Z'),
    });

    const [headerPart, payloadPart, signaturePart] = jwt.split('.');
    assert.ok(headerPart);
    assert.ok(payloadPart);
    assert.ok(signaturePart);

    const header = JSON.parse(
      Buffer.from(headerPart, 'base64url').toString('utf8'),
    ) as {
      alg: string;
      typ: string;
    };
    const payload = JSON.parse(
      Buffer.from(payloadPart, 'base64url').toString('utf8'),
    ) as {
      iss: string;
      iat: number;
      exp: number;
    };

    assert.equal(header.alg, 'RS256');
    assert.equal(header.typ, 'JWT');
    assert.equal(payload.iss, '123456');
    assert.equal(payload.exp - payload.iat, 10 * 60);
  });

  test('requests an installation token with a signed app jwt', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const privateKeyPem = privateKey
      .export({ type: 'pkcs1', format: 'pem' })
      .toString();
    const token = await requestGitHubInstallationAccessToken({
      installationId: '78910',
      appId: '123456',
      privateKeyPem,
      now: new Date('2026-03-08T12:00:00.000Z'),
      fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        assert.equal(
          url,
          'https://api.github.com/app/installations/78910/access_tokens',
        );
        assert.equal(init?.method, 'POST');
        const authHeader = init?.headers
          ? new Headers(init.headers).get('authorization')
          : null;
        assert.ok(authHeader?.startsWith('Bearer '));

        return new Response(
          JSON.stringify({
            token: 'installation-token',
            expires_at: '2026-03-08T13:00:00.000Z',
          }),
          { status: 201 },
        );
      }) as unknown as typeof fetch,
    });

    assert.equal(token.token, 'installation-token');
    assert.equal(token.expiresAt, '2026-03-08T13:00:00.000Z');
  });

  test('prefers installation tokens over the static fallback token', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const privateKeyPem = privateKey
      .export({ type: 'pkcs1', format: 'pem' })
      .toString()
      .replaceAll('\n', '\\n');

    const token = await resolveGitHubServerAccessToken({
      installationId: '78910',
      env: {
        DISCO_GITHUB_TOKEN: 'fallback-token',
        DISCO_GITHUB_APP_ID: '123456',
        DISCO_GITHUB_APP_PRIVATE_KEY: privateKeyPem,
      },
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            token: 'installation-token',
          }),
          { status: 201 },
        )) as unknown as typeof fetch,
      now: new Date('2026-03-08T12:00:00.000Z'),
    });

    assert.equal(token, 'installation-token');
  });

  test('reuses cached installation tokens until they are near expiry', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const privateKeyPem = privateKey
      .export({ type: 'pkcs1', format: 'pem' })
      .toString()
      .replaceAll('\n', '\\n');
    let fetchCalls = 0;

    const firstToken = await resolveGitHubServerAccessToken({
      installationId: '78910',
      env: {
        DISCO_GITHUB_APP_ID: '123456',
        DISCO_GITHUB_APP_PRIVATE_KEY: privateKeyPem,
      },
      fetchImpl: (async () => {
        fetchCalls += 1;
        return new Response(
          JSON.stringify({
            token: `installation-token-${fetchCalls}`,
            expires_at: '2026-03-08T13:00:00.000Z',
          }),
          { status: 201 },
        );
      }) as unknown as typeof fetch,
      now: new Date('2026-03-08T12:00:00.000Z'),
    });

    const secondToken = await resolveGitHubServerAccessToken({
      installationId: '78910',
      env: {
        DISCO_GITHUB_APP_ID: '123456',
        DISCO_GITHUB_APP_PRIVATE_KEY: privateKeyPem,
      },
      fetchImpl: (async () => {
        fetchCalls += 1;
        return new Response(
          JSON.stringify({
            token: `installation-token-${fetchCalls}`,
            expires_at: '2026-03-08T13:00:00.000Z',
          }),
          { status: 201 },
        );
      }) as unknown as typeof fetch,
      now: new Date('2026-03-08T12:30:00.000Z'),
    });

    assert.equal(firstToken, 'installation-token-1');
    assert.equal(secondToken, 'installation-token-1');
    assert.equal(fetchCalls, 1);
  });

  test('disables the static fallback token in production', async () => {
    await assert.rejects(
      () =>
        resolveGitHubServerAccessToken({
          env: {
            NODE_ENV: 'production',
            DISCO_GITHUB_TOKEN: 'fallback-token',
          },
        }),
      /fallback is disabled in production/u,
    );
  });
});

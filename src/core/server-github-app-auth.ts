import { createPrivateKey, sign } from 'node:crypto';

const INSTALLATION_TOKEN_REFRESH_BUFFER_MS = 2 * 60 * 1000;

interface CachedInstallationToken {
  token: string;
  expiresAt?: string;
}

const installationTokenCache = new Map<string, CachedInstallationToken>();

export async function requestGitHubInstallationAccessToken(input: {
  installationId: string;
  appId: string;
  privateKeyPem: string;
  fetchImpl?: typeof fetch;
  now?: Date;
}) {
  const fetchImpl = input.fetchImpl ?? fetch;
  const appJwt = createGitHubAppJwt({
    appId: input.appId,
    privateKeyPem: input.privateKeyPem,
    now: input.now,
  });
  const response = await fetchImpl(
    `https://api.github.com/app/installations/${encodeURIComponent(input.installationId)}/access_tokens`,
    {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${appJwt}`,
        'content-type': 'application/json',
        'user-agent': 'Disco Cloud',
      },
    },
  );

  if (!response.ok) {
    throw new Error(
      `GitHub installation token request failed with ${response.status}.`,
    );
  }

  const payload = (await response.json()) as {
    token?: string;
    expires_at?: string;
  };

  if (!payload.token) {
    throw new Error(
      'GitHub installation token response did not include a token.',
    );
  }

  return {
    token: payload.token,
    expiresAt: payload.expires_at,
  };
}

export async function resolveGitHubServerAccessToken(input: {
  installationId?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  now?: Date;
}) {
  const env = input.env ?? process.env;
  const appId = env.DISCO_GITHUB_APP_ID?.trim();
  const privateKeyPem = normalizeGitHubPrivateKey(
    env.DISCO_GITHUB_APP_PRIVATE_KEY,
  );
  const installationId = input.installationId?.trim();
  const now = input.now ?? new Date();

  if (installationId && appId && privateKeyPem) {
    const cachedToken = installationTokenCache.get(installationId);
    if (cachedToken && isInstallationTokenFresh(cachedToken, now)) {
      return cachedToken.token;
    }

    const token = await requestGitHubInstallationAccessToken({
      installationId,
      appId,
      privateKeyPem,
      fetchImpl: input.fetchImpl,
      now,
    });
    installationTokenCache.set(installationId, token);
    return token.token;
  }

  const fallbackToken = env.DISCO_GITHUB_TOKEN?.trim() || undefined;
  if (!fallbackToken) {
    return undefined;
  }

  if (isProductionNodeEnv(env.NODE_ENV)) {
    throw new Error(
      'DISCO_GITHUB_TOKEN fallback is disabled in production. Configure GitHub App installation credentials.',
    );
  }

  return fallbackToken;
}

export function clearGitHubInstallationTokenCache() {
  installationTokenCache.clear();
}

export function createGitHubAppJwt(input: {
  appId: string;
  privateKeyPem: string;
  now?: Date;
}) {
  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const header = encodeBase64Url(
    JSON.stringify({
      alg: 'RS256',
      typ: 'JWT',
    }),
  );
  const payload = encodeBase64Url(
    JSON.stringify({
      iat: nowSeconds - 60,
      exp: nowSeconds + 9 * 60,
      iss: input.appId,
    }),
  );
  const signerInput = `${header}.${payload}`;
  const signature = sign(
    'RSA-SHA256',
    Buffer.from(signerInput),
    createPrivateKey(input.privateKeyPem),
  );

  return `${signerInput}.${encodeBase64Url(signature)}`;
}

function normalizeGitHubPrivateKey(privateKey: string | undefined) {
  if (!privateKey) {
    return undefined;
  }

  return privateKey.includes('\\n')
    ? privateKey.replaceAll('\\n', '\n')
    : privateKey;
}

function isProductionNodeEnv(nodeEnv: string | undefined) {
  return (nodeEnv ?? '').trim().toLowerCase() === 'production';
}

function isInstallationTokenFresh(token: CachedInstallationToken, now: Date) {
  if (!token.expiresAt) {
    return true;
  }

  const expiresAt = Date.parse(token.expiresAt);
  if (Number.isNaN(expiresAt)) {
    return false;
  }

  return expiresAt - now.getTime() > INSTALLATION_TOKEN_REFRESH_BUFFER_MS;
}

function encodeBase64Url(input: string | Buffer) {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/u, '');
}

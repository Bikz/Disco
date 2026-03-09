export type DiscoCloudBackendMode = 'local-api' | 'convex-ready';
export type DiscoCloudAuthMode =
  | 'demo-fallback'
  | 'hosted-optional'
  | 'hosted-required';

export interface DiscoCloudRuntime {
  mode: DiscoCloudBackendMode;
  convexUrl?: string;
  apiUrl?: string;
  configured: boolean;
  authStrategy: 'convex' | 'none';
  authMode: DiscoCloudAuthMode;
  signInUrl?: string;
  signOutUrl?: string;
  label: string;
}

export function resolveDiscoCloudRuntime(
  env: Record<string, string | undefined>,
): DiscoCloudRuntime {
  const convexUrl = normalizeOptionalString(env.VITE_CONVEX_URL);
  const apiUrl = normalizeOptionalString(env.VITE_DISCO_API_URL);
  const signInUrl = normalizeOptionalString(env.VITE_DISCO_AUTH_SIGN_IN_URL);
  const signOutUrl = normalizeOptionalString(env.VITE_DISCO_AUTH_SIGN_OUT_URL);
  const hostedAuthMode = normalizeHostedAuthMode(
    env.VITE_DISCO_AUTH_MODE,
    signInUrl ?? (apiUrl ? `${apiUrl}/api/auth/github/start` : undefined),
  );

  if (!convexUrl) {
    return {
      mode: 'local-api',
      configured: false,
      apiUrl,
      authStrategy: 'none',
      authMode: 'demo-fallback',
      label: 'Local API',
      signInUrl:
        signInUrl ?? (apiUrl ? `${apiUrl}/api/auth/github/start` : undefined),
      signOutUrl,
    };
  }

  return {
    mode: 'convex-ready',
    convexUrl,
    apiUrl,
    configured: true,
    authStrategy: 'convex',
    authMode: hostedAuthMode,
    signInUrl:
      signInUrl ?? (apiUrl ? `${apiUrl}/api/auth/github/start` : undefined),
    signOutUrl,
    label: 'Convex ready',
  };
}

function normalizeHostedAuthMode(
  value: string | undefined,
  signInUrl?: string,
): DiscoCloudAuthMode {
  const normalized = normalizeOptionalString(value)?.toLowerCase();

  if (normalized === 'required') {
    return 'hosted-required';
  }

  if (normalized === 'optional' || signInUrl) {
    return 'hosted-optional';
  }

  return 'demo-fallback';
}

function normalizeOptionalString(value: string | undefined) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

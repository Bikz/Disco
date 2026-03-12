export type DiscoCloudBackendMode =
  | 'local-api'
  | 'convex-ready'
  | 'production-misconfigured';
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
  env: Record<string, string | boolean | undefined>,
): DiscoCloudRuntime {
  const convexUrl = normalizeOptionalString(env.VITE_CONVEX_URL);
  const apiUrl = normalizeOptionalString(env.VITE_DISCO_API_URL);
  const signInUrl = normalizeOptionalString(env.VITE_DISCO_AUTH_SIGN_IN_URL);
  const signOutUrl = normalizeOptionalString(env.VITE_DISCO_AUTH_SIGN_OUT_URL);
  const isProduction = env.PROD === true || env.NODE_ENV === 'production';
  const hostedAuthMode = normalizeHostedAuthMode(
    env.VITE_DISCO_AUTH_MODE,
    signInUrl ?? (apiUrl ? `${apiUrl}/api/auth/github/start` : undefined),
  );

  if (!convexUrl) {
    if (!apiUrl && isProduction) {
      return {
        mode: 'production-misconfigured',
        configured: false,
        authStrategy: 'none',
        authMode: 'hosted-required',
        label: 'Production config required',
        signInUrl,
        signOutUrl,
      };
    }

    return {
      mode: 'local-api',
      configured: Boolean(apiUrl),
      apiUrl,
      authStrategy: 'none',
      authMode: 'demo-fallback',
      label: apiUrl ? 'Hosted API' : 'Local API',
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
  value: string | boolean | undefined,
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

function normalizeOptionalString(value: string | boolean | undefined) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

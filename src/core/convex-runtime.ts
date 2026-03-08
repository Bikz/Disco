export type DiscoCloudBackendMode = 'local-api' | 'convex-ready';

export interface DiscoCloudRuntime {
  mode: DiscoCloudBackendMode;
  convexUrl?: string;
  configured: boolean;
  authStrategy: 'convex' | 'none';
  label: string;
}

export function resolveDiscoCloudRuntime(
  env: Record<string, string | undefined>,
): DiscoCloudRuntime {
  const convexUrl = normalizeOptionalString(env.VITE_CONVEX_URL);

  if (!convexUrl) {
    return {
      mode: 'local-api',
      configured: false,
      authStrategy: 'none',
      label: 'Local API',
    };
  }

  return {
    mode: 'convex-ready',
    convexUrl,
    configured: true,
    authStrategy: 'convex',
    label: 'Convex ready',
  };
}

function normalizeOptionalString(value: string | undefined) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

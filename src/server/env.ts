export interface DiscoServerEnv {
  baseUrl: string;
  convexUrl: string;
  sessionSecret: string;
  internalApiSecret?: string;
  githubOauthClientId: string;
  githubOauthClientSecret: string;
  githubOauthCallbackUrl: string;
  githubAppId?: string;
  githubAppPrivateKey?: string;
  githubWebhookSecret?: string;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  stripePriceIdStarter?: string;
  stripePriceIdGrowth?: string;
  stripePriceIdEnterprise?: string;
  channelCredentialsSecret?: string;
  hostedDomainTarget?: string;
  sentryDsn?: string;
  otelExporterOtlpEndpoint?: string;
  nodeEnv: string;
}

export function readDiscoServerEnv(
  env: NodeJS.ProcessEnv = process.env,
): DiscoServerEnv {
  return {
    baseUrl: requireEnv(env.DISCO_BASE_URL, 'DISCO_BASE_URL'),
    convexUrl: requireEnv(
      env.DISCO_CONVEX_URL ?? env.VITE_CONVEX_URL,
      'DISCO_CONVEX_URL',
    ),
    sessionSecret: requireEnv(env.DISCO_SESSION_SECRET, 'DISCO_SESSION_SECRET'),
    internalApiSecret: normalizeOptionalString(env.DISCO_INTERNAL_API_SECRET),
    githubOauthClientId: requireEnv(
      env.GITHUB_OAUTH_CLIENT_ID,
      'GITHUB_OAUTH_CLIENT_ID',
    ),
    githubOauthClientSecret: requireEnv(
      env.GITHUB_OAUTH_CLIENT_SECRET,
      'GITHUB_OAUTH_CLIENT_SECRET',
    ),
    githubOauthCallbackUrl: requireEnv(
      env.GITHUB_OAUTH_CALLBACK_URL,
      'GITHUB_OAUTH_CALLBACK_URL',
    ),
    githubAppId: normalizeOptionalString(env.DISCO_GITHUB_APP_ID),
    githubAppPrivateKey: normalizeOptionalString(
      env.DISCO_GITHUB_APP_PRIVATE_KEY,
    ),
    githubWebhookSecret: normalizeOptionalString(
      env.DISCO_GITHUB_WEBHOOK_SECRET,
    ),
    stripeSecretKey: normalizeOptionalString(env.STRIPE_SECRET_KEY),
    stripeWebhookSecret: normalizeOptionalString(env.STRIPE_WEBHOOK_SECRET),
    stripePriceIdStarter: normalizeOptionalString(env.STRIPE_PRICE_ID_STARTER),
    stripePriceIdGrowth: normalizeOptionalString(env.STRIPE_PRICE_ID_GROWTH),
    stripePriceIdEnterprise: normalizeOptionalString(
      env.STRIPE_PRICE_ID_ENTERPRISE,
    ),
    channelCredentialsSecret: normalizeOptionalString(
      env.DISCO_CHANNEL_CREDENTIALS_SECRET,
    ),
    hostedDomainTarget: normalizeOptionalString(env.DISCO_HOSTED_DOMAIN_TARGET),
    sentryDsn: normalizeOptionalString(env.SENTRY_DSN),
    otelExporterOtlpEndpoint: normalizeOptionalString(
      env.OTEL_EXPORTER_OTLP_ENDPOINT,
    ),
    nodeEnv: env.NODE_ENV ?? 'development',
  };
}

export function isProductionEnvironment(
  env: Pick<DiscoServerEnv, 'nodeEnv'> | NodeJS.ProcessEnv = process.env,
) {
  return (
    (('nodeEnv' in env ? env.nodeEnv : env.NODE_ENV) ?? 'development') ===
    'production'
  );
}

function requireEnv(value: string | undefined, name: string) {
  const normalized = normalizeOptionalString(value);
  if (!normalized) {
    throw new Error(`${name} is required for the Disco API server.`);
  }

  return normalized;
}

function normalizeOptionalString(value: string | undefined) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

import type { DiscoConfig, DiscoEnrichmentProvider } from '../types';

import type { ResolvedEnrichmentProvider } from './types';

const DEFAULT_MODELS: Record<DiscoEnrichmentProvider, string> = {
  vertex: 'gemini-2.5-flash',
  'google-genai': 'gemini-2.5-flash',
  openai: 'gpt-4.1-mini',
  openrouter: 'openai/gpt-4.1-mini',
};

const DEFAULT_MAX_CONCURRENCY = 5;
const DEFAULT_TIMEOUT_MS = 30_000;

export function resolveEnrichmentProvider(
  config: DiscoConfig,
): ResolvedEnrichmentProvider | null {
  if (config.enrichment?.enabled === false) {
    return null;
  }

  const provider = config.enrichment?.provider ?? detectProviderFromEnv();
  if (!provider || !hasCredentialsForProvider(provider, config)) {
    return null;
  }

  return {
    provider,
    model: config.enrichment?.model ?? DEFAULT_MODELS[provider],
    maxConcurrency:
      config.enrichment?.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY,
    timeoutMs: config.enrichment?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    baseUrl:
      config.enrichment?.baseUrl ?? getDefaultBaseUrlForProvider(provider),
  };
}

export function detectProviderFromEnv(): DiscoEnrichmentProvider | null {
  if (hasVertexCredentials()) {
    return 'vertex';
  }

  if (process.env.GOOGLE_GENERATIVE_AI_KEY) {
    return 'google-genai';
  }

  if (process.env.OPENAI_API_KEY) {
    return 'openai';
  }

  if (process.env.OPENROUTER_API_KEY) {
    return 'openrouter';
  }

  return null;
}

export function hasCredentialsForProvider(
  provider: DiscoEnrichmentProvider,
  config?: DiscoConfig,
) {
  switch (provider) {
    case 'vertex':
      return hasVertexCredentials();
    case 'google-genai':
      return Boolean(process.env.GOOGLE_GENERATIVE_AI_KEY);
    case 'openai':
      return Boolean(process.env.OPENAI_API_KEY);
    case 'openrouter':
      return Boolean(process.env.OPENROUTER_API_KEY);
    default:
      return Boolean(config);
  }
}

function hasVertexCredentials() {
  return Boolean(
    process.env.GOOGLE_CLOUD_PROJECT && process.env.GOOGLE_CLOUD_LOCATION,
  );
}

function getDefaultBaseUrlForProvider(provider: DiscoEnrichmentProvider) {
  switch (provider) {
    case 'openai':
      return process.env.OPENAI_BASE_URL;
    case 'openrouter':
      return process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1';
    default:
      return undefined;
  }
}

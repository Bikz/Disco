import type { DiscoConfig } from '../types';

import { createGoogleAdapter } from './google';
import { createOpenAICompatibleAdapter } from './openai-compatible';
import { resolveEnrichmentProvider } from './provider-resolution';
import type { EnrichmentAdapter } from './types';

export function createEnrichmentAdapter(config: DiscoConfig) {
  const resolved = resolveEnrichmentProvider(config);
  if (!resolved) {
    return null;
  }

  return buildResolvedAdapter(resolved);
}

export function buildResolvedAdapter(
  config: ReturnType<typeof resolveEnrichmentProvider>,
) {
  if (!config) {
    return null;
  }

  switch (config.provider) {
    case 'vertex':
    case 'google-genai':
      return createGoogleAdapter({
        provider: config.provider,
        model: config.model,
        timeoutMs: config.timeoutMs,
      });
    case 'openai':
      return createOpenAICompatibleAdapter({
        provider: 'openai',
        apiKey: process.env.OPENAI_API_KEY ?? '',
        model: config.model,
        timeoutMs: config.timeoutMs,
        baseUrl: config.baseUrl,
      });
    case 'openrouter':
      return createOpenAICompatibleAdapter({
        provider: 'openrouter',
        apiKey: process.env.OPENROUTER_API_KEY ?? '',
        model: config.model,
        timeoutMs: config.timeoutMs,
        baseUrl: config.baseUrl,
      });
    default:
      return null;
  }
}

export function getProviderLabel(adapter: EnrichmentAdapter) {
  switch (adapter.provider) {
    case 'vertex':
      return 'Vertex AI';
    case 'google-genai':
      return 'Google GenAI';
    case 'openai':
      return 'OpenAI Responses';
    case 'openrouter':
      return 'OpenRouter';
    default:
      return adapter.provider;
  }
}

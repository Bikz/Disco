import {
  buildDayGroupPrompt,
  buildSystemPrompt,
  getJsonSchemaForStructuredOutputs,
  parseAIDayResult,
} from './prompt';
import type { EnrichmentAdapter, EnrichmentRequest } from './types';

interface OpenAICompatibleAdapterOptions {
  provider: 'openai' | 'openrouter';
  apiKey: string;
  model: string;
  timeoutMs: number;
  baseUrl?: string;
}

export function createOpenAICompatibleAdapter(
  options: OpenAICompatibleAdapterOptions,
): EnrichmentAdapter {
  return {
    provider: options.provider,
    async enrichDayGroup(request) {
      const responseText = await requestResponsesApi(request, options);
      return parseAIDayResult(responseText);
    },
  };
}

export function buildResponsesApiRequest(
  request: EnrichmentRequest,
  model: string,
) {
  return {
    model,
    input: [
      {
        role: 'system',
        content: [
          {
            type: 'input_text',
            text: buildSystemPrompt(request.productName),
          },
        ],
      },
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: buildDayGroupPrompt(
              request.dayKey,
              request.entries.map((entry) => ({
                id: entry.id,
                title: entry.title,
                summary: entry.summary,
                sources: buildPromptSources(entry),
              })),
            ),
          },
        ],
      },
    ],
    text: {
      format: {
        type: 'json_schema',
        name: 'disco_day_result',
        schema: getJsonSchemaForStructuredOutputs(),
        strict: true,
      },
    },
  };
}

function buildPromptSources(entry: EnrichmentRequest['entries'][number]) {
  const evidenceSources =
    entry.evidence?.map((ref) =>
      [ref.kind, ref.title, ref.url].filter(Boolean).join(': '),
    ) ?? [];
  const commitSources = entry.sources.map((source) => source.subject);
  return evidenceSources.length > 0 ? evidenceSources : commitSources;
}

export function extractResponsesApiText(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const outputText = Reflect.get(payload, 'output_text');
  if (typeof outputText === 'string' && outputText.trim()) {
    return outputText;
  }

  const output = Reflect.get(payload, 'output');
  if (!Array.isArray(output)) {
    return null;
  }

  for (const item of output) {
    if (!item || typeof item !== 'object') {
      continue;
    }

    const content = Reflect.get(item, 'content');
    if (!Array.isArray(content)) {
      continue;
    }

    for (const part of content) {
      if (!part || typeof part !== 'object') {
        continue;
      }

      const text =
        Reflect.get(part, 'text') ??
        Reflect.get(part, 'output_text') ??
        Reflect.get(part, 'content');
      if (typeof text === 'string' && text.trim()) {
        return text;
      }
    }
  }

  return null;
}

async function requestResponsesApi(
  request: EnrichmentRequest,
  options: OpenAICompatibleAdapterOptions,
) {
  const response = await fetch(resolveBaseUrl(options), {
    method: 'POST',
    headers: buildHeaders(options),
    body: JSON.stringify(buildResponsesApiRequest(request, options.model)),
    signal: AbortSignal.timeout(options.timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `${options.provider} enrichment failed with ${response.status}: ${detail}`,
    );
  }

  const payload = (await response.json()) as unknown;
  return extractResponsesApiText(payload);
}

function resolveBaseUrl(options: OpenAICompatibleAdapterOptions) {
  const baseUrl =
    options.baseUrl ??
    (options.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1'
      : 'https://api.openai.com/v1');
  return `${baseUrl.replace(/\/$/, '')}/responses`;
}

function buildHeaders(options: OpenAICompatibleAdapterOptions) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.apiKey}`,
    'Content-Type': 'application/json',
  };

  if (options.provider === 'openrouter') {
    if (process.env.OPENROUTER_HTTP_REFERER) {
      headers['HTTP-Referer'] = process.env.OPENROUTER_HTTP_REFERER;
    }
    if (process.env.OPENROUTER_APP_TITLE) {
      headers['X-Title'] = process.env.OPENROUTER_APP_TITLE;
    }
  }

  return headers;
}

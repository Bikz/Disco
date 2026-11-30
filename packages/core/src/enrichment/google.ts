import { GoogleGenAI } from '@google/genai';

import {
  buildDayGroupPrompt,
  buildSystemPrompt,
  getGoogleResponseSchema,
  parseAIDayResult,
} from './prompt';
import type { EnrichmentAdapter, EnrichmentRequest } from './types';

interface GoogleAdapterOptions {
  provider: 'google-genai' | 'vertex';
  model: string;
  timeoutMs: number;
}

export function createGoogleAdapter(
  options: GoogleAdapterOptions,
): EnrichmentAdapter {
  const client =
    options.provider === 'vertex'
      ? new GoogleGenAI({
          vertexai: true,
          project: process.env.GOOGLE_CLOUD_PROJECT,
          location: process.env.GOOGLE_CLOUD_LOCATION,
        })
      : new GoogleGenAI({
          apiKey: process.env.GOOGLE_GENERATIVE_AI_KEY,
        });

  return {
    provider: options.provider,
    async enrichDayGroup(request) {
      return enrichDayGroupWithGoogle(client, request, options);
    },
  };
}

async function enrichDayGroupWithGoogle(
  client: GoogleGenAI,
  request: EnrichmentRequest,
  options: GoogleAdapterOptions,
) {
  const response = await client.models.generateContent({
    model: options.model,
    contents: buildDayGroupPrompt(
      request.dayKey,
      request.entries.map((entry) => ({
        id: entry.id,
        title: entry.title,
        summary: entry.summary,
        sources: buildPromptSources(entry),
      })),
    ),
    config: {
      systemInstruction: buildSystemPrompt(request.productName),
      responseMimeType: 'application/json',
      responseSchema: getGoogleResponseSchema(),
      httpOptions: {
        timeout: options.timeoutMs,
      },
    },
  });

  return parseAIDayResult(response.text);
}

function buildPromptSources(entry: EnrichmentRequest['entries'][number]) {
  const evidenceSources =
    entry.evidence?.map((ref) =>
      [ref.kind, ref.title, ref.url].filter(Boolean).join(': '),
    ) ?? [];
  const commitSources = entry.sources.map((source) => source.subject);
  return evidenceSources.length > 0 ? evidenceSources : commitSources;
}

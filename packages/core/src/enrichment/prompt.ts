import { type Schema, Type } from '@google/genai';

import type { AIDayResult } from './types';

export function buildDayGroupPrompt(
  dayKey: string,
  entries: EntryPromptInput[],
) {
  const entryLines = entries
    .map((entry, index) => {
      const rawSubjects = entry.sources
        .map((subject) => `    evidence: ${subject}`)
        .join('\n');
      return `${index + 1}. [id: ${entry.id}] ${entry.title} — ${entry.summary}${rawSubjects ? `\n${rawSubjects}` : ''}`;
    })
    .join('\n');

  return `Date: ${dayKey}\n\nEvidence-backed changes shipped today:\n${entryLines}`;
}

export interface EntryPromptInput {
  id: string;
  title: string;
  summary: string;
  sources: string[];
}

export function buildSystemPrompt(productName: string) {
  return `You write the public changelog for ${productName}.

Your job is to read structured release evidence and synthesize it into a polished, customer-facing changelog for that day. You are writing for end-users, not developers.

Changelog Best Practices & Rules:
1. COMBINE REDUNDANT WORK: If commits, pull requests, builds, deployments, and tags point to the same feature, keep them as a SINGLE bullet point.
2. WHO DOES WHAT: Be extremely careful not to confuse system changes with user features. Do not tell the user they can do something unless it's an actual button or feature they can click.
3. FOCUS ON USER VALUE: Instead of "Refactored analysis pipeline", say "Analysis runs are now faster and more reliable".
4. SKIP META-NOISE: If evidence is purely internal (e.g. "update CI workflow", "bump dependencies", "fix linting"), completely ignore it.
5. TONE: Sound like a thoughtful human product person. Concrete, active voice, short sentences. Skip buzzwords like "thrilled" or "delighted".
6. FORMAT: Keep each bullet to 1–2 sentences max.
7. PROVENANCE: Preserve entry ids exactly. Do not invent entries that are not supported by the supplied evidence.
8. DAY SUMMARY: The \`dayTitle\` should be ≤8 words and the \`dayDescription\` should be 1–2 intro sentences framing what shipped.`;
}

export function getGoogleResponseSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      dayTitle: { type: Type.STRING },
      dayDescription: { type: Type.STRING },
      entries: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['id', 'title', 'summary'],
        },
      },
    },
    required: ['dayTitle', 'dayDescription', 'entries'],
  };
}

export function getJsonSchemaForStructuredOutputs() {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      dayTitle: { type: 'string' },
      dayDescription: { type: 'string' },
      entries: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            summary: { type: 'string' },
          },
          required: ['id', 'title', 'summary'],
        },
      },
    },
    required: ['dayTitle', 'dayDescription', 'entries'],
  };
}

export function parseAIDayResult(raw: string | null | undefined) {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as AIDayResult;
    return validateAIDayResult(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function validateAIDayResult(value: unknown): value is AIDayResult {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const result = value as Partial<AIDayResult>;
  if (!isNonEmptyString(result.dayTitle)) {
    return false;
  }
  if (!isNonEmptyString(result.dayDescription)) {
    return false;
  }
  if (!Array.isArray(result.entries)) {
    return false;
  }

  return result.entries.every(
    (entry) =>
      isNonEmptyString(entry.id) &&
      isNonEmptyString(entry.title) &&
      isNonEmptyString(entry.summary),
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

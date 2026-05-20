import { type Schema, Type } from '@google/genai';

import type { AIDayResult } from './types';

export function buildDayGroupPrompt(
  dayKey: string,
  entries: EntryPromptInput[],
) {
  const entryLines = entries
    .map((entry, index) => {
      const rawSubjects = entry.sources
        .map((subject) => `    git: ${subject}`)
        .join('\n');
      return `${index + 1}. [id: ${entry.id.slice(0, 7)}] ${entry.title} — ${entry.summary}${rawSubjects ? `\n${rawSubjects}` : ''}`;
    })
    .join('\n');

  return `Date: ${dayKey}\n\nChanges shipped today:\n${entryLines}`;
}

export interface EntryPromptInput {
  id: string;
  title: string;
  summary: string;
  sources: string[];
}

export function buildSystemPrompt(productName: string) {
  return `You write the public changelog for ${productName}.

Your job is to read a list of raw git commits and synthesize them into a polished, customer-facing changelog for that day. You are writing for end-users, not developers.

Changelog Best Practices & Rules:
1. COMBINE REDUNDANT WORK: If there are multiple commits about the same feature, combine them into a SINGLE bullet point. Do not list every commit as a separate feature.
2. WHO DOES WHAT: Be extremely careful not to confuse system changes with user features. Do not tell the user they can do something unless it's an actual button or feature they can click.
3. FOCUS ON USER VALUE: Instead of "Refactored analysis pipeline", say "Analysis runs are now faster and more reliable".
4. SKIP META-NOISE: If a commit is purely internal (e.g. "update CI workflow", "bump dependencies", "fix linting"), completely ignore it.
5. TONE: Sound like a thoughtful human product person. Concrete, active voice, short sentences. Skip buzzwords like "thrilled" or "delighted".
6. FORMAT: Keep each bullet to 1–2 sentences max.
7. DAY SUMMARY: The \`dayTitle\` should be ≤8 words and the \`dayDescription\` should be 1–2 intro sentences framing what shipped.`;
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
    if (!isValidAIDayResult(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function isValidAIDayResult(value: AIDayResult) {
  return (
    isNonEmptyString(value.dayTitle) &&
    isNonEmptyString(value.dayDescription) &&
    Array.isArray(value.entries) &&
    value.entries.every(
      (entry) =>
        isNonEmptyString(entry.id) &&
        isNonEmptyString(entry.title) &&
        isNonEmptyString(entry.summary),
    )
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

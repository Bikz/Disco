import { readFile } from 'node:fs/promises';

import { GoogleGenAI, type Schema, Type } from '@google/genai';

import { getDayKey } from './generation';
import type { DiscoConfig, DiscoEntry, DiscoFeed } from './types';

interface AIDayResult {
  dayTitle: string;
  dayDescription: string;
  entries: Array<{ id: string; title: string; summary: string }>;
}

export async function enrichWithAI(
  entries: DiscoEntry[],
  config: DiscoConfig,
  outputPath: string,
): Promise<void> {
  const cachedDays = new Map<string, DiscoEntry[]>();
  try {
    const rawFeed = await readFile(outputPath, 'utf-8');
    const existingData = JSON.parse(rawFeed) as Partial<DiscoFeed>;
    if (existingData && Array.isArray(existingData.entries)) {
      for (const entry of existingData.entries) {
        if (!isCachedEntry(entry)) continue;
        const day = getDayKey(entry.shippedAt);
        const group = cachedDays.get(day) ?? [];
        group.push(entry);
        cachedDays.set(day, group);
      }
    }
  } catch {
    // cache is optional
  }

  const dayMap = new Map<string, DiscoEntry[]>();
  for (const entry of entries) {
    const key = getDayKey(entry.shippedAt);
    const group = dayMap.get(key) ?? [];
    group.push(entry);
    dayMap.set(key, group);
  }

  let matchedCacheCount = 0;
  for (const [dayKey, currentGroup] of dayMap.entries()) {
    const cachedGroup = cachedDays.get(dayKey);
    if (!cachedGroup) continue;

    const currentIds = currentGroup
      .map((e) => e.id)
      .sort()
      .join(',');
    const cachedIds = cachedGroup
      .map((e) => e.id)
      .sort()
      .join(',');

    if (currentIds === cachedIds) {
      for (const currentEntry of currentGroup) {
        const match = cachedGroup.find(
          (cachedEntry) => cachedEntry.id === currentEntry.id,
        );
        if (match) {
          currentEntry.title = match.title ?? currentEntry.title;
          currentEntry.summary = match.summary ?? currentEntry.summary;
          currentEntry.dayTitle = match.dayTitle;
          currentEntry.dayDescription = match.dayDescription;
        }
      }
      dayMap.delete(dayKey);
      matchedCacheCount++;
    }
  }

  console.log(`Reused ${matchedCacheCount} unmodified day groups from cache.`);

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_KEY;
  if (!apiKey) {
    console.log(
      'No GOOGLE_GENERATIVE_AI_KEY found — skipping AI enrichment for remaining days.',
    );
    return;
  }

  console.log(`Enriching remaining ${dayMap.size} day groups with Gemini...`);

  const ai = new GoogleGenAI({ apiKey });
  const dayKeys = [...dayMap.keys()];
  const chunkSize = 5;

  for (let i = 0; i < dayKeys.length; i += chunkSize) {
    const chunk = dayKeys.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async (dayKey) => {
        const group = dayMap.get(dayKey);
        if (!group) return;
        try {
          await enrichDayGroup(ai, dayKey, group, config.productName);
        } catch (error) {
          console.warn(`AI enrichment failed for ${dayKey}:`, error);
        }
      }),
    );
  }

  console.log('AI enrichment complete.');
}

function isCachedEntry(
  entry: Partial<DiscoEntry> | undefined,
): entry is DiscoEntry {
  return Boolean(
    entry &&
      typeof entry.id === 'string' &&
      typeof entry.title === 'string' &&
      typeof entry.summary === 'string' &&
      typeof entry.shippedAt === 'string' &&
      Array.isArray(entry.themes) &&
      Array.isArray(entry.highlights) &&
      Array.isArray(entry.sources),
  );
}

async function enrichDayGroup(
  ai: GoogleGenAI,
  dayKey: string,
  entries: DiscoEntry[],
  productName: string,
): Promise<void> {
  const seen = new Set<string>();
  const uniqueEntries = entries.filter((e) => {
    const key = e.title.toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const entryLines = uniqueEntries
    .map((e, i) => {
      const rawSubjects = e.sources
        .map((s) => `    git: ${s.subject}`)
        .join('\n');
      return `${i + 1}. [id: ${e.id.slice(0, 7)}] ${e.title} — ${e.summary}${rawSubjects ? `\n${rawSubjects}` : ''}`;
    })
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Date: ${dayKey}\n\nChanges shipped today:\n${entryLines}`,
    config: {
      systemInstruction: getSystemPrompt(productName),
      responseMimeType: 'application/json',
      responseSchema: getResponseSchema(),
    },
  });

  const raw = response.text;
  if (!raw) return;

  let result: AIDayResult;
  try {
    result = JSON.parse(raw) as AIDayResult;
  } catch {
    console.warn(`Failed to parse AI response for ${dayKey}`);
    return;
  }

  for (const entry of entries) {
    if (result.dayTitle) entry.dayTitle = result.dayTitle;
    if (result.dayDescription) entry.dayDescription = result.dayDescription;
  }

  if (Array.isArray(result.entries)) {
    for (const aiEntry of result.entries) {
      const match = entries.find((e) => e.id.startsWith(aiEntry.id));
      if (match && aiEntry.title) {
        match.title = aiEntry.title;
        match.summary = aiEntry.summary;
      }
    }
  }
}

function getResponseSchema(): Schema {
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

function getSystemPrompt(productName: string) {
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

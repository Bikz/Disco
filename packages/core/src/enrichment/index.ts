import { readFile } from 'node:fs/promises';

import { getDayKey } from '../generation';
import type { DiscoConfig, DiscoEntry, DiscoFeed } from '../types';
import { createEnrichmentAdapter, getProviderLabel } from './providers';
import type { AIDayResult } from './types';

export async function enrichWithAI(
  entries: DiscoEntry[],
  config: DiscoConfig,
  outputPath: string,
): Promise<void> {
  const cachedDays = await loadCachedDays(outputPath);
  const dayMap = buildDayMap(entries);

  const matchedCacheCount = applyCachedDays(dayMap, cachedDays);
  console.log(`Reused ${matchedCacheCount} unmodified day groups from cache.`);

  const adapter = createEnrichmentAdapter(config);
  if (!adapter) {
    console.log(
      'No supported enrichment provider configuration found — skipping AI enrichment for remaining days.',
    );
    return;
  }

  console.log(
    `Enriching remaining ${dayMap.size} day groups with ${getProviderLabel(adapter)}...`,
  );

  const dayKeys = [...dayMap.keys()];
  const maxConcurrency = config.enrichment?.maxConcurrency ?? 5;

  for (let index = 0; index < dayKeys.length; index += maxConcurrency) {
    const chunk = dayKeys.slice(index, index + maxConcurrency);
    await Promise.all(
      chunk.map(async (dayKey) => {
        const group = dayMap.get(dayKey);
        if (!group) {
          return;
        }

        try {
          const result = await adapter.enrichDayGroup({
            dayKey,
            productName: config.productName,
            entries: group,
          });
          if (result) {
            applyDayResult(group, result);
          }
        } catch (error) {
          console.warn(`AI enrichment failed for ${dayKey}:`, error);
        }
      }),
    );
  }

  console.log('AI enrichment complete.');
}

async function loadCachedDays(outputPath: string) {
  const cachedDays = new Map<string, DiscoEntry[]>();

  try {
    const rawFeed = await readFile(outputPath, 'utf-8');
    const existingData = JSON.parse(rawFeed) as Partial<DiscoFeed>;
    if (existingData && Array.isArray(existingData.entries)) {
      for (const entry of existingData.entries) {
        if (!isCachedEntry(entry)) {
          continue;
        }
        const day = getDayKey(entry.shippedAt);
        const group = cachedDays.get(day) ?? [];
        group.push(entry);
        cachedDays.set(day, group);
      }
    }
  } catch {
    // cache is optional
  }

  return cachedDays;
}

function buildDayMap(entries: DiscoEntry[]) {
  const dayMap = new Map<string, DiscoEntry[]>();

  for (const entry of entries) {
    const key = getDayKey(entry.shippedAt);
    const group = dayMap.get(key) ?? [];
    group.push(entry);
    dayMap.set(key, group);
  }

  return dayMap;
}

function applyCachedDays(
  dayMap: Map<string, DiscoEntry[]>,
  cachedDays: Map<string, DiscoEntry[]>,
) {
  let matchedCacheCount = 0;

  for (const [dayKey, currentGroup] of dayMap.entries()) {
    const cachedGroup = cachedDays.get(dayKey);
    if (!cachedGroup) {
      continue;
    }

    const currentIds = currentGroup
      .map((entry) => entry.id)
      .sort()
      .join(',');
    const cachedIds = cachedGroup
      .map((entry) => entry.id)
      .sort()
      .join(',');

    if (currentIds !== cachedIds) {
      continue;
    }

    for (const currentEntry of currentGroup) {
      const match = cachedGroup.find(
        (cachedEntry) => cachedEntry.id === currentEntry.id,
      );
      if (!match) {
        continue;
      }
      currentEntry.title = match.title ?? currentEntry.title;
      currentEntry.summary = match.summary ?? currentEntry.summary;
      currentEntry.dayTitle = match.dayTitle;
      currentEntry.dayDescription = match.dayDescription;
    }

    dayMap.delete(dayKey);
    matchedCacheCount++;
  }

  return matchedCacheCount;
}

function applyDayResult(entries: DiscoEntry[], result: AIDayResult) {
  for (const entry of entries) {
    if (result.dayTitle) {
      entry.dayTitle = result.dayTitle;
    }
    if (result.dayDescription) {
      entry.dayDescription = result.dayDescription;
    }
  }

  for (const aiEntry of result.entries) {
    const match = entries.find((entry) => entry.id.startsWith(aiEntry.id));
    if (!match || !aiEntry.title) {
      continue;
    }

    match.title = aiEntry.title;
    match.summary = aiEntry.summary;
  }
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

import type { DiscoEntry } from '../types';

export function getDayKey(isoDate: string): string {
  const d = new Date(isoDate);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getWeekKey(isoDate: string) {
  const date = new Date(isoDate);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );

  return `${date.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
}

export function formatThemeTitle(themes: string[]) {
  const visibleThemes = themes.slice(0, 2);

  if (visibleThemes.length === 0) {
    return 'Product';
  }

  if (visibleThemes.length === 1) {
    return visibleThemes[0];
  }

  return `${visibleThemes[0]} and ${visibleThemes[1]}`;
}

export function stampDayTitles(entries: DiscoEntry[]): void {
  const dayMap = new Map<string, DiscoEntry[]>();
  for (const entry of entries) {
    const key = getDayKey(entry.shippedAt);
    const group = dayMap.get(key) ?? [];
    group.push(entry);
    dayMap.set(key, group);
  }

  for (const group of dayMap.values()) {
    const dedupedTitles = new Set(
      group.map((entry) => entry.title.toLowerCase()),
    );
    const isAllSame = dedupedTitles.size === 1 && group.length > 1;
    const dayTitle = isAllSame ? group[0].title : buildDayTitle(group);
    for (const entry of group) {
      entry.dayTitle = dayTitle;
    }
  }
}

function buildDayTitle(entries: DiscoEntry[]): string {
  const themeCounts = new Map<string, number>();
  for (const entry of entries) {
    for (const theme of entry.themes) {
      themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1);
    }
  }

  const topThemes = [...themeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([theme]) => theme);

  const hasNew = entries.some((entry) => entry.kind === 'New');
  const hasPerf = entries.some((entry) => entry.kind === 'Performance');
  const allImprovement = entries.every((entry) => entry.kind === 'Improvement');

  const areaPhrase =
    topThemes.length === 1
      ? topThemes[0]
      : topThemes.length === 2
        ? `${topThemes[0]} and ${topThemes[1]}`
        : `${topThemes[0]}, ${topThemes[1]}, and ${topThemes[2]}`;

  if (hasNew && entries.length === 1) {
    return entries[0].title;
  }

  if (hasNew) {
    return `New capabilities shipped for ${areaPhrase}`;
  }

  if (hasPerf) {
    return `${areaPhrase} got faster`;
  }

  if (allImprovement) {
    return `${areaPhrase} improved`;
  }

  return `Updates to ${areaPhrase}`;
}

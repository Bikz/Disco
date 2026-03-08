import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { DiscoEntry } from '../types';
import { getDayKey, stampDayTitles } from './grouping';

function createEntry(overrides: Partial<DiscoEntry>): DiscoEntry {
  return {
    id: overrides.id ?? 'entry-1',
    title: overrides.title ?? 'Base title',
    summary: overrides.summary ?? 'Base summary',
    shippedAt: overrides.shippedAt ?? '2026-03-08T12:00:00.000Z',
    kind: overrides.kind ?? 'Improvement',
    themes: overrides.themes ?? ['Dashboard'],
    highlights: overrides.highlights ?? [],
    dayTitle: overrides.dayTitle,
    dayDescription: overrides.dayDescription,
    sources: overrides.sources ?? [],
    deploy: overrides.deploy,
    links: overrides.links,
  };
}

describe('generation grouping', () => {
  test('exposes stable day keys', () => {
    assert.equal(getDayKey('2026-03-08T12:00:00.000Z'), '2026-03-08');
  });

  test('stamps day title from the only entry', () => {
    const entries = [createEntry({ title: 'Only title', kind: 'New' })];
    stampDayTitles(entries);
    assert.equal(entries[0].dayTitle, 'Only title');
  });

  test('stamps shared day title when multiple entries match', () => {
    const entries = [
      createEntry({ id: '1', title: 'Same title' }),
      createEntry({ id: '2', title: 'Same title' }),
    ];

    stampDayTitles(entries);
    assert.equal(entries[0].dayTitle, 'Same title');
    assert.equal(entries[1].dayTitle, 'Same title');
  });

  test('builds mixed-theme day titles', () => {
    const entries = [
      createEntry({
        id: '1',
        title: 'First',
        kind: 'Improvement',
        themes: ['Dashboard'],
      }),
      createEntry({
        id: '2',
        title: 'Second',
        kind: 'Performance',
        themes: ['Exports'],
      }),
    ];

    stampDayTitles(entries);
    assert.equal(entries[0].dayTitle, 'Dashboard and Exports got faster');
  });
});

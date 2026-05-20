import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { mergeConfig } from './config';
import {
  type ChangelogEvidenceCollectionInput,
  collectChangelogEvidence,
  generateChangelogEntriesFromEvidence,
} from './evidence';
import type {
  ChangelogEntryCategory,
  ChangelogEvidenceKind,
  ChangelogPublishVisibility,
  DiscoConfig,
} from './types';

interface EvidenceEvalFixture {
  config: Partial<DiscoConfig>;
  input: ChangelogEvidenceCollectionInput;
  expected: {
    entries: number;
    category: ChangelogEntryCategory;
    visibility: ChangelogPublishVisibility;
    minimumConfidence: number;
    requiredEvidenceKinds: ChangelogEvidenceKind[];
    excludedEvidenceSubstring: string;
  };
}

const fixturesDirectory = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'evals',
);

describe('evidence generation eval fixtures', () => {
  test('evidence-mixed.json', async () => {
    const fixture = await loadFixture('evidence-mixed.json');
    const entries = generateChangelogEntriesFromEvidence(
      collectChangelogEvidence(fixture.input),
      mergeConfig(fixture.config),
      {
        generatedAt: '2026-05-20T14:00:00.000Z',
        safeMode: true,
      },
    );

    assert.equal(entries.length, fixture.expected.entries);
    assert.equal(entries[0]?.category, fixture.expected.category);
    assert.equal(entries[0]?.visibility, fixture.expected.visibility);
    assert.ok(
      (entries[0]?.confidence ?? 0) >= fixture.expected.minimumConfidence,
    );
    assert.deepEqual(
      entries[0]?.evidence.map((ref) => ref.kind).sort(),
      fixture.expected.requiredEvidenceKinds,
    );
    assert.equal(
      JSON.stringify(entries).includes(
        fixture.expected.excludedEvidenceSubstring,
      ),
      false,
    );
  });
});

async function loadFixture(fixtureName: string) {
  const raw = await readFile(path.join(fixturesDirectory, fixtureName), 'utf8');
  return JSON.parse(raw) as EvidenceEvalFixture;
}

import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { mergeConfig } from './config';
import { getVisibilityRules, isCustomerVisible } from './filtering';
import { bundleCommits } from './generation';
import type { DiscoConfig, DiscoEntry, RepoCommitRecord } from './types';

interface BundleFixture {
  kind: 'bundle';
  config: Partial<DiscoConfig>;
  commits: RepoCommitRecord[];
  expected: DiscoEntry[];
}

interface FilterAndBundleFixture {
  kind: 'filter-and-bundle';
  config: Partial<DiscoConfig>;
  commits: RepoCommitRecord[];
  expectedVisibleIds: string[];
  expected: DiscoEntry[];
}

type GenerationGoldenFixture = BundleFixture | FilterAndBundleFixture;

const fixturesDirectory = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'generation',
);
const fixtureNames = readdirSync(fixturesDirectory).sort();

describe('generation golden fixtures', () => {
  for (const fixtureName of fixtureNames) {
    test(fixtureName, async () => {
      const fixture = await loadFixture(fixtureName);
      const config = mergeConfig(fixture.config);

      if (fixture.kind === 'bundle') {
        assert.deepEqual(
          toSerializable(bundleCommits(fixture.commits, config)),
          fixture.expected,
        );
        return;
      }

      const rules = getVisibilityRules(config);
      const visibleCommits = fixture.commits.filter((commit) =>
        isCustomerVisible(commit, rules),
      );

      assert.deepEqual(
        visibleCommits.map((commit) => commit.hash),
        fixture.expectedVisibleIds,
      );
      assert.deepEqual(
        toSerializable(bundleCommits(visibleCommits, config)),
        fixture.expected,
      );
    });
  }
});

async function loadFixture(fixtureName: string) {
  const filePath = path.join(fixturesDirectory, fixtureName);
  const raw = await readFile(filePath, 'utf8');
  return JSON.parse(raw) as GenerationGoldenFixture;
}

function toSerializable(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

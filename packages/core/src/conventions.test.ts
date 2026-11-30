import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  mapCategoryToKeepAChangelogSection,
  mapCommitTypeToChangelogCategory,
  parseConventionalCommit,
  validateConventionalCommit,
} from './conventions';

describe('commit conventions', () => {
  test('parses conventional commits with scope, breaking marker, body, and footers', () => {
    const parsed = parseConventionalCommit(
      'feat(api)!: add signed webhook replay',
      'Replay tokens are now scoped.\n\nBREAKING CHANGE: old tokens expire.',
    );

    assert.equal(parsed.conventional, true);
    assert.equal(parsed.type, 'feat');
    assert.equal(parsed.scope, 'api');
    assert.equal(parsed.description, 'add signed webhook replay');
    assert.equal(parsed.breaking, true);
    assert.equal(parsed.footers['BREAKING CHANGE'], 'old tokens expire.');
    assert.equal(parsed.confidence, 'high');
  });

  test('falls back to deterministic classification for non-conforming subjects', () => {
    const parsed = parseConventionalCommit('Add public changelog widget');

    assert.equal(parsed.conventional, false);
    assert.equal(parsed.type, 'feat');
    assert.equal(parsed.source, 'heuristic');
    assert.equal(parsed.confidence, 'medium');
  });

  test('validates allowed commit types with actionable errors', () => {
    const result = validateConventionalCommit('misc: adjust copy', '', {
      allowedTypes: ['feat', 'fix'],
    });

    assert.equal(result.valid, false);
    assert.deepEqual(result.errors, [
      'Commit type "misc" is not one of: feat, fix.',
    ]);
  });

  test('maps commit semantics to public changelog categories and sections', () => {
    assert.equal(mapCommitTypeToChangelogCategory('feat'), 'new');
    assert.equal(mapCommitTypeToChangelogCategory('fix'), 'fixed');
    assert.equal(mapCommitTypeToChangelogCategory('perf'), 'performance');
    assert.equal(mapCommitTypeToChangelogCategory('feat', true), 'breaking');
    assert.equal(mapCategoryToKeepAChangelogSection('new'), 'Added');
    assert.equal(mapCategoryToKeepAChangelogSection('security'), 'Security');
  });
});

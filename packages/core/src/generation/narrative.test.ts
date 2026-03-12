import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { rewriteCommitNarrative } from './narrative';
import {
  capitalizeSentence,
  ensureSentence,
  humanizeTarget,
  restoreProductCasing,
} from './narrative/helpers';
import { getNarrativeRules } from './narrative/rules';
import type { GitCommit } from './types';

const baseCommit: GitCommit = {
  hash: 'abc123',
  subject: 'feat: launch public changelog page',
  body: '',
  author: 'Disco',
  committedAt: '2026-03-08T12:00:00.000Z',
  files: ['src/app/changelog/page.tsx'],
  type: 'feat',
  scope: null,
};

describe('generation narrative', () => {
  test('keeps a rule registry in declaration order', () => {
    const ids = getNarrativeRules().map((rule) => rule.id);
    assert.equal(ids[0], 'render-as-prose');
    assert.ok(ids.includes('launch-public-changelog'));
  });

  test('applies specific narrative rules', () => {
    const narrative = rewriteCommitNarrative(baseCommit);
    assert.equal(narrative.title, 'The product now has a public changelog');
    assert.match(narrative.summary, /public changelog page/i);
  });

  test('uses technical fallback when no specific rule matches', () => {
    const narrative = rewriteCommitNarrative({
      ...baseCommit,
      subject: 'fix: update gemini queue metadata',
      type: 'fix',
      files: ['src/core/pipeline.ts'],
    });

    assert.equal(narrative.title, 'Analysis runs are more reliable');
  });

  test('uses generic fallback when commit is not technical', () => {
    const narrative = rewriteCommitNarrative({
      ...baseCommit,
      subject: 'feat: support filtered export views',
      files: ['src/app/exports/page.tsx'],
    });

    assert.equal(
      narrative.title,
      'The product now supports filtered export views',
    );
  });

  test('preserves helper behavior', () => {
    assert.equal(humanizeTarget('prompt outputs'), 'analysis outputs');
    assert.equal(
      restoreProductCasing('json csv cim ui urls'),
      'JSON CSV CIM UI URLs',
    );
    assert.equal(capitalizeSentence('hello world'), 'Hello world');
    assert.equal(ensureSentence('hello world'), 'Hello world.');
  });
});

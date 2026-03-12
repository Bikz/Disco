import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeConfig } from './config';
import { getVisibilityRules, isCustomerVisible } from './filtering';
import type { RepoCommitRecord } from './types';

function buildCommit(overrides: Partial<RepoCommitRecord>): RepoCommitRecord {
  return {
    hash: 'abc1234',
    subject: 'feat: ship dashboard upgrade',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T00:00:00.000Z',
    files: ['src/app/dashboard.tsx'],
    type: 'feat',
    scope: null,
    ...overrides,
  };
}

describe('filtering', () => {
  test('respects config-provided path hints', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
      filters: {
        customerPathHints: ['frontend/'],
        nonCustomerPathHints: ['internal/'],
        internalPathHints: ['infra/'],
        excludedSubjectHints: [],
        internalSubjectHints: [],
        userFacingRefactorHints: ['dashboard'],
        visibleExceptions: [],
      },
    });
    const rules = getVisibilityRules(config);

    assert.equal(
      isCustomerVisible(
        buildCommit({
          files: ['frontend/settings.tsx'],
          type: 'refactor',
          subject: 'refactor: dashboard settings layout',
        }),
        rules,
      ),
      true,
    );

    assert.equal(
      isCustomerVisible(
        buildCommit({
          files: ['infra/debug.ts'],
          subject: 'refactor: internal tooling',
          type: 'refactor',
        }),
        rules,
      ),
      false,
    );
  });

  test('drops explicitly excluded internal work', () => {
    const rules = getVisibilityRules(
      mergeConfig({
        productName: 'Acme',
        repoPath: '../acme',
        filters: {
          excludedSubjectHints: ['debug'],
        },
      }),
    );

    assert.equal(
      isCustomerVisible(
        buildCommit({
          subject: 'fix: debug flaky route',
          type: 'fix',
        }),
        rules,
      ),
      false,
    );
  });
});

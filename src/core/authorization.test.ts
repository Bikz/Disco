import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { assertCanPerform, canPerform } from './authorization';

describe('authorization', () => {
  test('enforces the capability matrix by role', () => {
    assert.equal(canPerform('viewer', 'draft.edit'), false);
    assert.equal(canPerform('editor', 'draft.edit'), true);
    assert.equal(canPerform('editor', 'draft.publish'), false);
    assert.equal(canPerform('publisher', 'draft.publish'), true);
    assert.equal(canPerform('publisher', 'project.identity'), false);
    assert.equal(canPerform('admin', 'project.identity'), true);
  });

  test('throws actionable errors for blocked actions', () => {
    assert.throws(() => assertCanPerform('viewer', 'channel.publish'), {
      message: /cannot publish channels/i,
    });
  });
});

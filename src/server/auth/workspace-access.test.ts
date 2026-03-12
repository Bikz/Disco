import assert from 'node:assert/strict';
import test from 'node:test';

import { canAutoGrantHostedWorkspaceAccess } from './workspace-access';

test('allows hosted workspace claim when the existing owner is still fallback-backed and emails match', () => {
  assert.equal(
    canAutoGrantHostedWorkspaceAccess({
      ownerAuthSubject: 'demo:owner@example.com',
      ownerEmail: 'owner@example.com',
      requesterEmail: 'owner@example.com',
    }),
    true,
  );
});

test('blocks hosted workspace access when the requester is not already the fallback owner', () => {
  assert.equal(
    canAutoGrantHostedWorkspaceAccess({
      ownerAuthSubject: 'demo:owner@example.com',
      ownerEmail: 'owner@example.com',
      requesterEmail: 'intruder@example.com',
    }),
    false,
  );
});

test('blocks hosted workspace access when the workspace already has a non-fallback owner', () => {
  assert.equal(
    canAutoGrantHostedWorkspaceAccess({
      ownerAuthSubject: 'github:123',
      ownerEmail: 'owner@example.com',
      requesterEmail: 'owner@example.com',
    }),
    false,
  );
});

test('blocks claiming an orphaned hosted workspace without an existing owner identity', () => {
  assert.equal(
    canAutoGrantHostedWorkspaceAccess({
      requesterEmail: 'owner@example.com',
    }),
    false,
  );
});

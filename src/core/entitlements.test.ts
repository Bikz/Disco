import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  canPublishChannelKind,
  canUseAutomation,
  canUseCustomDomains,
  canUseWidget,
  getWorkspaceEntitlements,
  validateHostedSettingsForPlan,
} from './entitlements';

describe('entitlements', () => {
  test('maps Disco plans to product capabilities', () => {
    assert.equal(getWorkspaceEntitlements('starter').manualPublishOnly, true);
    assert.equal(getWorkspaceEntitlements('growth').widgetEnabled, true);
    assert.equal(
      getWorkspaceEntitlements('enterprise').customDomainsEnabled,
      true,
    );
  });

  test('gates widget, automation, and advanced channels by plan', () => {
    assert.equal(canUseWidget('starter'), false);
    assert.equal(canUseAutomation('starter'), false);
    assert.equal(canPublishChannelKind('starter', 'slack'), false);
    assert.equal(canPublishChannelKind('growth', 'slack'), true);
    assert.equal(canPublishChannelKind('growth', 'widget'), true);
  });

  test('rejects custom domains outside enterprise', () => {
    assert.throws(
      () =>
        validateHostedSettingsForPlan('growth', {
          customDomain: 'updates.example.com',
        }),
      /Enterprise plans only/u,
    );
    assert.equal(canUseCustomDomains('enterprise'), true);
  });
});

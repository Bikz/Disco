import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildDiscoAlertPolicies } from './alert-policies';

describe('buildDiscoAlertPolicies', () => {
  test('builds the expected Disco monitoring policies', () => {
    const policies = buildDiscoAlertPolicies({
      environment: 'Production',
      apiServiceName: 'disco-api',
      workerServiceName: 'disco-worker',
      notificationChannels: ['projects/acme/notificationChannels/123'],
      runbookBaseUrl: 'https://docs.disco.test/runbooks',
    });

    assert.equal(policies.length, 4);
    assert.equal(policies[0]?.displayName, 'Disco Production API errors');
    assert.equal(
      policies[1]?.conditions[0]?.conditionMatchedLog.filter.includes(
        'worker.job.failed',
      ),
      true,
    );
    assert.equal(
      policies[2]?.documentation.content.includes(
        'https://docs.disco.test/runbooks/alerts.md#publish-pipeline-failures',
      ),
      true,
    );
    assert.equal(
      policies[3]?.conditions[0]?.conditionMatchedLog.filter.includes(
        'webhook.stripe.invalid_signature',
      ),
      true,
    );
    assert.equal(policies[0]?.notificationChannels.length, 1);
    assert.equal(policies[0]?.userLabels.environment, 'production');
  });
});

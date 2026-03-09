import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { verifyHostedDomain } from './domains';

describe('verifyHostedDomain', () => {
  test('verifies matching cname targets', async () => {
    const result = await verifyHostedDomain('updates.acme.com', 'disco.page', {
      resolveCname: async () => ['disco.page'],
      resolve4: async () => [],
      resolve6: async () => [],
    });

    assert.equal(result.status, 'verified');
  });

  test('verifies matching A records for apex domains', async () => {
    const result = await verifyHostedDomain('acme.com', 'disco.page', {
      resolveCname: async () => [],
      resolve4: async (hostname) =>
        hostname === 'acme.com' ? ['1.2.3.4'] : ['1.2.3.4'],
      resolve6: async () => [],
    });

    assert.equal(result.status, 'verified');
  });

  test('flags domains that do not point at Disco', async () => {
    const result = await verifyHostedDomain('updates.acme.com', 'disco.page', {
      resolveCname: async () => ['elsewhere.example'],
      resolve4: async (hostname) =>
        hostname === 'updates.acme.com' ? ['9.9.9.9'] : ['1.2.3.4'],
      resolve6: async () => [],
    });

    assert.equal(result.status, 'attention');
  });
});

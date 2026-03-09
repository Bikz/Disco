import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitizeReturnToPath } from './github-oauth';

test('keeps relative Disco return paths', () => {
  assert.equal(
    sanitizeReturnToPath('/acme/product?tab=review'),
    '/acme/product?tab=review',
  );
});

test('rejects absolute and protocol-relative return paths', () => {
  assert.equal(sanitizeReturnToPath('https://evil.example/phish'), undefined);
  assert.equal(sanitizeReturnToPath('//evil.example/phish'), undefined);
});

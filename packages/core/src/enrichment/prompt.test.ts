import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { parseAIDayResult } from './prompt';

describe('AI enrichment prompt validation', () => {
  test('rejects malformed structured output so deterministic entries remain intact', () => {
    assert.equal(
      parseAIDayResult(
        JSON.stringify({
          dayTitle: 'Better releases',
          dayDescription: 'Public updates are clearer.',
          entries: [{ id: 'abc123', title: '', summary: 'Missing title.' }],
        }),
      ),
      null,
    );
  });
});

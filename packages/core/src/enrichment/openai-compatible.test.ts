import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { DiscoEntry } from '../types';

import {
  buildResponsesApiRequest,
  extractResponsesApiText,
} from './openai-compatible';

const SAMPLE_ENTRY: DiscoEntry = {
  id: 'abcdef1234567890',
  title: 'New: self-serve billing portal',
  summary: 'Customers can now manage billing without contacting support.',
  shippedAt: '2026-03-10T14:30:00.000Z',
  kind: 'New',
  themes: ['Billing'],
  highlights: [],
  sources: [
    {
      hash: 'abcdef1234567890',
      subject: 'feat(web): add self-serve billing portal',
      committedAt: '2026-03-10T14:30:00.000Z',
      type: 'feat',
      scope: 'web',
    },
  ],
};

describe('openai-compatible enrichment', () => {
  test('builds a structured outputs responses request', () => {
    const request = buildResponsesApiRequest(
      {
        dayKey: '2026-03-10',
        productName: 'Acme',
        entries: [SAMPLE_ENTRY],
      },
      'gpt-4.1-mini',
    );

    assert.equal(request.model, 'gpt-4.1-mini');
    assert.equal(request.input.length, 2);
    assert.equal(request.text.format.type, 'json_schema');
    assert.equal(request.text.format.name, 'disco_day_result');
    assert.equal(request.text.format.strict, true);
  });

  test('extracts output_text when present', () => {
    assert.equal(
      extractResponsesApiText({
        output_text:
          '{"dayTitle":"Today","dayDescription":"A lot shipped.","entries":[]}',
      }),
      '{"dayTitle":"Today","dayDescription":"A lot shipped.","entries":[]}',
    );
  });

  test('extracts text from nested response output parts', () => {
    assert.equal(
      extractResponsesApiText({
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: '{"dayTitle":"Today","dayDescription":"A lot shipped.","entries":[]}',
              },
            ],
          },
        ],
      }),
      '{"dayTitle":"Today","dayDescription":"A lot shipped.","entries":[]}',
    );
  });
});

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, test } from 'node:test';

import {
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  parseStripeWebhookEvent,
  resolvePlanFromPriceId,
  verifyStripeWebhookSignature,
} from './stripe';

describe('stripe billing helpers', () => {
  test('creates a Stripe checkout session for a workspace plan', async () => {
    let requestBody = '';
    const url = await createStripeCheckoutSession({
      secretKey: 'sk_test_123',
      priceId: 'price_growth',
      plan: 'growth',
      workspaceSlug: 'acme',
      customerEmail: 'team@acme.dev',
      baseUrl: 'https://disco.app',
      fetchImpl: (async (input, init) => {
        requestBody = String(init?.body ?? '');
        assert.equal(
          String(input),
          'https://api.stripe.com/v1/checkout/sessions',
        );
        assert.equal(init?.method, 'POST');
        return new Response(
          JSON.stringify({
            url: 'https://checkout.stripe.com/pay/cs_test_123',
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.equal(url, 'https://checkout.stripe.com/pay/cs_test_123');
    assert.match(requestBody, /line_items%5B0%5D%5Bprice%5D=price_growth/u);
    assert.match(requestBody, /metadata%5BworkspaceSlug%5D=acme/u);
    assert.match(requestBody, /metadata%5Bplan%5D=growth/u);
  });

  test('creates a Stripe billing portal session', async () => {
    const url = await createStripeBillingPortalSession({
      secretKey: 'sk_test_123',
      customerId: 'cus_123',
      baseUrl: 'https://disco.app',
      workspaceSlug: 'acme',
      fetchImpl: (async (input) => {
        assert.equal(
          String(input),
          'https://api.stripe.com/v1/billing_portal/sessions',
        );
        return new Response(
          JSON.stringify({
            url: 'https://billing.stripe.com/session/test',
          }),
          { status: 200 },
        );
      }) as typeof fetch,
    });

    assert.equal(url, 'https://billing.stripe.com/session/test');
  });

  test('verifies a valid Stripe webhook signature', () => {
    const payload = JSON.stringify({
      id: 'evt_123',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_123' } },
      created: 1_700_000_000,
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', 'whsec_123')
      .update(`${timestamp}.${payload}`)
      .digest('hex');

    assert.doesNotThrow(() =>
      verifyStripeWebhookSignature({
        payload,
        signatureHeader: `t=${timestamp},v1=${signature}`,
        webhookSecret: 'whsec_123',
      }),
    );
  });

  test('rejects an invalid Stripe webhook signature', () => {
    assert.throws(
      () =>
        verifyStripeWebhookSignature({
          payload: '{"id":"evt_123"}',
          signatureHeader: 't=1700000000,v1=deadbeef',
          webhookSecret: 'whsec_123',
          nowMs: 1_700_000_000_000,
        }),
      /invalid/u,
    );
  });

  test('parses Stripe webhook events and resolves plans from price ids', () => {
    const event = parseStripeWebhookEvent(
      JSON.stringify({
        id: 'evt_123',
        type: 'customer.subscription.updated',
        created: 1_700_000_000,
        data: {
          object: {
            id: 'sub_123',
          },
        },
      }),
    );

    assert.equal(event.id, 'evt_123');
    assert.equal(
      resolvePlanFromPriceId('price_growth', {
        starter: 'price_starter',
        growth: 'price_growth',
        enterprise: 'price_enterprise',
      }),
      'growth',
    );
  });
});

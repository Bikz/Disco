import { createHmac, timingSafeEqual } from 'node:crypto';

type StripeFetch = typeof fetch;

export type DiscoPlan = 'starter' | 'growth' | 'enterprise';

interface StripeApiResponse {
  id?: string;
  url?: string;
  customer?: string;
  subscription?: string;
}

export interface StripeBillingWorkspaceState {
  workspaceSlug: string;
  customerId?: string;
  subscriptionId?: string;
  plan: DiscoPlan;
}

export interface StripeWebhookEvent {
  id: string;
  type: string;
  created: number;
  data: {
    object: Record<string, unknown>;
  };
}

export async function createStripeCheckoutSession(input: {
  secretKey: string;
  priceId: string;
  plan: DiscoPlan;
  workspaceSlug: string;
  customerEmail: string;
  baseUrl: string;
  existingCustomerId?: string;
  fetchImpl?: StripeFetch;
}) {
  const response = await requestStripe<StripeApiResponse>({
    secretKey: input.secretKey,
    pathname: '/v1/checkout/sessions',
    form: {
      mode: 'subscription',
      success_url: `${input.baseUrl}/?checkout=success&workspace=${encodeURIComponent(input.workspaceSlug)}`,
      cancel_url: `${input.baseUrl}/?checkout=cancelled&workspace=${encodeURIComponent(input.workspaceSlug)}`,
      allow_promotion_codes: 'true',
      'line_items[0][price]': input.priceId,
      'line_items[0][quantity]': '1',
      'metadata[workspaceSlug]': input.workspaceSlug,
      'metadata[plan]': input.plan,
      ...(input.existingCustomerId
        ? { customer: input.existingCustomerId }
        : { customer_email: input.customerEmail }),
    },
    fetchImpl: input.fetchImpl,
  });

  if (!response.url) {
    throw new Error('Stripe checkout session did not return a hosted URL.');
  }

  return response.url;
}

export async function createStripeBillingPortalSession(input: {
  secretKey: string;
  customerId: string;
  baseUrl: string;
  workspaceSlug: string;
  fetchImpl?: StripeFetch;
}) {
  const response = await requestStripe<StripeApiResponse>({
    secretKey: input.secretKey,
    pathname: '/v1/billing_portal/sessions',
    form: {
      customer: input.customerId,
      return_url: `${input.baseUrl}/?workspace=${encodeURIComponent(input.workspaceSlug)}`,
    },
    fetchImpl: input.fetchImpl,
  });

  if (!response.url) {
    throw new Error(
      'Stripe billing portal session did not return a hosted URL.',
    );
  }

  return response.url;
}

export function verifyStripeWebhookSignature(input: {
  payload: string;
  signatureHeader: string | null;
  webhookSecret: string;
  nowMs?: number;
  toleranceSeconds?: number;
}) {
  if (!input.signatureHeader) {
    throw new Error('Missing Stripe-Signature header.');
  }

  const parsed = parseStripeSignatureHeader(input.signatureHeader);
  if (!parsed.timestamp || parsed.signatures.length === 0) {
    throw new Error('Stripe-Signature header is malformed.');
  }

  const toleranceSeconds = input.toleranceSeconds ?? 300;
  const nowMs = input.nowMs ?? Date.now();
  if (Math.abs(nowMs - parsed.timestamp * 1000) > toleranceSeconds * 1000) {
    throw new Error(
      'Stripe webhook signature is outside the allowed tolerance.',
    );
  }

  const signedPayload = `${parsed.timestamp}.${input.payload}`;
  const expectedSignature = createHmac('sha256', input.webhookSecret)
    .update(signedPayload)
    .digest('hex');

  const valid = parsed.signatures.some((signature) =>
    safeEqualHex(signature, expectedSignature),
  );
  if (!valid) {
    throw new Error('Stripe webhook signature is invalid.');
  }
}

export function parseStripeWebhookEvent(payload: string) {
  const parsed = JSON.parse(payload) as StripeWebhookEvent;
  if (!parsed.id || !parsed.type || !parsed.data?.object) {
    throw new Error('Stripe webhook payload is malformed.');
  }
  return parsed;
}

export function resolvePlanFromPriceId(
  priceId: string,
  prices: {
    starter?: string;
    growth?: string;
    enterprise?: string;
  },
) {
  if (prices.enterprise && priceId === prices.enterprise) {
    return 'enterprise' as const;
  }
  if (prices.growth && priceId === prices.growth) {
    return 'growth' as const;
  }
  if (prices.starter && priceId === prices.starter) {
    return 'starter' as const;
  }
  throw new Error(`Unknown Stripe price id: ${priceId}`);
}

async function requestStripe<T>(input: {
  secretKey: string;
  pathname: string;
  form: Record<string, string>;
  fetchImpl?: StripeFetch;
}) {
  const fetchImpl = input.fetchImpl ?? fetch;
  const response = await fetchImpl(`https://api.stripe.com${input.pathname}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${input.secretKey}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(input.form).toString(),
  });

  if (!response.ok) {
    throw new Error(
      `Stripe API request failed with ${response.status}: ${await response.text()}`,
    );
  }

  return (await response.json()) as T;
}

function parseStripeSignatureHeader(header: string) {
  const segments = header.split(',').map((segment) => segment.trim());
  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const segment of segments) {
    const [key, value] = segment.split('=');
    if (!key || !value) {
      continue;
    }

    if (key === 't') {
      timestamp = Number.parseInt(value, 10);
      continue;
    }

    if (key === 'v1') {
      signatures.push(value);
    }
  }

  return {
    timestamp,
    signatures,
  };
}

function safeEqualHex(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  if (actualBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(actualBuffer, expectedBuffer);
}

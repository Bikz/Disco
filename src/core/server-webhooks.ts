import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string | undefined,
) {
  const normalizedSignature = normalizeGitHubWebhookSignature(signatureHeader);
  if (!secret) {
    return 'skipped' as const;
  }

  if (!normalizedSignature?.startsWith('sha256=')) {
    return 'invalid' as const;
  }

  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
  );
  const actual = Buffer.from(normalizedSignature);

  if (expected.length !== actual.length) {
    return 'invalid' as const;
  }

  return timingSafeEqual(expected, actual)
    ? ('verified' as const)
    : ('invalid' as const);
}

export function normalizeGitHubWebhookSignature(
  signatureHeader: string | undefined,
) {
  return signatureHeader?.trim().toLowerCase();
}

export function hasGitHubWebhookDelivery(
  deliveryIds: Iterable<string>,
  deliveryId: string | undefined,
) {
  if (!deliveryId) {
    return false;
  }

  for (const existing of deliveryIds) {
    if (existing === deliveryId) {
      return true;
    }
  }

  return false;
}

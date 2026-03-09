import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string | undefined,
) {
  if (!secret) {
    return 'skipped' as const;
  }

  if (!signatureHeader?.startsWith('sha256=')) {
    return 'invalid' as const;
  }

  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
  );
  const actual = Buffer.from(signatureHeader);

  if (expected.length !== actual.length) {
    return 'invalid' as const;
  }

  return timingSafeEqual(expected, actual)
    ? ('verified' as const)
    : ('invalid' as const);
}

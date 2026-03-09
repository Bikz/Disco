import { resolve4, resolve6, resolveCname } from 'node:dns/promises';

export interface DomainVerificationResult {
  status: 'verified' | 'attention';
  summary: string;
}

interface DomainResolver {
  resolveCname(hostname: string): Promise<string[]>;
  resolve4(hostname: string): Promise<string[]>;
  resolve6(hostname: string): Promise<string[]>;
}

const defaultResolver: DomainResolver = {
  resolveCname,
  resolve4,
  resolve6,
};

export async function verifyHostedDomain(
  customDomain: string,
  expectedTargetHost: string,
  resolver: DomainResolver = defaultResolver,
): Promise<DomainVerificationResult> {
  const normalizedDomain = normalizeHost(customDomain);
  const normalizedTarget = normalizeHost(expectedTargetHost);

  const cnameTargets = await safeResolve(() =>
    resolver.resolveCname(normalizedDomain),
  );
  if (
    cnameTargets.some(
      (candidate) => normalizeHost(candidate) === normalizedTarget,
    )
  ) {
    return {
      status: 'verified',
      summary: `CNAME for ${normalizedDomain} resolves to ${normalizedTarget}.`,
    };
  }

  const [domainIpv4, targetIpv4, domainIpv6, targetIpv6] = await Promise.all([
    safeResolve(() => resolver.resolve4(normalizedDomain)),
    safeResolve(() => resolver.resolve4(normalizedTarget)),
    safeResolve(() => resolver.resolve6(normalizedDomain)),
    safeResolve(() => resolver.resolve6(normalizedTarget)),
  ]);

  const matchingIpv4 = intersect(domainIpv4, targetIpv4);
  const matchingIpv6 = intersect(domainIpv6, targetIpv6);
  if (matchingIpv4.length > 0 || matchingIpv6.length > 0) {
    return {
      status: 'verified',
      summary: `DNS for ${normalizedDomain} matches the Disco hosted target.`,
    };
  }

  return {
    status: 'attention',
    summary: `DNS for ${normalizedDomain} does not resolve to ${normalizedTarget} yet.`,
  };
}

async function safeResolve(fn: () => Promise<string[]>) {
  try {
    return await fn();
  } catch {
    return [] as string[];
  }
}

function normalizeHost(hostname: string) {
  return hostname.trim().replace(/\.$/u, '').toLowerCase();
}

function intersect(values: string[], other: string[]) {
  const otherSet = new Set(other);
  return values.filter((value) => otherSet.has(value));
}

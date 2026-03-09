# ADR 0023: Hosted Custom Domain Verification

## Context

Disco's hosted changelog is now served through durable public artifact metadata
and can resolve projects by scoped path and host. Teams can already configure a
custom domain in the control plane, but until now that value was only stored as
settings metadata. There was no production-facing verification step that could
tell an operator whether DNS was actually pointing at the Disco hosted surface.

That created two problems:

- a team could believe a custom domain was live when traffic would still miss
  Disco entirely
- the control plane had no durable status to surface for hosted readiness

## Decision

Add an explicit hosted-domain verification flow in the Bun API and hosted
control plane.

- `POST /api/projects/hosted-page/verify` verifies the current custom domain
  against the Disco hosted target.
- verification checks a matching CNAME first, then falls back to matching A/AAAA
  records for apex-domain cases.
- verification stores a durable `domainStatus` on the hosted-page channel:
  `pending-verification`, `verified`, or `attention`.
- saving a new custom domain resets the status to `pending-verification`.
- successful verification updates public artifact metadata so host-based routing
  and dashboard state stay aligned.

The expected DNS target defaults to the hostname portion of
`DISCO_BASE_URL`, with
an override available via `DISCO_HOSTED_DOMAIN_TARGET`.

## Alternatives

### Skip verification entirely

This keeps the UI simpler, but it leaves teams blind when a custom domain is
misconfigured and weakens Disco's hosted-product credibility.

### Manual status field edited by operators

This would be easy to build, but it would not actually validate DNS and would
invite incorrect "verified" states.

### Full automated DNS provisioning now

This would be more complete, but it is a larger infrastructure commitment than
the current ship-ready roadmap requires. Disco only needs custom-domain-ready
hosting primitives right now, not end-to-end registrar automation.

## Consequences

### Positive

- teams can verify hosted DNS readiness directly from the control plane
- hosted custom-domain state becomes durable and inspectable
- public artifact metadata and dashboard status stay synchronized

### Negative

- DNS verification is still a point-in-time check, not a continuously managed
  certificate/DNS control plane
- verification success depends on a correctly configured hosted target

## Rollback

If this flow causes problems, remove the verification endpoint and dashboard
action, keep `customDomain` as a plain setting, and stop persisting
`domainStatus`. Hosted publishing will still work on scoped path routes and
subdomain-style public routing without verification metadata.

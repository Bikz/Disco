# ADR 0021: Artifact-First Public Surface Resolution

## Context

Disco now persists durable public artifact metadata whenever a hosted publish
completes, but the Bun API still served public changelog/feed/widget routes by
reading the current scoped snapshot directly. That created two problems:

- unpublished or not-yet-published projects could still be exposed if a
  snapshot existed
- custom-domain-ready hosting primitives were not meaningful because public host
  resolution did not consult durable artifact metadata

To ship Disco as a hosted distribution product, public routes need to respect
published artifact state, not just dashboard state.

## Decision

Disco now resolves public surfaces in an artifact-first way:

- `/changelog/:workspaceSlug/:projectSlug`
- `/public/:workspaceSlug/:projectSlug/feed.json`
- `/public/:workspaceSlug/:projectSlug/widget.json`

all first verify that a matching published public artifact record exists in
Convex. Only then do they load scoped snapshot content for rendering.

Disco also now exposes a host-resolution query so the Bun API can resolve a
hosted changelog page from a mapped host, which enables custom-domain-ready and
subdomain-ready hosting primitives.

Published artifact metadata now stores:

- hosted-page host mappings only for domain/subdomain-aware hosted pages
- path metadata for hosted page, feed JSON, widget JSON, and widget loader

## Alternatives

### Continue serving all public routes directly from snapshots

This would be simpler, but it would keep public delivery coupled to control
plane state and make it harder to reason about what is actually published.

### Persist full artifact payloads and serve only from stored blobs

That remains a good future option, especially with object storage and CDN
invalidation, but it is a larger infrastructure change than Disco needs right
now.

### Defer host-based resolution until full custom domain automation

That would postpone an important readiness primitive and make public-domain
testing less realistic in the meantime.

## Consequences

### Positive

- Public routes now align more closely with Disco's publish model.
- Unpublished or never-published projects are less likely to leak via public
  endpoints.
- Host-based routing primitives are now in place for custom domains and Disco
  subdomains.

### Negative

- Public route rendering still depends on current snapshot content after the
  artifact existence check; Disco has not yet moved to stored artifact payloads.
- Public route correctness now depends on artifact metadata remaining in sync
  with publish and hosted settings updates.

## Rollback

If this turns out to be too strict or too coupled, Disco can roll back by:

1. removing the artifact existence checks from public routes
2. reverting public host resolution to path-based routing only
3. continuing to serve public content directly from scoped snapshots

That would keep the hosted UI working, but at the cost of weaker publish
guarantees.

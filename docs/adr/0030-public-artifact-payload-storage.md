# ADR 0030: Public Artifact Payload Storage

## Context

Disco already tracked public artifact metadata for the hosted changelog page,
feed JSON, and widget JSON, but the Bun API still rebuilt those responses from
the current Convex snapshot on every request.

That meant public output could drift after syncs, draft edits, or other control
plane mutations even when no new publish had happened. It also weakened caching
semantics because the artifact record was effectively only a pointer, not the
published payload itself.

## Decision

Store the rendered public artifact payloads alongside their metadata and serve
them directly from the artifact record when available.

Specifically:

- extend `publicArtifacts` to store the rendered `body` for:
  - hosted page HTML
  - feed JSON
  - widget JSON
  - widget loader script
- compute stable `etag` values from the stored payload body
- make `syncPublicArtifacts()` the place where Disco renders and persists the
  published public outputs
- make Bun public routes serve stored artifact bodies first, with a temporary
  compatibility fallback to recompute when older records do not yet have bodies

## Alternatives

### Keep serving public output from the live snapshot

Rejected because it breaks the guarantee that the public surfaces reflect the
last approved publish.

### Add object storage immediately and store blobs there

Rejected for now because Convex-backed payload storage is enough to make the
artifact model durable and safe without adding another operational dependency in
this phase.

### Pre-render only metadata and rebuild on the edge

Rejected because it still leaves room for public drift and undermines cache
stability.

## Consequences

### Positive

- Public page/feed/widget output is now pinned to approved published content.
- Cached public responses have clearer semantics because they come from a stored
  payload plus etag.
- Disco is closer to being custom-domain/CDN-ready because public resolution no
  longer depends on live control-plane state for every request.

### Negative

- Public artifact storage now duplicates some data that also exists in the
  approved-entry model.
- Published payload generation logic has moved into the artifact sync path and
  must stay in sync with hosted rendering expectations.

## Rollback

If payload storage causes operational issues, retain the artifact metadata model
but serve reconstructed content again while keeping the schema field in place
for future retries. Do not remove the approved-entry source of truth.

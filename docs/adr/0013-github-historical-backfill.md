# ADR 0013: GitHub Historical Backfill

## Context

Disco Cloud can already sync from GitHub push compare ranges and recover missed
events from the last successful sync head. That covers current automation well,
but it still leaves a core onboarding gap: a newly connected repo cannot scan a
deeper historical window on demand to reconstruct older changelog coverage.

Without an explicit backfill mode, the control plane depends on recent webhook
coverage or a shallow recent-commit window, which is not strong enough for a
sellable hosted product.

## Decision

Add an explicit GitHub historical backfill path that:

- paginates GitHub commit listing beyond the first page
- bypasses compare-range recovery logic intentionally
- exposes a dedicated local API route for project backfill
- wires a small control-plane action for manual recovery of older history

The backfill route will reuse the existing GitHub refresh pipeline and
visibility/generation logic so Disco still produces deterministic feed output.

## Alternatives

### Treat manual sync as backfill

Rejected because manual sync is optimized for normal refresh behavior and should
continue to prefer compare ranges and sync recovery cursors.

### Add backfill only as a background job

Rejected for now because the highest-value gap is an operator-visible recovery
action during onboarding and support flows. A direct API and dashboard action is
the simplest product step.

### Clone repositories locally for backfill

Rejected because Disco Cloud is moving toward GitHub API-first ingestion for
hosted operation and should not regress toward local-git assumptions.

## Consequences

### Positive

- Customers can rebuild older history after install without relying on webhook
  completeness.
- Disco keeps one ingestion pipeline for compare sync, recovery sync, and
  explicit backfill.
- The control plane gains a concrete recovery action for support and onboarding.

### Negative

- Deep backfills may require more GitHub API calls, so rate-limit handling will
  matter more as hosted usage grows.
- The first implementation is still an operator-triggered action, not a fully
  scheduled background backfill workflow.

## Rollback

If backfill behavior proves too expensive or noisy, remove the dedicated route
and UI action while keeping pagination support in the GitHub API client. Manual
sync and compare-range recovery can continue operating without the explicit
backfill mode.

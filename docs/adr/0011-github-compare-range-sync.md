# ADR 0011: Prefer GitHub Compare-Range Sync for Push-Triggered Automation

## Context

Disco’s hosted automation can already regenerate changelog state from GitHub,
but until now it refreshed from a recent commit window only. That works as a
fallback, but it is less precise than the information GitHub already includes in
push webhooks: the `before` and `after` commit SHAs.

For shipped-boundary accuracy, Disco should use the narrowest trustworthy commit
range it already has before falling back to broader history scans.

## Decision

Disco will:

- persist `before` and `after` SHAs from GitHub push webhooks on the delivery
  record
- coalesce queued push deliveries for the connected repository into a single
  compare range
- prefer the GitHub compare API for queued sync jobs when that range exists
- fall back to the existing recent-commit listing strategy when the compare
  range is missing, incomplete, or unusable

## Alternatives

### 1. Keep using only recent commit listing

This is simpler, but it is less accurate and makes webhook-triggered sync feel
no different from a blind periodic refresh.

### 2. Store a separate sync cursor only in project metadata

That could help with missed events later, but it does not use the exact range
already provided by the active webhook delivery.

### 3. Wait for deploy correlation before improving sync depth

Deploy correlation remains important, but push-triggered compare ranges are a
high-value accuracy improvement that can ship independently.

## Consequences

- Push-triggered automation now has a more trustworthy commit boundary.
- Disco keeps the current fallback path, so first-run syncs and missing webhook
  data still work.
- Delivery records become more useful debugging artifacts because they carry the
  sync range that drove regeneration.
- A later missed-event recovery system can build on the same range-aware model
  instead of replacing it.

## Rollback

If compare-range sync causes issues, Disco can roll back by:

- removing stored compare SHAs from webhook delivery records
- restoring queued sync regeneration to the recent-commit listing flow only
- keeping webhook delivery logging and job orchestration intact

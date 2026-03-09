# ADR 0012: Persist a GitHub Sync Head Cursor for Missed-Event Recovery

## Context

Disco now supports compare-range sync from GitHub push webhook `before` and
`after` SHAs. That improves normal webhook-driven automation, but it does not
help when a webhook is delayed, dropped, or never delivered. In those cases,
Disco still needs a deterministic way to recover without jumping straight to a
blind recent-history scan.

The simplest trustworthy recovery input is the last successfully synced GitHub
head SHA.

## Decision

Disco will persist lightweight GitHub sync metadata in cloud state:

- `lastGitHubSyncHeadSha`
- `lastGitHubSyncAt`

When queued webhook deliveries do not provide a compare range, Disco will:

- fetch the latest branch head SHA
- compare it against `lastGitHubSyncHeadSha`
- use the GitHub compare API if the head changed
- fall back to the recent commit listing strategy only when no usable cursor is
  available

The same recovery logic will also power the manual project sync route.

## Alternatives

### 1. Keep no sync cursor and rely only on recent commit windows

This is simpler, but it makes missed-event recovery less precise and more likely
to drift from the actual shipped boundary.

### 2. Store a full historical sync ledger

That may be useful later for analytics or audit history, but it is much more
state than Disco needs for the current recovery problem.

### 3. Depend only on deploy events for recovery

Deploy correlation remains important, but GitHub commit recovery should still
work even when deploy signals are incomplete or absent.

## Consequences

- Disco can recover from missed GitHub events more deterministically.
- Manual “Sync project” now uses the same GitHub recovery path instead of a
  stale seeded feed.
- Cloud state metadata grows slightly, but the added fields are narrow and easy
  to migrate.
- Historical backfill beyond the last synced head is still a separate concern.

## Rollback

If the recovery cursor approach proves problematic, Disco can roll back by:

- removing `lastGitHubSyncHeadSha` and `lastGitHubSyncAt` from cloud metadata
- restoring manual sync and missed-event refresh to the recent-commit listing
  fallback only
- preserving compare-range sync for active webhook deliveries

# ADR 0026: Secure Channel Credentials and Worker Delivery

## Context

Disco's hosted control plane had reached an awkward middle state:

- Slack, Discord, and email delivery destinations were editable in the UI
- production channel publish actions were queued as worker jobs
- but secure delivery credentials were still either missing or implicitly tied to
  repo-era config assumptions
- and queued publish/delivery jobs needed a shared server path that could use
  those credentials safely

That left a real product gap in a core user journey: teams could configure
where updates should go, but Disco did not yet have a secure, role-bound way to
store delivery credentials and use them in the worker.

## Decision

Disco now stores secure channel credentials separately from the public project
snapshot and uses the Bun worker to consume them during queued delivery jobs.

The implementation shape is:

- Convex `channelCredentials` table for encrypted channel secrets and ownership
  metadata
- masked credential status and endpoint hints mirrored onto the visible channel
  model for the dashboard
- Bun API `/api/channels/:id/credentials` endpoint for secure credential
  updates, gated by server-side authorization
- channel credentials encrypted server-side using
  `DISCO_CHANNEL_CREDENTIALS_SECRET` when present, otherwise
  `DISCO_SESSION_SECRET`
- shared runtime config and public-artifact helpers used by both the Bun API
  and the worker
- worker delivery jobs resolve, decrypt, and apply channel credentials at
  execution time instead of depending on repo-era `disco.config` webhook
  settings

## Alternatives

### 1. Keep channel delivery credentials in `disco.config.json`

Rejected because hosted Disco needs per-workspace, per-project credentials and
must not require repo commits for every credential change.

### 2. Store raw credentials directly in the project snapshot

Rejected because the snapshot is intentionally frontend-visible and should never
contain raw secrets.

### 3. Make channel delivery synchronous inside the API

Rejected because publish and delivery need to remain durable, retryable, and
worker-friendly.

## Consequences

### Positive

- Slack/Discord delivery no longer depends on a repo-global webhook config
- queued channel delivery is now compatible with real hosted credentials
- the dashboard can show credential ownership and status without leaking secrets
- the API and worker share one runtime path for artifact sync and delivery

### Negative

- Disco now has another encrypted secret surface to manage in production
- local and hosted runtime paths must stay aligned on credential status metadata
- real delivery confidence still depends on live workspace credentials in
  staging/production

## Rollback

If this path proves problematic:

1. stop writing new records to `channelCredentials`
2. fall back to destination-only channel setup in the UI
3. disable worker-side credential resolution and rely on hosted channels that do
   not require secrets
4. keep the visible credential metadata fields in snapshots until the rollback
   is complete, then remove them in a follow-up migration

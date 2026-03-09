# ADR 0010: Use GitHub App Webhooks to Hydrate Onboarding and Gate Sync Jobs

## Context

Disco already had GitHub webhook verification and queued sync jobs, but the
behavior was still too generic for a production GitHub App flow:

- installation events did not update onboarding state
- installation repository changes did not reconcile selected repositories
- push events could queue sync work even when they were unrelated to the
  connected Disco project repo

That made webhook delivery visible, but not yet product-safe.

## Decision

Disco will make the GitHub webhook ingress path project-aware:

- `installation` and `installation_repositories` events update GitHub onboarding
  state directly
- installation payloads hydrate installation id, account metadata,
  repository-selection mode, and selected repositories
- `push` events queue sync jobs only when the webhook repository matches the
  connected Disco project repository
- unrelated or non-automated events are still recorded as deliveries, but with
  a “received/ignored” note instead of queued jobs

## Alternatives

### 1. Keep webhooks as a generic queue input

This is simpler, but it leaves onboarding stale and allows noisy or unrelated
payloads to trigger unnecessary automation.

### 2. Ignore installation webhooks and rely only on manual onboarding edits

This preserves the current UI, but it weakens Disco’s GitHub-native onboarding
story and creates more manual drift.

### 3. Build a full installation-level repository catalog first

That may happen later, but it is more scope than the current product journey
needs. Reusing the existing onboarding model gets the right user outcome now.

## Consequences

- Disco’s webhook ingress is now aligned with the actual connected project
  instead of acting like a generic event logger.
- Installation events become useful immediately for onboarding recovery and
  repository selection state.
- Push noise from unrelated repos is visible for debugging but no longer queues
  unnecessary sync and draft jobs.
- A future production queue/worker backend can preserve the same semantics even
  if the storage or runtime changes.

## Rollback

If this webhook behavior proves too opinionated, Disco can roll back by:

- removing the onboarding state update from installation events
- restoring unconditional push-job queuing
- keeping delivery logging and signature verification intact while the webhook
  policy is redesigned

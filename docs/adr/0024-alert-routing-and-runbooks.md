# ADR 0024: Alert Routing and Production Runbooks

## Context

Disco now emits structured logs, Sentry exceptions, OTEL spans, and
metric-shaped JSON events from the Bun API and worker. That is a solid
observability base, but it is not enough to operate the hosted product safely
unless there are:

- deployable alert policies for the highest-risk failure modes
- runbooks that map directly to those alerts
- deploy automation that keeps alert policy config in sync across staging and
  production

Without those pieces, Disco remains observable but not truly operable.

## Decision

Add alerting as code and pair it with explicit runbooks.

- create a reusable alert-policy builder under
  `src/server/monitoring/alert-policies.ts`
- add `scripts/sync-alert-policies.ts` to create or update Cloud Monitoring
  alert policies for Disco services
- wire alert sync into the Cloud Run deploy workflow when monitoring
  notification channels are configured
- add operator-facing runbooks for API failures, worker failures, publish
  failures, webhook signature failures, and deployment rollback
- enrich emitted worker and Stripe metrics so alert filters can target specific
  failure classes

## Alternatives

### Rely on Sentry only

This captures exceptions, but it does not cover deployable alert routing or give
operators a stable policy-as-code path for Cloud Run and webhook incidents.

### Manual alert creation in GCP

This is faster once, but it drifts over time, is harder to review, and breaks
the repo-as-source-of-truth model for production operations.

### Defer alerting until after launch

This would reduce immediate effort, but it would leave Disco without a credible
on-call posture during the exact period when operational surprises are most
likely.

## Consequences

### Positive

- staging and production can converge on the same alert policy definitions
- operators get runbooks tied directly to named alerts
- publish and webhook failures become easier to triage quickly

### Negative

- deploy workflow complexity increases slightly
- alert policies currently target the Bun API and worker runtime only; deeper
  provider-specific alerting can still be expanded later

## Rollback

If this approach proves noisy or difficult to maintain:

1. remove the deploy-time alert sync step
2. keep the runbooks and metric labels for manual operations
3. fall back to manually managed Cloud Monitoring policies until a better
   automated approach is ready

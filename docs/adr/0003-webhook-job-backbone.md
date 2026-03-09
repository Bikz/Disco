# ADR 0003: Webhook Ingress and Job Backbone

## Context

Disco is now GitHub-first in its hosted onboarding model, but the product still
depends too heavily on manual control-plane actions:

- draft generation is usually triggered by a person
- webhook deliveries are not modeled as first-class product events
- background work is not visible or replayable in the control plane

That makes Disco feel like a strong local prototype instead of a hosted product
teams can trust to keep changelogs fresh automatically.

## Decision

Disco will introduce a durable automation backbone in the shared Cloud model:

- webhook deliveries are stored explicitly
- webhook-triggered jobs are stored explicitly
- GitHub webhook deliveries enqueue queued jobs instead of doing heavy work in
  the request path
- queued jobs can be run and inspected through the local API harness and Convex
  runtime

The first implementation focuses on GitHub push deliveries and two job kinds:

- `sync-project`
- `generate-draft`

This is intentionally smaller than the final production architecture, but it
creates the correct product and data-flow shape now.

## Alternatives

### 1. Keep webhook handling implicit

Pros:

- lower implementation effort

Cons:

- no idempotency surface
- no operator visibility
- hard to evolve toward real workers and retries

### 2. Execute all automation inline during webhook receipt

Pros:

- fewer moving pieces in the short term

Cons:

- wrong production behavior for long-running work
- harder to debug and retry
- increases webhook timeout and reliability risk

### 3. Build a full external queue before modeling jobs in the app

Pros:

- closest to a final infra design

Cons:

- too much execution cost right now
- delays product-level visibility and local automation testing

## Consequences

### Positive

- Disco now has a clear automation contract shared across local API and Convex.
- Webhook deliveries and queued jobs become visible in the dashboard.
- The product can evolve toward verified ingress, retries, and external workers
  without changing the user-facing model again.

### Negative

- The first version still runs jobs in-process rather than in a dedicated
  worker runtime.
- GitHub API ingestion is still mocked by current local feed reuse during the
  sync job.

## Rollback

If this backbone proves too heavy for the current stage, Disco can roll back by:

- hiding the automation panel
- treating webhook deliveries as transient server logs again
- removing queued job state from snapshots

Because the change is additive around the hosted control plane, rollback would
not require changes to the generation engine or writeback artifacts.

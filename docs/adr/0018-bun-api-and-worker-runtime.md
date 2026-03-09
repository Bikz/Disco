# ADR 0018: Bun API and Worker Runtime

## Context

Disco had already grown beyond a local-only changelog generator. The repository
now includes:

- a Convex-backed collaboration model
- GitHub App automation and hosted auth scaffolding
- public changelog, feed, and widget routes
- background job concepts for sync, draft generation, publish, and delivery

The remaining runtime gap was operational: the product still leaned on a local
demo API and local side effects instead of a production service boundary.

## Decision

Disco now standardizes on a production runtime with three explicit layers:

- Vite/React frontend for the dashboard experience
- Bun API service for auth, webhooks, billing, and public hosted endpoints
- Bun worker process for durable background job execution

Convex is the durable backend of record for hosted runtime state, including
sessions, jobs, billing state, webhook deliveries, public artifacts, and cloud
project data.

The local demo server remains in the repo as a non-production harness only.

## Alternatives

### Keep the local demo API as the primary product runtime

This would preserve development speed, but it would leave production with the
wrong trust and durability model.

### Move everything into Convex HTTP actions only

This would reduce moving parts, but it would make GitHub OAuth, Stripe raw-body
webhook handling, public widget delivery, and long-running worker orchestration
harder to reason about operationally.

### Introduce a separate Node/Express stack

This would work, but Bun matches the existing repo runtime and keeps the deploy
surface simpler.

## Consequences

### Positive

- Disco has an explicit production boundary for auth, webhooks, billing, and
  public hosting.
- Worker execution can run independently from request handling.
- Convex remains the durable source of truth without keeping the entire product
  inside a single runtime abstraction.

### Negative

- There is now a two-runtime backend story to operate: Bun services plus Convex.
- Deployment and local environment setup need clearer documentation and CI.

## Rollback

If this runtime split proves too complex, Disco can roll back by:

1. disabling the Bun production API routes
2. returning to the local/demo API harness for development only
3. moving selected public or webhook routes into another server layer later

That rollback would keep the core changelog engine and Convex data model intact.

# ADR 0001: Convex Multi-Tenant Cloud State

## Context

Disco Cloud already has a strong local product loop, but the hosted runtime has been using a singleton-style Convex snapshot bridge. That is useful for bootstrapping, but it is not sufficient for a production SaaS because:

- workspaces and projects need explicit identity
- review and publish actions need user attribution
- GitHub onboarding will need a stable workspace/project target
- singleton state would force a deeper migration later

The repository already includes:

- multi-tenant domain types in `src/core/types.ts`
- a multi-entity schema in `convex/schema.ts`
- a first Convex-backed state path in `convex/cloud.ts`

## Decision

Disco will keep a snapshot-oriented Convex bridge in the near term, but it will no longer be singleton-oriented.

The hosted runtime will:

- scope cloud snapshots by workspace and project
- attach viewer context to the read model
- persist and query real workspace, membership, user, and project identities in Convex
- use that viewer context for review attribution and project selection

This is an incremental bridge strategy:

- keep the current `CloudState` reducer model intact
- make the hosted data path multi-tenant now
- normalize more of the draft/channel/subscriber state later as onboarding and jobs mature

## Alternatives

### 1. Keep the singleton snapshot bridge longer

Pros:

- lowest immediate effort

Cons:

- blocks real auth and project onboarding
- increases future migration cost
- leaks demo assumptions deeper into the product

### 2. Fully normalize all hosted state immediately

Pros:

- most "correct" long-term structure

Cons:

- high migration cost right now
- more likely to destabilize the product loop
- slows delivery of GitHub onboarding and hosted value

### 3. Abandon Convex and move directly to a separate Postgres backend now

Pros:

- clearer long-term infra posture for a traditional SaaS

Cons:

- large execution cost right now
- wastes the Convex work already landed
- slows product iteration before onboarding and writeback are production-ready

## Consequences

### Positive

- Hosted Disco gets real project/workspace boundaries now.
- GitHub auth and onboarding have a stable landing zone.
- UI can move from demo identity to attributable activity.
- We preserve the existing reducer and local fallback behavior.

### Negative

- The hosted model remains partially snapshot-oriented for a while.
- Some side effects still have to sync through the local API until writeback and secret-backed delivery move fully server-side.
- There will still be a later normalization step for analytics, jobs, and writeback records.

## Rollback

If this direction causes instability, Disco can temporarily fall back to the previous singleton snapshot behavior because:

- local API fallback remains intact
- the reducer-based `CloudState` model remains unchanged
- the app can still operate without Convex when `VITE_CONVEX_URL` is absent

Rollback would mean:

- restoring singleton snapshot lookup
- ignoring viewer/workspace/project selection in the hosted path
- keeping local fallback as the only supported runtime until the next hosted redesign

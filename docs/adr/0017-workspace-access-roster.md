# ADR 0017: Workspace Access Roster in Cloud Project State

## Context

Disco Cloud had viewer identity, role-aware authorization, reviewer assignment,
and durable workspace membership for the active user, but it still lacked a
product-facing representation of who else belongs to the workspace. That made
multi-user collaboration feel implicit instead of visible and manageable.

We needed a shared roster model that works in:

- the local API harness
- Convex-backed Cloud state
- the dashboard UI

without blocking on a full invite-system backend or external auth rollout.

## Decision

Disco now stores a lightweight workspace access roster on `CloudProject` as
`workspaceMembers`.

This roster is used for:

- showing active and invited teammates in the dashboard
- inviting teammates by name, email, and role
- editing roles for existing roster members
- keeping the current viewer synchronized into the roster during auth/session
  hydration

The roster is product state, not the authoritative auth provider source. Convex
still keeps real normalized users and workspace membership records, while the
project roster gives the app a stable collaboration surface in both local and
hosted paths.

## Alternatives

### Only use normalized Convex membership tables

This would work for hosted state, but it would leave the local API harness and
demo mode without a shared collaboration model, and it would block access UI on
full backend invite semantics.

### Keep roster as UI-only derived state

This would make team access ephemeral and inconsistent across sessions, which is
not acceptable for review workflows and role management.

### Add a full invitation domain model immediately

That would be a longer-term direction, but it is heavier than needed for the
current product slice. Disco needs a visible, durable team roster now.

## Consequences

### Positive

- Team membership is visible and editable across both local and hosted paths.
- The current viewer is always reconciled into the roster.
- The dashboard can support collaboration features without depending entirely on
  backend-specific normalized queries.

### Negative

- There is now a lightweight duplication between the project roster and the
  normalized hosted membership records.
- A future invitation system will need to reconcile against this product roster
  carefully.

## Rollback

If the roster model becomes too redundant or confusing, Disco can roll back by:

1. removing `project.workspaceMembers`
2. reverting roster invite/role mutations
3. deriving member UI directly from hosted membership records again

This would keep the auth and writeback model intact while removing the shared
roster layer.

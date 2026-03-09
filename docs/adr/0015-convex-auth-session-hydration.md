# ADR 0015: Convex Auth Session Hydration

## Context

Disco Cloud had a useful demo-session shell for attributable review and publish
actions, but the hosted path still depended on seeded viewer state instead of
server-truth authentication. Convex was already the primary hosted state layer,
and the repo needed an incremental way to:

- surface authenticated hosted identity from Convex
- claim demo-owned workspaces when the first real hosted user arrives
- preserve the explicit local/demo fallback path for development and tests

At this stage, Disco still does not have a full end-user hosted sign-in UI wired
to production credentials, so we needed a bridge that improves correctness
without breaking the existing local workflow.

## Decision

Disco now derives auth state at the Convex snapshot boundary and exposes it as a
`CloudAuthSnapshot` on every `CloudSnapshot`.

Key behaviors:

- `CloudState` remains auth-free and durable; auth is derived per request.
- Convex snapshots include auth metadata and distinguish hosted vs fallback
  viewer sources.
- When Convex sees an authenticated identity that is not yet bound to the
  current workspace, the React hook runs a hosted-identity sync mutation.
- Hosted-identity sync updates the viewer state, claims demo-owned workspaces
  when safe, and persists durable workspace membership.
- The dashboard session hook prefers hosted identity when Convex confirms it,
  and otherwise falls back to the existing demo session shell.

## Alternatives

### Block all hosted usage until full provider-backed auth ships

This would be the cleanest security posture, but it would also freeze progress
on the hosted product loop and break existing local/demo workflows that still
power most development and test coverage.

### Persist auth directly in `CloudState`

This would have mixed short-lived request auth with durable project state,
making it harder to reason about replay, persistence, and local test fixtures.

### Keep demo-session auth until the full provider integration is ready

This would have preserved today’s development ergonomics, but it would keep the
main hosted risk unresolved: Convex-backed Cloud would still not know whether a
viewer was actually authenticated.

## Consequences

### Positive

- Hosted runtime can now distinguish real authenticated users from demo
  operators.
- Workspace ownership can move forward from seeded fallback users to real hosted
  users safely.
- The app keeps working in local/demo mode with explicit fallback semantics.
- This sets up the next auth slice cleanly: provider-backed sign-in UI and
  stricter access gating.

### Negative

- Hosted auth is still partial until provider credentials and a true sign-in
  experience are wired in.
- There is more session branching in the UI while both hosted and demo flows
  coexist.

## Rollback

If this approach causes instability, Disco can roll back by:

1. removing `CloudSnapshot.auth`
2. reverting the Convex hosted-identity sync mutation
3. returning to demo-session-only dashboard identity resolution

This would restore the previous local-first behavior without affecting the core
generation engine or Git-backed publish artifacts.

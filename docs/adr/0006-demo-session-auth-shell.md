# ADR 0006: Demo Session Auth Shell Before Full Hosted Auth

## Context

Disco Cloud already has role-aware authorization and a rich review workflow,
but the frontend still bootstraps into a seeded viewer identity. That creates
two product problems:

- review, approval, and publish actions are attributed to a placeholder user
- there is no explicit signed-in or signed-out experience in the hosted app

We want to keep moving toward a real hosted auth flow without blocking current
product work on external auth credentials or a full provider rollout.

## Decision

Disco will introduce a demo session auth shell as the first hosted auth slice.

The shell will:

- add an explicit signed-in and signed-out state to the dashboard
- persist a local demo session in the browser
- sync the signed-in operator identity and role into Cloud state
- use that synced identity for review, approval, and publish attribution

This does not replace the future hosted auth provider. It creates the UX and
data-flow boundary that a real Convex-backed auth provider can plug into later.

## Alternatives

### 1. Wait for full hosted auth before changing the dashboard

Pros:

- avoids an interim auth layer

Cons:

- keeps the core review journey tied to a fake operator identity
- delays a clear signed-in experience

### 2. Jump directly to a full external auth integration

Pros:

- more production-complete end state

Cons:

- couples this slice to external provider setup and credentials
- increases risk and scope for a core journey polish pass

## Consequences

### Positive

- Review and publish history now reflect a named operator instead of a seeded
  placeholder.
- Disco gets a real auth UX boundary with minimal churn to the existing app and
  Cloud snapshot contract.
- The same viewer-sync path can later be driven by hosted auth instead of demo
  session state.

### Negative

- This slice is still demo auth, not the final production auth provider.
- Local session storage is not a substitute for real server-verified auth.

## Rollback

If the session shell causes issues, Disco can roll back by:

- removing the frontend session gate and sign-in panel
- stopping viewer-session sync mutations
- falling back to the existing seeded viewer behavior

Because the underlying Cloud state and review flows remain intact, rollback is
low risk.

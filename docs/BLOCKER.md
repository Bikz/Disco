# Blocker: Production Hosted Sign-In Requires Live Identity Provider Configuration

## What happened

Disco Cloud now has:

- Convex-backed auth snapshots
- hosted identity hydration and workspace claiming
- production-safe auth runtime modes
- hosted sign-in and sign-out URL support
- demo fallback preserved for local development

The remaining missing piece in the core hosted journey is a fully working,
provider-backed sign-in flow that can be exercised end to end in the dashboard
and validated against real hosted sessions.

## Why this blocks progress

At this point, the remaining work is not a purely local repo problem. To finish
the hosted auth journey safely, Disco needs real external identity-provider
configuration, including at least one of:

- a live Convex auth deployment wired to a real OIDC provider
- the provider choice Disco should standardize on for production
- sign-in/sign-out endpoints that are backed by real session issuance, not just
  placeholder URLs

Without that configuration, any further auth implementation would be speculative
and risk baking the wrong provider contract into the product.

Because user journey 1 ("sign in with GitHub / hosted identity and create a
project") is still incomplete, it would be a mistake to move on to unrelated
new features before this is resolved.

## What was tried

- Added Convex auth session metadata to Cloud snapshots.
- Added hosted identity hydration and durable workspace claiming.
- Added explicit hosted-auth runtime modes for production gating.
- Added hosted sign-in and sign-out URL support in the dashboard shell.
- Split the auth gate from the signed-in session card to make hosted vs demo
  flows coherent.
- Preserved demo fallback for local development and tests so the repo remains
  operable without external credentials.

These changes fully prepared Disco for real hosted auth, but they do not create
real provider sessions by themselves.

## Possible paths forward

1. **Provide real provider configuration**
   - Supply the production or staging Convex auth/OIDC configuration and the
     corresponding sign-in/sign-out endpoints.
   - Best path if the goal is to keep the current Convex auth direction.

2. **Choose and standardize a hosted provider contract**
   - If Convex auth should remain the long-term path, document the exact
     provider and deployment contract.
   - If a different hosted provider should own login, decide that before more
     auth code is added.

3. **Create a dedicated staging auth environment**
   - Stand up a staging Convex deployment with real OIDC credentials so the
     remaining auth journey can be finished and validated safely before
     production.

## Immediate next step once unblocked

Once real provider configuration exists, the next implementation slice should:

1. mount the real hosted auth provider in the dashboard
2. validate the full sign-in -> snapshot hydration -> workspace membership ->
   sign-out loop end to end
3. remove any remaining demo-only affordances from hosted-required environments

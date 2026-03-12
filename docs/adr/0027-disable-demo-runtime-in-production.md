# ADR 0027: Disable Demo Runtime in Production

## Context

Disco has two different runtime shapes:

- a hosted production path backed by the Bun API and Convex
- a local/demo path that keeps the repo usable without hosted credentials

That local path is valuable for OSS development, tests, and product iteration,
but it becomes dangerous in production. Before this change, a misconfigured
production frontend could silently fall back to the demo runtime, and the
legacy local API script could still be started with `NODE_ENV=production`.

That creates the wrong failure mode for a production SaaS:

- operators see fake seeded data instead of a clear configuration failure
- production can drift onto local-only code paths
- hosted auth and multi-tenant guarantees become ambiguous

## Decision

Disco now fails closed in production when no hosted backend is configured.

Specifically:

- `resolveDiscoCloudRuntime()` exposes a `production-misconfigured` mode when
  production has neither `VITE_CONVEX_URL` nor `VITE_DISCO_API_URL`
- the app renders an explicit operator-facing configuration error instead of
  booting the demo shell
- `useCloudProject()` routes that mode to a disabled hook that rejects all
  mutations
- `scripts/disco-cloud-api.ts` now throws immediately when
  `NODE_ENV === "production"`

Local/demo fallback remains available for development and tests only.

## Alternatives

### Keep demo fallback everywhere

Rejected because it hides real deployment errors and makes production trust
boundaries ambiguous.

### Crash the app with an uncaught error

Rejected because it produces a worse operator experience than an explicit,
actionable configuration screen.

### Remove the local runtime entirely

Rejected because the local/demo path still provides real value for OSS use,
tests, and product iteration.

## Consequences

- Production deployments now fail in a visible, intentional way when the
  hosted backend is missing.
- Local development remains flexible.
- Hosted auth and hosted data boundaries are clearer for operators and
  customers.
- The remaining runtime contract is now easier to document and support.

## Rollback

To roll back this decision:

1. remove `production-misconfigured` from `src/core/convex-runtime.ts`
2. route `useCloudProject()` back to the local/demo hook in all environments
3. remove the production guard from `scripts/disco-cloud-api.ts`

This would restore the prior permissive fallback behavior.

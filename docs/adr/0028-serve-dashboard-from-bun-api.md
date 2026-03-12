# ADR 0028: Serve the Dashboard Bundle from the Bun API

## Context

Disco’s hosted product is split between:

- a Vite/React dashboard
- a Bun API for auth, webhooks, billing, public surfaces, and hosted pages
- a Bun worker for background jobs

The public changelog routes were already served by the Bun API, but the
dashboard bundle itself was still treated like a separate concern. That left a
production gap:

- Cloud Run deployments could expose the API and public surfaces without
  reliably serving the dashboard shell
- the deploy workflow was not consistently injecting the `VITE_*` runtime
  values the built frontend needs in hosted environments

For a production SaaS, the shipped artifact must include both the control plane
and the public product surfaces.

## Decision

The Bun API now serves the built dashboard bundle from `dist/`:

- static Vite assets are served directly by the Bun API
- non-API, non-public app routes fall back to the built `index.html`
- public changelog/feed/widget routes keep their existing server-owned behavior
- deploy workflows now inject hosted `VITE_DISCO_API_URL`,
  `VITE_CONVEX_URL`, and `VITE_DISCO_AUTH_MODE`
- deploy workflows also pass `DISCO_CHANNEL_CREDENTIALS_SECRET` into both API
  and worker services

This keeps the dashboard and the product APIs on one hosted edge/runtime
boundary while preserving the dedicated worker for background execution.

## Alternatives

### Separate dashboard hosting

Rejected for now because it adds another deployment surface and more runtime
configuration drift while the product is still converging.

### Keep the dashboard development-only

Rejected because Disco Cloud is a sellable control plane product, not just a
public feed server.

### Move everything to a different framework first

Rejected because the current Vite dashboard is already production-worthy enough
to ship once it is served reliably.

## Consequences

- Production deploys now ship the real dashboard bundle alongside the API.
- Misconfigured deploys are easier to spot because the API owns the dashboard
  shell and runtime wiring.
- The Bun API becomes the single customer-facing HTTP surface for Disco Cloud.

## Rollback

To roll this back:

1. remove static bundle serving from `apps/api/server.ts`
2. delete the `src/server/static-app.ts` helper
3. stop injecting hosted `VITE_*` vars in `.github/workflows/deploy.yml`
4. move the dashboard back to a separate hosting surface

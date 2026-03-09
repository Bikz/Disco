# ADR 0016: Hosted Auth Runtime Modes

## Context

Disco Cloud now supports Convex-backed auth metadata and hosted identity
hydration, but the dashboard still needed a safe production toggle between:

- local/demo fallback for development
- optional hosted auth during migration
- required hosted auth for real deployments

Without an explicit runtime auth mode, production deployments could quietly fall
back to demo access even when hosted auth should be mandatory.

## Decision

Disco now supports explicit frontend auth runtime modes through environment
configuration:

- `demo-fallback`
- `hosted-optional`
- `hosted-required`

The Vite runtime resolves these modes from:

- `VITE_CONVEX_URL`
- `VITE_DISCO_AUTH_MODE`
- `VITE_DISCO_AUTH_SIGN_IN_URL`

Behavior:

- local runtime always stays in demo-fallback mode
- Convex-backed runtime can stay demo-fallback, expose optional hosted sign-in,
  or require hosted sign-in
- when hosted auth is required, the dashboard blocks demo sign-in and shows the
  hosted sign-in entry point instead

## Alternatives

### Always allow demo fallback

This keeps local development simple, but it is too risky for production because
it allows hosted deployments to run with the wrong trust model.

### Hard-switch all Convex deployments to required hosted auth

This would be safer, but it would make migration and local staging more brittle
while hosted auth setup is still being wired in.

### Put auth mode entirely on the server

Long term, server truth should still matter most, but the frontend needs an
explicit runtime contract now so the dashboard shell can present the correct
entry experience.

## Consequences

### Positive

- Production deployments can disable demo access explicitly.
- Local and staging environments can keep the faster demo fallback when needed.
- The dashboard UX can distinguish hosted-required vs demo-fallback behavior.

### Negative

- There is additional environment configuration to document and manage.
- Hosted auth remains partially configured until the real provider sign-in flow
  is fully wired.

## Rollback

If this adds unnecessary complexity, Disco can roll back by:

1. removing the runtime auth mode fields
2. reverting the dashboard to demo-fallback behavior everywhere
3. removing the new Vite auth mode environment variables

That would restore the previous mixed-mode behavior while leaving the underlying
Convex auth snapshot work intact.

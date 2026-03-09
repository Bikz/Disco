# ADR 0025: Hosted Deployment Smoke Validation

## Context

Disco's deploy workflow can now build, deploy Convex, roll out Cloud Run
services, and sync alert policies. That is not enough to call a deploy
"ship-ready" because it still only proves infrastructure changes were accepted.

The highest-value remaining operational gap is validating that the hosted
runtime is actually serving the core user journeys after deploy:

- API health
- GitHub sign-in redirect
- widget loader
- hosted changelog HTML
- public feed JSON

## Decision

Add a reusable hosted smoke-check module and run it in staging and production
deploy workflows after the API and worker are rolled out.

- `src/server/monitoring/smoke.ts` owns the smoke-check logic
- `scripts/smoke-hosted-runtime.ts` runs the checks from CI/CD
- `deploy.yml` now executes hosted smoke checks after deploy
- project-scoped public-route checks are enabled when
  `DISCO_SMOKE_WORKSPACE_SLUG` and `DISCO_SMOKE_PROJECT_SLUG` are configured

## Alternatives

### Rely on `/api/health` only

Too weak. It would not catch broken hosted pages, broken feed routes, or auth
redirect regressions.

### Use browser E2E for deploy validation

Higher fidelity, but heavier than needed for first-pass staging/prod confidence.
Disco needs a lightweight, repeatable smoke layer first.

### Skip deploy-time validation entirely

This leaves Disco in the state where deploy success can still hide a broken
hosted product surface.

## Consequences

### Positive

- staging and production deploys now validate customer-facing surfaces
- failures are caught immediately in the workflow that introduced them
- the smoke logic is testable outside of GitHub Actions

### Negative

- deploy workflows now depend on reachable hosted URLs
- public-route smoke validation is only as strong as the configured sample
  workspace/project fixture

## Rollback

If the smoke checks prove too brittle:

1. keep the reusable smoke module
2. narrow the workflow to health/auth/widget only
3. disable project-scoped hosted/feed checks until environment fixtures are more
   stable

# ADR 0019: Cloud Run and GitHub Actions Deployment Pipeline

## Context

Disco needs a repeatable way to ship a production Bun API and worker without
relying on manual workstation deploys. The product also needs a CI baseline that
matches the repo's local quality gates and Convex-backed runtime shape.

## Decision

Disco now documents and scaffolds a GitHub Actions based delivery pipeline:

- `ci.yml` runs install, Convex codegen, fast checks, production build,
  dependency audit, and secret scanning.
- `deploy.yml` deploys the Bun API and Bun worker to Google Cloud Run and runs a
  Convex deploy as part of staging and production release flows.

Cloud Run is the default runtime target for Bun services because it supports
containerized HTTP and worker processes with straightforward environment and
service separation.

## Alternatives

### No repository-level deploy workflow yet

This would keep the repo simpler, but it would slow down staging validation and
make production procedures too tribal.

### Vercel or Netlify for the full runtime

Those platforms are strong for frontend hosting, but Disco's Bun API, worker,
GitHub webhooks, and billing endpoints fit Cloud Run better.

### Convex-only deploy without Bun services

This would remove one deploy surface, but it would not cover the operational
needs around GitHub OAuth, Stripe raw-body verification, and worker process
control.

## Consequences

### Positive

- Disco has a clear CI baseline that matches local `bun run check:fast` plus a
  build.
- Staging and production deploys are explicit and reproducible.
- Cloud Run keeps API and worker concerns separate while sharing the same code
  repository.

### Negative

- The workflow depends on GitHub Actions secrets, Workload Identity, and Cloud
  Run service naming conventions being configured correctly.
- The current workflow is scaffolding and will still need environment-specific
  tuning once the hosted runtime is fully wired.

## Rollback

If this deployment path is not the right fit, Disco can roll back by:

1. removing the Cloud Run deploy workflow
2. keeping CI-only validation in GitHub Actions
3. moving deploy automation to another platform without changing the application
   runtime contracts

The Bun API/worker and Convex-first architecture can survive that rollback.

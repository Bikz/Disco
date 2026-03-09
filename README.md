# Disco

Disco turns shipped code into customer-facing changelogs.

It is built for SaaS teams that ship continuously and want a changelog workflow that is:

- Git-native
- deploy-aware
- reviewable before publish
- publishable across hosted pages, embeds, and team channels

Think "Mintlify for changelogs," not "an AI script that writes release notes."

## What Disco Is

Disco has three layers:

- `@disco/core`
  Git ingestion, filtering, deploy normalization, changelog generation, and output shaping.
- `disco` CLI
  Local and CI workflows for generate, preview, publish, backfill, config validation, and webhook delivery.
- Disco Cloud
  The hosted review-and-publish control plane for teams that want approvals, hosted changelog pages, distribution, and analytics.

## Why Teams Need It

Most changelogs fail for the same reasons:

- they are manually maintained
- they drift from what actually shipped
- they live in too many places
- they are not worth the ongoing effort

Disco solves that by making Git the source of truth, deploys the source of shipped-state, and review the source of trust before publish.

## What Ships Today

This repo already includes the core product foundation:

- reusable core contracts in `src/core`
- a stable CLI in `scripts/disco.ts`
- a modular generation subsystem with golden fixtures
- local Cloud API and publish smoke coverage
- durable writeback into Git-backed artifacts
- provider contracts for GitHub, GitLab, Vercel, Render, and generic webhooks
- PR enrichment support for generated entry links

## Product Model

Disco is opinionated about a few things:

- Git is the canonical content source
- deploy signals determine what actually shipped
- review happens in app, but approved state is written back to Git-backed artifacts
- one approved batch should publish everywhere

That means teams can review drafts in Disco Cloud, but approved output still lands in durable artifacts like:

- `src/data/generated-updates.json`
- `disco.entries.json`
- `disco.entries.yaml`

## Quickstart

1. Install dependencies

```bash
bun install
```

2. Create a local config

```bash
cp disco.config.example.json disco.config.json
```

3. Generate a local changelog feed

```bash
bun run generate
```

4. Run the local product runtime

```bash
bun run convex:dev
bun run api:dev
bun run worker:dev
bun run dev
```

5. Open the dashboard or hosted changelog surface

```bash
open http://localhost:5173
open http://localhost:8787/changelog/<workspace-slug>/<project-slug>
```

The local app now includes the Disco Cloud control plane, a production-shaped Bun
API surface, a background worker, and public hosted endpoints powered by the
same approved feed data.

`bun run api` / `scripts/disco-cloud-api.ts` remain development-only helpers.
Production deployments must use `bun run api:dev` against `apps/api/server.ts`
and a hosted Convex backend.

Operational commands:

```bash
bun run check
bun run alerts:sync
bun run smoke:hosted
```

## Production Runtime

Disco now runs as a Convex-first hosted product with three explicit runtime
layers:

- Vite/React frontend for the dashboard shell
- Bun API for auth, webhooks, billing, public feed delivery, and hosted pages
- Bun worker for durable background jobs like sync, draft generation, publish,
  and notification fanout

The Bun API now also serves the built dashboard bundle from `dist/` in hosted
deployments, so production Cloud Run rollouts expose both the control plane and
the public changelog surfaces from the same runtime boundary.

In production:

- GitHub OAuth is for human sign-in only
- GitHub App installation tokens are for repository access and writeback
- Convex is the durable system of record for hosted state
- the local disk-backed API remains development-only

## Convex Backend

Disco Cloud now supports a real Convex-backed collaboration state layer.

Install and run the Convex side locally:

```bash
bun run convex:dev
```

Frontend runtime binding:

```bash
export VITE_CONVEX_URL="https://<your-deployment>.convex.cloud"
export VITE_DISCO_API_URL="http://localhost:8787"
```

Hosted auth mode controls for the dashboard shell:

```bash
export VITE_DISCO_AUTH_MODE="required"
export VITE_DISCO_AUTH_SIGN_IN_URL="http://localhost:8787/api/auth/github/start"
export VITE_DISCO_AUTH_SIGN_OUT_URL="http://localhost:8787/api/auth/logout"
```

Supported values for `VITE_DISCO_AUTH_MODE`:

- `required`
  Demo access is disabled and Disco requires hosted sign-in.
- `optional`
  Hosted sign-in is available, but local/demo fallback still works.
- unset
  Disco keeps the current demo-fallback behavior.

Optional OIDC auth wiring for `convex/auth.config.ts`:

```bash
export CONVEX_OIDC_DOMAIN="https://accounts.google.com"
export CONVEX_OIDC_APPLICATION_ID="<your-google-client-id>"
```

What ships in this slice:

- `convex/schema.ts` models users, workspaces, memberships, projects, drafts, channels, subscribers, analytics, and delivery logs
- `convex/cloud.ts` exposes the first live Convex query/mutation surface for Disco Cloud snapshots, review flows, subscribers, analytics, setup state, and channel publishing metadata
- `convex/auth.config.ts` gives Disco a Convex auth-provider entry point
- the React app now mounts a Convex provider when `VITE_CONVEX_URL` is configured
- the app reads and mutates Disco Cloud state through Convex when `VITE_CONVEX_URL` is configured
- the dashboard can now require hosted sign-in in Convex-backed deployments instead of silently falling back to demo access
- the Bun API is the production edge for hosted auth, webhooks, billing, and
  public surfaces
- the local Disco API remains available as a harness for non-production tests
  and local-only flows

## Configuration

Create `disco.config.json` from `disco.config.example.json`.

Disco config covers:

- product identity
- bundling rules
- filtering heuristics
- repo provider metadata
- deploy correlation mode
- output paths and surfaces
- review and writeback preferences

Default writeback artifacts:

- `src/data/generated-updates.json`
- `disco.entries.json`
- `disco.entries.yaml`
- `.disco/cloud-state.json`

## Environment Variables

Use [`.env.example`](/Users/bikram/Developer/Disco/.env.example) as the source
of truth for local and hosted setup. The most important groups are:

- runtime: `DISCO_BASE_URL`, `DISCO_CONVEX_URL`, `DISCO_SESSION_SECRET`
- secure channel delivery: `DISCO_CHANNEL_CREDENTIALS_SECRET`
- frontend: `VITE_DISCO_API_URL`, `VITE_CONVEX_URL`, `VITE_DISCO_AUTH_*`
- GitHub OAuth: `GITHUB_OAUTH_CLIENT_ID`,
  `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_OAUTH_CALLBACK_URL`
- GitHub App: `DISCO_GITHUB_APP_ID`, `DISCO_GITHUB_APP_PRIVATE_KEY`,
  `DISCO_GITHUB_WEBHOOK_SECRET`
- billing: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
  `STRIPE_PRICE_ID_*`
- observability: `SENTRY_DSN`, `OTEL_EXPORTER_OTLP_ENDPOINT`
- hosted domains and ops: `DISCO_HOSTED_DOMAIN_TARGET`,
  `GCP_MONITORING_NOTIFICATION_CHANNELS`, `DISCO_RUNBOOK_BASE_URL`

AI enrichment:

```bash
export GOOGLE_GENERATIVE_AI_KEY="..."
```

Optional deploy webhook secret:

```bash
export DISCO_DEPLOY_WEBHOOK_SECRET="..."
```

Optional GitHub onboarding and hosted sync token for local development:

```bash
export DISCO_GITHUB_TOKEN="ghp_..."
```

`DISCO_GITHUB_TOKEN` is a local-development fallback only. Production Disco
Cloud uses GitHub App installation tokens for repository discovery, sync, and
writeback, and will fail closed if only `DISCO_GITHUB_TOKEN` is configured.

Optional GitHub App server credentials for installation-scoped access:

```bash
export DISCO_GITHUB_APP_ID="123456"
export DISCO_GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
```

Optional internal worker secret for production-style local testing:

```bash
export DISCO_INTERNAL_API_SECRET="replace-with-a-separate-worker-secret"
```

When `DISCO_GITHUB_APP_ID`, `DISCO_GITHUB_APP_PRIVATE_KEY`, and a project
installation id are available, Disco now prefers short-lived GitHub
installation access tokens over the static fallback token for repository
discovery, hosted sync, and GitHub writeback.

Hosted auth and runtime server requirements:

```bash
export DISCO_BASE_URL="http://localhost:8787"
export DISCO_CONVEX_URL="https://<your-deployment>.convex.cloud"
export DISCO_SESSION_SECRET="replace-with-a-long-random-secret"
export DISCO_CHANNEL_CREDENTIALS_SECRET="replace-with-a-second-long-random-secret"
export GITHUB_OAUTH_CLIENT_ID="..."
export GITHUB_OAUTH_CLIENT_SECRET="..."
export GITHUB_OAUTH_CALLBACK_URL="http://localhost:8787/api/auth/github/callback"
export DISCO_GITHUB_WEBHOOK_SECRET="..."
```

## CLI

Stable commands:

```bash
bun run api
bun run api:dev
bun run convex:dev
bun run convex:codegen
bun run convex:deploy
bun run worker:dev
bun run audit
bun run disco:init
bun run hooks:install
bun run check
bun run generate
bun run generate:preview
bun run generate:publish
bun run generate:backfill
bun run validate-config
bun run webhook:deliver
```

Behavior:

- `generate` refreshes the local feed without publishing or firing webhooks
- `generate:publish` generates and marks output as published now
- `generate:backfill` regenerates historical output without webhook delivery
- `validate-config` checks the local product contract before generation

## Hosted Endpoints

The production Bun API is designed to serve:

- `GET /api/health`
- `GET /api/me`
- `GET /api/auth/github/start`
- `GET /api/auth/github/callback`
- `POST /api/auth/logout`
- `POST /api/webhooks/github`
- `POST /api/webhooks/stripe`
- `GET /changelog/:workspaceSlug/:projectSlug`
- `GET /public/:workspaceSlug/:projectSlug/feed.json`
- `GET /public/:workspaceSlug/:projectSlug/widget.json`
- `GET /widget.js`

The React dashboard also includes an embed surface that shows the public JSON
feed URL, widget JSON URL, widget snippet, and iframe snippet for a project.

## Local Quality Gates

Disco relies on local checks first and GitHub Actions as a production safety
net.

```bash
bun run hooks:install
bun run check
```

- `bun run check:fast` runs typechecking, tests, and Biome checks
- `bun run check` runs the fast suite plus the production build
- `.githooks/pre-commit` runs `bun run check:fast`
- `.githooks/pre-push` runs `bun run check`
- generated and local artifacts are excluded from repo-wide Biome gates where appropriate

The repo now also includes:

- [`.github/workflows/ci.yml`](/Users/bikram/Developer/Disco/.github/workflows/ci.yml)
  for install, Convex codegen, fast checks, build, audit, and secret scanning
- [`.github/workflows/deploy.yml`](/Users/bikram/Developer/Disco/.github/workflows/deploy.yml)
  for staging and production Cloud Run + Convex deployment scaffolding

## Deployment Notes

The deploy workflow assumes:

- GitHub Actions OIDC is configured against Google Cloud Workload Identity
- `CONVEX_DEPLOY_KEY` is present in GitHub secrets
- Cloud Run service names and project settings are provided via repo variables
  and secrets
- API and worker are deployed from the same repo source with different Bun
  commands:
  - `bun run api:dev`
  - `bun run worker:dev`

This is intentionally scaffolding, not a one-click zero-config deployment. It
captures the expected production runtime shape without hardcoding one team's
cloud account into the repo.

## Architecture

The current shape is:

- `src/core/shared`
  browser-safe contracts, generation, filtering, outputs, provider metadata
- `src/core/server`
  API, storage, writeback, server-only repo provider resolution, enrichment
- `convex`
  Convex schema and auth/runtime scaffolding for the hosted product backend
- `scripts/generate-updates.ts`
  CLI-facing orchestration around the core pipeline
- `scripts/disco-cloud-api.ts`
  local hosted-control-plane API entrypoint only; disabled in production

## Current Product Direction

Disco is being built as:

- open-source core for trust and adoption
- hosted control plane for monetization
- public changelog and distribution surfaces for customer value

The near-term roadmap is:

- stronger hosted review and publish UX
- GitHub/GitLab writeback metadata and provider onboarding
- hosted changelog pages
- Slack/Discord distribution
- analytics and workspace/project management

## Planning Docs

Business and execution planning live in:

- [businessplan.md](/Users/bikram/Developer/Disco/businessplan.md)
- [build-and-ship-plan.md](/Users/bikram/Developer/Disco/build-and-ship-plan.md)

## Status

Disco is not just a concept anymore. It already has:

- local generate-to-publish coverage
- API transport smoke coverage
- provider adapter tests
- generation golden fixtures
- Git-backed writeback artifacts

The next step is turning that foundation into the first sellable hosted experience.

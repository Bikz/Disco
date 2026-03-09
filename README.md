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

4. Run the local Cloud API and app

```bash
bun run api
bun run dev
```

5. Open the hosted changelog surface

```bash
open http://localhost:5173/changelog/<your-project-slug>
```

The local app now includes both the Disco Cloud control plane and a public hosted changelog route powered by the same approved feed data.

## Convex Backend

Disco Cloud now supports a real Convex-backed collaboration state layer.

Install and run the Convex side locally:

```bash
bun run convex:dev
```

Optional frontend runtime binding:

```bash
export VITE_CONVEX_URL="https://<your-deployment>.convex.cloud"
```

Optional hosted auth mode controls for the dashboard shell:

```bash
export VITE_DISCO_AUTH_MODE="required"
export VITE_DISCO_AUTH_SIGN_IN_URL="https://auth.disco.test/sign-in"
export VITE_DISCO_AUTH_SIGN_OUT_URL="https://auth.disco.test/sign-out"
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
- the local Disco API is still used for Git/writeback side effects like draft approval and hosted settings commits, so the Git-backed source of truth remains intact while the Cloud state moves to Convex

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

`DISCO_GITHUB_TOKEN` is currently used by the local Cloud API for GitHub
repository discovery, API-backed sync, and hosted writeback flows while the full
installation-token lifecycle is still being wired.

Optional GitHub App server credentials for installation-scoped access:

```bash
export DISCO_GITHUB_APP_ID="123456"
export DISCO_GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
```

When `DISCO_GITHUB_APP_ID`, `DISCO_GITHUB_APP_PRIVATE_KEY`, and a project
installation id are available, Disco now prefers short-lived GitHub
installation access tokens over the static fallback token for repository
discovery, hosted sync, and GitHub writeback.

## CLI

Stable commands:

```bash
bun run api
bun run convex:dev
bun run convex:codegen
bun run convex:deploy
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

## Local Quality Gates

Disco is designed to rely on local checks instead of GitHub Actions minutes.

```bash
bun run hooks:install
bun run check
```

- `bun run check:fast` runs typechecking, tests, and Biome checks
- `bun run check` runs the fast suite plus the production build
- `.githooks/pre-commit` runs `bun run check:fast`
- `.githooks/pre-push` runs `bun run check`
- generated and local artifacts are excluded from repo-wide Biome gates where appropriate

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
  local hosted-control-plane API entrypoint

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

# Disco

Disco is the Git-native changelog system for teams that ship continuously.

The product direction is simple:

- `@disco/core` turns Git and deploy signals into customer-facing changelog data
- the `disco` CLI makes local, CI, and manual workflows reliable
- Disco Cloud acts as the review, publish, and distribution control plane

Think "Mintlify for changelogs" rather than "a prettier release-notes script."

## What Ships Today

This repo now includes the foundational layers for that product shape:

- a reusable core contract layer in `src/core`
- a stable CLI surface in `scripts/disco.ts`
- the existing generator preserved as the Git-native pipeline engine
- a Vite app reframed as a Disco Cloud product prototype

## Product Model

Disco is opinionated around a few rules:

- Git is the canonical content source
- deploy signals determine what actually shipped
- app review does not replace repo-backed truth
- publish fans out to hosted pages, embeds, and notification channels

That means teams can review drafts in Disco Cloud, but approved output still lands in Git-backed artifacts such as `changelog-feed.json` or `disco.entries.json`.

## Core Contracts

The shared product schema lives in `src/core/types.ts` and now models:

- repo providers: GitHub, GitLab, local Git
- deploy providers: Vercel, Render, generic webhook, git-only fallback
- review and writeback modes
- hosted control-plane objects like workspaces, projects, draft batches, review decisions, and output channels
- a stable public feed contract with `publishedAt`, `deploy`, and `links`

## Configuration

Create a local `disco.config.json` by copying `disco.config.example.json`.

The config now covers:

- product identity
- bundling rules
- filtering heuristics
- repo provider metadata
- deploy correlation mode
- output surfaces
- review and writeback preferences

Default writeback artifacts:

- `src/data/generated-updates.json` for the public feed
- `disco.entries.json` as the canonical approved-entry artifact
- `disco.entries.yaml` as the derived human-friendly mirror
- `.disco/cloud-state.json` for local Disco Cloud state

### Environment Variables

AI enrichment:

```bash
export GOOGLE_GENERATIVE_AI_KEY="..."
```

Optional deploy webhook secret:

```bash
export DISCO_DEPLOY_WEBHOOK_SECRET="..."
```

## CLI

Disco now exposes a stable command surface:

```bash
bun run api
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

Command behavior:

- `generate` refreshes the local feed without publishing or firing webhooks
- `publish` generates and marks the output as published now
- `backfill` regenerates historical output without webhook delivery, and accepts `--publish-at` for explicit timestamps

Or call the CLI directly:

```bash
bun run ./scripts/disco.ts generate
```

For the local Disco Cloud backend prototype, run:

```bash
bun run api
```

When a draft is approved through the local API, Disco now persists cloud state,
regenerates the approved-entry artifacts, rebuilds the public feed, and creates
a local Git commit on the configured writeback branch.

## Local Quality Gates

Disco is set up to rely on local checks instead of GitHub Actions minutes.

```bash
bun run hooks:install
bun run check
```

- `bun run check:fast` runs typechecking, tests, and Biome checks
- `bun run check` runs the fast suite plus the production build
- `bun test` now includes a temp-workspace smoke test for `generate -> draft -> approve -> writeback -> commit`
- `.githooks/pre-commit` runs `bun run check:fast`
- `.githooks/pre-push` runs `bun run check`
- generated/local artifacts such as `.disco/cloud-state.json`, `disco.config.json`, `disco.entries.*`, and `src/data/generated-updates.json` are excluded from Biome-based local gates
- set `DISCO_SKIP_LOCAL_CHECKS=1` only when you intentionally need to bypass the hooks

## Feed Model

Generated output now follows the Disco product feed contract:

- `project`
- `overview`
- `entries[]`
- `entry.deploy`
- `entry.links`

This keeps the OSS core, hosted app, embeds, and webhook outputs aligned on the same schema.

## Architecture Notes

`scripts/generate-updates.ts` is still the current generation engine, but it now sits on top of shared core contracts instead of defining the whole world internally.

The next step after this foundation is to continue moving more pipeline logic into dedicated core modules:

- ingestion
- filtering
- generation
- output
- provider adapters
- hosted APIs

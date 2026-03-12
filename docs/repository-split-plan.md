# Disco Repository Split Plan

## Summary

Disco should be split into **two repositories**:

1. **`disco`** (public / open-core)
2. **`disco-cloud`** (private / hosted SaaS)

The split should happen in **two stages**:

1. **Internal boundary cleanup inside the current repo**
2. **History-preserving extraction into two repos**

Do not start by copying files manually into two new repos. That creates
confusing history, duplicate ownership, and brittle package boundaries. The
correct path is:

- first make the module boundaries explicit in this repo
- then use `git mv` and history-preserving extraction
- then cut the public/private repos from those clean boundaries

## Desired End State

## Repository 1: `disco` (public)

This becomes the open-source product.

Contents:

- `@disco/core`
- `disco` CLI
- optional `@disco/widget`
- examples
- public docs
- public CI

It should let users:

- generate changelogs locally
- preview output locally
- validate config
- run in CI
- consume feed and widget contracts

It should **not** contain:

- Disco Cloud dashboard
- Bun API
- Convex backend
- billing
- OAuth/GitHub App hosted lifecycle
- secure multi-tenant delivery/runtime logic

## Repository 2: `disco-cloud` (private)

This becomes the hosted SaaS runtime.

Contents:

- dashboard frontend
- Bun API
- Bun worker
- Convex schema/functions
- auth/session layer
- GitHub App onboarding
- hosted publishing and delivery
- billing and entitlements
- operator runbooks and deploy workflows

It should depend on the public `disco` packages instead of owning duplicated
engine logic.

## Key Decision

Keep the **current `Disco` repository as the future public repo**.

Reason:

- the brand/repo name already matches the open-core product
- the current README and docs already describe Disco as engine + CLI + Cloud
- the OSS-facing trust wedge should live at the canonical top-level repository

Create a **new private repo** for `disco-cloud`, then extract hosted code into
it.

## Current File-Level Split

## Move to the public `disco` repo

### Core engine and schemas

- `/Users/bikram/Developer/Disco/src/core/config.ts`
- `/Users/bikram/Developer/Disco/src/core/filtering.ts`
- `/Users/bikram/Developer/Disco/src/core/generation.ts`
- `/Users/bikram/Developer/Disco/src/core/generation/`
- `/Users/bikram/Developer/Disco/src/core/enrichment.ts`
- `/Users/bikram/Developer/Disco/src/core/ingestion.ts`
- `/Users/bikram/Developer/Disco/src/core/output.ts`
- `/Users/bikram/Developer/Disco/src/core/providers.ts`
- `/Users/bikram/Developer/Disco/src/core/pull-requests.ts`
- `/Users/bikram/Developer/Disco/src/core/publish.ts`
- `/Users/bikram/Developer/Disco/src/core/shared.ts`
- `/Users/bikram/Developer/Disco/src/core/types.ts`
- `/Users/bikram/Developer/Disco/src/lib/types.ts`

### CLI and local workflows

- `/Users/bikram/Developer/Disco/scripts/disco.ts`
- `/Users/bikram/Developer/Disco/scripts/generate-updates.ts`
- `/Users/bikram/Developer/Disco/disco.config.example.json`

### Public examples and sample output

- `/Users/bikram/Developer/Disco/src/data/generated-updates.json`
- `/Users/bikram/Developer/Disco/src/core/fixtures/generation/`

### Public tests

- `/Users/bikram/Developer/Disco/src/core/config.test.ts`
- `/Users/bikram/Developer/Disco/src/core/filtering.test.ts`
- `/Users/bikram/Developer/Disco/src/core/generation.test.ts`
- `/Users/bikram/Developer/Disco/src/core/generation.golden.test.ts`
- `/Users/bikram/Developer/Disco/src/core/output.test.ts`
- `/Users/bikram/Developer/Disco/src/core/providers.test.ts`
- `/Users/bikram/Developer/Disco/src/core/pull-requests.test.ts`

### Public docs

- `/Users/bikram/Developer/Disco/README.md`
- `/Users/bikram/Developer/Disco/businessplan.md`
- `/Users/bikram/Developer/Disco/docs/open-source-strategy.md`
- public-facing portions of:
  - `/Users/bikram/Developer/Disco/docs/adr/0031-open-core-product-boundary.md`
  - future package/docs material

## Move to the private `disco-cloud` repo

### Hosted backend

- `/Users/bikram/Developer/Disco/apps/api/`
- `/Users/bikram/Developer/Disco/convex/`
- `/Users/bikram/Developer/Disco/src/server/`
- `/Users/bikram/Developer/Disco/scripts/disco-worker.ts`
- `/Users/bikram/Developer/Disco/scripts/smoke-hosted-runtime.ts`
- `/Users/bikram/Developer/Disco/scripts/sync-alert-policies.ts`

### Hosted dashboard

- `/Users/bikram/Developer/Disco/src/App.tsx`
- `/Users/bikram/Developer/Disco/src/main.tsx`
- `/Users/bikram/Developer/Disco/src/components/`
- `/Users/bikram/Developer/Disco/src/hooks/`
- `/Users/bikram/Developer/Disco/src/styles/`
- `/Users/bikram/Developer/Disco/src/data/disco-cloud.ts`
- `/Users/bikram/Developer/Disco/index.html`
- `/Users/bikram/Developer/Disco/vite.config.ts`
- `/Users/bikram/Developer/Disco/public/`

### Hosted control-plane and runtime core

- `/Users/bikram/Developer/Disco/src/core/authorization.ts`
- `/Users/bikram/Developer/Disco/src/core/channel-publishers.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-api.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-auth.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-automation.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-client.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-publish.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-state.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud-store.ts`
- `/Users/bikram/Developer/Disco/src/core/cloud.ts`
- `/Users/bikram/Developer/Disco/src/core/convex-runtime.ts`
- `/Users/bikram/Developer/Disco/src/core/entitlements.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-app-auth.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-repositories.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-writeback-pr.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-writeback.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github.ts`
- `/Users/bikram/Developer/Disco/src/core/server-providers.ts`
- `/Users/bikram/Developer/Disco/src/core/server-webhooks.ts`
- `/Users/bikram/Developer/Disco/src/core/server.ts`
- `/Users/bikram/Developer/Disco/src/core/storage.ts`
- `/Users/bikram/Developer/Disco/src/core/writeback.ts`

### Hosted tests

- all cloud, server, auth, publish, storage, worker, and API tests

### Hosted docs and runbooks

- `/Users/bikram/Developer/Disco/docs/runbooks/`
- `/Users/bikram/Developer/Disco/docs/BLOCKER.md`
- all hosted/runtime ADRs:
  - `0001` through `0030`, except the public/open-core ones we intentionally
    republish in summarized form
- `/Users/bikram/Developer/Disco/plan.md`
- `/Users/bikram/Developer/Disco/POST_PLAN_REVIEW.md`
- `/Users/bikram/Developer/Disco/build-and-ship-plan.md`
- `/Users/bikram/Developer/Disco/landing-page-copy.md`

## Gray-Area Modules That Must Be Split First

These files cannot move as-is. They need to be split before repository
extraction.

### `/Users/bikram/Developer/Disco/src/core/output.ts`

Split into:

- public:
  - feed shaping
  - widget payload generation
  - public schema builders
- private:
  - hosted page model projection
  - hosted branding/channel surface projection

### `/Users/bikram/Developer/Disco/src/core/publish.ts`

Split into:

- public:
  - artifact assembly helpers
- private:
  - hosted publish orchestration

### `/Users/bikram/Developer/Disco/src/core/writeback.ts`

Split into:

- public:
  - local file artifact creation
- private:
  - hosted writeback orchestration
  - GitHub writeback integration

### `/Users/bikram/Developer/Disco/src/core/providers.ts`

Keep the generic provider contracts public, but move hosted provider runtime
resolution and cloud-specific normalization to `disco-cloud`.

### `/Users/bikram/Developer/Disco/src/core/types.ts`

Split into:

- public:
  - feed, entries, config, provider, artifact, widget contract types
- private:
  - workspace, members, billing, jobs, sessions, hosted channels, analytics,
    delivery logs, webhook deliveries

## Target Repo Structures

## Public repo: `disco`

```text
disco/
  packages/
    core/
    cli/
    widget/              # optional in first pass
  examples/
    basic/
    github-actions/
    vercel/
  docs/
    getting-started.md
    config.md
    feed-schema.md
    widget.md
  scripts/
    release-open-core.sh # optional later
  package.json
  README.md
  LICENSE
  CONTRIBUTING.md
```

## Private repo: `disco-cloud`

```text
disco-cloud/
  apps/
    web/
    api/
  workers/
    publish-worker/
  convex/
  packages/
    cloud-shared/
  docs/
    runbooks/
    adr/
  package.json
  README-internal.md
```

## Execution Phases

## Phase 0: Freeze the boundary decision

### Goal

Stop architectural drift before moving files.

### Tasks

- finalize the public/private module map
- mark which docs remain public
- decide package names:
  - `@disco/core`
  - `disco`
  - optional `@disco/widget`
- decide private repo name:
  - `disco-cloud`

### Exit criteria

- repo split ADR approved
- file-level movement map accepted

## Phase 1: Make boundaries explicit in the current repo

### Goal

Refactor the current repo so the eventual split is mechanical.

### Tasks

1. Create package folders inside the current repo:
   - `packages/core`
   - `packages/cli`
   - `packages/widget` if needed
   - `apps/web`
   - `apps/api`
   - `workers/disco-worker`

2. Use `git mv` to move files into those folders while still in one repo.

3. Replace cross-boundary imports:
   - hosted code imports `@disco/core`
   - public packages never import from `convex`, `src/server`, or hosted UI

4. Split gray-area files before extraction.

5. Add separate package-level tests:
   - public package tests
   - hosted package tests

### Exit criteria

- one-repo monorepo works with explicit public/private boundaries
- public packages build without hosted runtime deps
- hosted apps build against `@disco/core`

## Phase 2: Create the new private repo

### Goal

Stand up `disco-cloud` without breaking development.

### Tasks

1. Create a new private repository: `disco-cloud`.
2. Copy the fully refactored monorepo as the starting point.
3. Delete public-only packages and docs from the private repo.
4. Replace local package references with:
   - workspace refs initially, or
   - git dependency to the public repo, then
   - published package refs once `@disco/core` is released
5. Keep CI, deploy, runbooks, Convex, Bun API, and worker in the private repo.

### Exit criteria

- `disco-cloud` runs independently
- hosted runtime depends on `@disco/core`, not copied engine code

## Phase 3: Clean the public repo

### Goal

Turn the current repo into the true open-source product.

### Tasks

1. Remove hosted-private folders:
   - `apps/api`
   - `convex`
   - `src/server`
   - hosted dashboard code
   - hosted runbooks and internal ADRs
2. Rewrite the README for OSS-first usage.
3. Add LICENSE and CONTRIBUTING.
4. Publish public docs and examples.
5. Ensure package install/build/test story is clean for outsiders.

### Exit criteria

- the public repo contains no private runtime secrets, hosted deploy logic, or
  Cloud-only operator docs
- the public repo stands alone as a credible OSS product

## Phase 4: Preserve history cleanly

### Goal

Avoid losing authorship and movement history.

### Recommended approach

Do the internal file moves first with `git mv`, then extract history.

Preferred extraction methods:

- for the public repo cleanup:
  - stay on the current repo and remove hosted-private code over time
- for the private repo creation:
  - clone from the refactored monorepo state
  - use `git filter-repo` or a fresh initial import depending on whether
    history fidelity for private code matters

### Recommendation

Use **full-history carry-forward into the private repo** if possible.

Why:

- internal hosted debugging benefits from older ADRs and commit history
- you already have substantial hosted-runtime evolution in this repo

If speed matters more than perfect history, it is acceptable to:

- seed `disco-cloud` from the refactored monorepo HEAD
- keep the old combined repo history archived internally

## Phase 5: Package and release the public repo

### Goal

Make the OSS side real, not just a filtered copy of the current codebase.

### Tasks

- publish `@disco/core`
- publish `disco` CLI
- add versioning and changelog for the OSS packages
- add example workflows
- add issue templates and contribution guidelines

### Exit criteria

- someone outside the company can install and use Disco without touching hosted
  code

## Phase 6: Update hosted runtime to consume the public packages

### Goal

Make `disco-cloud` a true consumer of the OSS engine.

### Tasks

- replace any duplicated engine logic with `@disco/core`
- lock version ranges
- add a release/update workflow from public repo to private repo
- add contract tests that ensure Cloud still works against released core

### Exit criteria

- hosted repo has no copied engine fork unless explicitly temporary and tracked

## Detailed Migration Order

Follow this order exactly.

1. Split `types.ts`, `output.ts`, `publish.ts`, and `writeback.ts`
2. Move public engine code into `packages/core`
3. Move CLI into `packages/cli`
4. Move hosted frontend/API/worker into `apps/*` and `workers/*`
5. Fix imports and builds
6. Add monorepo scripts
7. Run full checks
8. Create `disco-cloud` repo from the refactored monorepo
9. Remove hosted-only code from the public repo
10. Publish `@disco/core` and `disco`

Do not create the second repo before step 7.

## Acceptance Checklist

### Public repo

- no hosted secrets or hosted runtime code remain
- `bun install`
- `bun run test`
- `bun run build`
- `bun run disco --help`
- `bun run generate`
- docs explain local-only and CI usage

### Private repo

- hosted auth still works
- Bun API still runs
- worker still runs
- Convex schema/functions still run
- GitHub App onboarding still works
- publish/writeback still works against released `@disco/core`

## Risks

### Risk: too much coupling between core and cloud

Mitigation:

- do the in-repo package split first
- ban private imports from public packages

### Risk: public package APIs churn too fast

Mitigation:

- keep the public surface intentionally small
- treat `@disco/core` as a product, not just a folder

### Risk: two repos slow iteration

Mitigation:

- use a clear release workflow from `disco` to `disco-cloud`
- keep shared contracts in public packages only

### Risk: docs and ADRs leak private hosted details

Mitigation:

- explicitly curate docs before the public cut
- move sensitive runbooks and runtime ADRs into `disco-cloud`

## Immediate Next Execution Slice

The first actual engineering slice should be:

1. introduce `packages/core` and `packages/cli`
2. move open-core files there with `git mv`
3. split `src/core/types.ts` into public and hosted domains
4. split `src/core/output.ts` into public output builders and hosted surface
   projection
5. update imports and local scripts until the monorepo still passes:
   - `bun run check`
   - `bun run build`

Only after that should we create the second repository.

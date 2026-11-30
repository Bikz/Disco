# Public API Pruning Plan

## Why This Exists

Disco’s OSS package split is now structurally correct:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`
- `@discologs/js`
- `disco`

The remaining problem is **surface area**, not package shape.

During the monorepo-to-two-repo split, the public barrels kept exporting a wide
set of low-level helpers so we could move quickly without breaking
`Disco-Cloud`. That helped the split land safely, but it leaves the OSS
contract broader than it should be.

This plan defines how to prune the public API without breaking the private
hosted repo.

## Product Goal

The public repo should be easy to understand:

- `disco`
  - easiest way to generate a changelog feed from a repo
- `@disco/core`
  - stable programmatic engine
- `@disco/core/node`
  - stable Node-only local automation helpers
- `@disco/core/types`
  - stable contracts for feed/config/provider usage
- `@discologs/js`
  - stable browser/app client for consuming published artifacts

It should **not** expose the internal helper graph we accumulated while
building Disco Cloud.

## Audit Summary

### What OSS users actually need

From the current docs, examples, CLI, and package smoke tests, the real public
use cases are:

1. run `disco generate` in CI or prebuild
2. programmatically filter commits and bundle entries
3. shape feed/widget payloads
4. validate config and resolve local output paths
5. optionally deliver Slack/Discord webhooks

### What is currently over-exposed

The public barrels still expose:

- low-level writeback git helpers
- provider factory internals and no-op publishers
- parsing helpers that are implementation details
- narrative helper internals indirectly reachable through broad exports
- more node helpers than the docs actually promise

### Biggest private-repo coupling risk

`Disco-Cloud` still has broad pass-through wrappers like:

- `src/core/shared.ts`
- `src/core/filtering.ts`
- `src/core/generation.ts`
- `src/core/output.ts`
- `src/core/ingestion.ts`
- `src/core/config.ts`
- `src/core/server-providers.ts`
- `src/core/publish.ts`

Those currently re-export `@disco/core` or `@disco/core/node` wholesale. That
means we cannot safely shrink the OSS contract until `Disco-Cloud` switches to
explicit imports.

## Target Public Contract

## `@disco/core`

Keep public:

- `getVisibilityRules`
- `isCustomerVisible`
- `bundleCommits`
- `inferShippingIntensity`
- `getDayKey`
- `buildWidgetSurfaceModel`
- `buildWebhookLines`
- `buildSlackWebhookBody`
- `buildDiscordWebhookBody`
- `resolveWebhookFormat`
- `attachPullRequestLinks`
- `buildPullRequestUrl`
- `detectRepoProviderFromUrl`
- `detectDeployProviderFromUrl`
- `collectChangelogEvidence`
- `generateChangelogEntriesFromEvidence`
- `bundleEvidence`
- `rewriteChangelogEntriesWithAI`
- `validateGeneratedChangelogEntry`
- `getGeneratedChangelogEntryJsonSchema`
- `parseConventionalCommit`
- `validateConventionalCommit`
- `mapCommitTypeToChangelogCategory`
- `mapCategoryToKeepAChangelogSection`

Keep public types:

- `DiscoConfig`
- `DiscoFeed`
- `DiscoEntry`
- `RepoCommitRecord`
- `RepoPullRequestRecord`
- `DeployEvent`
- provider interfaces and provider-kind enums
- feed/widget/output contract types

Deprecate from public shared barrel:

- provider factory helpers such as `createGithubRepoProvider()`
- `resolveRepoProvider()`
- `resolveDeployProvider()`
- `createNoopPublisher()`

Rationale:
Consumers should depend on provider contracts and top-level helpers, not our
concrete runtime assembly helpers.

## `@disco/core/node`

Keep public:

- `DEFAULT_CONFIG`
- `mergeConfig`
- `loadDiscoConfig`
- `validateDiscoConfig`
- `buildExampleConfig`
- `resolveConfiguredOutputPath`
- `resolveApprovedEntriesPath`
- `resolveApprovedEntriesYamlPath`
- `resolveProjectSettingsPath`
- `enrichWithAI`
- `deliverWebhook`
- local git ingestion helpers needed by the CLI
- local artifact read/write helpers that are part of the documented OSS flow

Move out of the documented stable surface and eventually hide:

- `ensureCleanWriteback`
- `commitWriteback`
- `ensureWritebackBranch`
- `parseCommitRecord`
- `parseSubject`
- `resolveServerRepoProvider`
- broad provider/server assembly helpers

Rationale:
These are useful implementation pieces, but they are not part of the real OSS
user journey we want to support.

## `@disco/core/types`

Keep public:

- config, feed, entry, provider, deploy, approved-entry, and widget-related
  types

Do not add:

- auth/session/billing/job/analytics/delivery-log/workspace models

Those belong only in `Disco-Cloud`.

## Required Private-Repo Changes First

Before pruning the OSS exports, do this in `Disco-Cloud`:

1. replace broad `export * from '@disco/core'` wrappers with explicit imports
2. replace broad `export * from '@disco/core/node'` wrappers with explicit
   imports
3. introduce small local facades in `Disco-Cloud` for hosted-only convenience
4. stop depending on OSS implementation details by name if they are not in the
   documented public contract

Example:

- `src/core/shared.ts` in `Disco-Cloud` should stop being a barrel re-export
- instead, create explicit local exports for only the OSS symbols the hosted
  runtime really uses

This one step is the main unlock for trimming the public surface safely.

## Execution Plan

### Phase 1: Contract freeze

1. document the intended stable public surface
2. add a regression test that imports only the approved public symbols
3. add a package-level “no undocumented exports” check if needed

Exit criteria:

- docs match reality
- package smoke tests cover the approved surface

### Phase 2: Cloud uncoupling

In `Disco-Cloud`:

1. replace re-export barrels with explicit imports
2. add local wrappers for hosted runtime conveniences
3. verify hosted build still works without relying on broad OSS barrels

Exit criteria:

- `Disco-Cloud` no longer imports or re-exports whole OSS barrels as a shortcut

### Phase 3: OSS export pruning

In `Disco`:

1. stop exporting deprecated helpers from `shared.ts`
2. stop exporting deprecated helpers from `node.ts`
3. keep low-level modules internal to package source only
4. update docs and examples to use only the narrowed surface

Exit criteria:

- consumers only see the intended contract
- no hidden dependency from `Disco-Cloud` breaks the split

### Phase 4: Release and adoption

1. cut the first release after pruning
2. update `Disco-Cloud` to the pinned released version
3. publish migration notes for OSS consumers if any export names changed

## Acceptance Criteria

- public docs describe only supported exports
- package examples use only supported exports
- `Disco-Cloud` depends only on the documented public contract
- public barrels no longer expose low-level git/provider/writeback internals
- a fresh consumer can still:
  - install packages
  - generate a feed
  - use the programmatic API
  - render widget/feed payloads

## Non-Goals

- redesigning the changelog engine
- moving hosted runtime concerns back into OSS
- removing the CLI
- removing types/contracts from the OSS repo

## Recommendation

Keep the OSS shape:

- `disco`
- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`

Trim the **helper sprawl**, not the actual product categories.

That gives us:

- a better OSS user experience
- a stronger open-core boundary
- less accidental coupling between `Disco` and `Disco-Cloud`

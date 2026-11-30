# OSS and Cloud Contract

Disco is split into two products:

- `Bikz/Disco` is the public OSS engine and CLI.
- `Bikz/Disco-Cloud` is the hosted SaaS/control plane.

The boundary is package-first. Cloud code may depend on documented package
entrypoints, but it must not depend on OSS source layout.

## Repo Responsibilities

### `Bikz/Disco`

Owns changelog filtering, generation, feed/widget/webhook payload shaping,
local git ingestion, local config validation, local artifact helpers, the
`disco` CLI binary, and stable shared TypeScript contracts.

Does not own hosted auth, billing, entitlements, workspaces, GitHub App
installation lifecycle, hosted job queues, multi-tenant storage, Cloud dashboard
UI, or hosted deployment runbooks.

### `Bikz/Disco-Cloud`

Owns SaaS state, auth, billing, workspace membership, GitHub App onboarding,
repository discovery, hosted sync, channel credentials, delivery logs, hosted
publish orchestration, Cloud-specific adapters, dashboard UI, and hosted
changelog UI.

Cloud should treat OSS as a package dependency, not as an editable source
folder.

## Public OSS Contracts

Only these package entrypoints are supported:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`
- `@discologs/js`
- `disco` as a CLI binary

### `@disco/core`

Runtime-safe helpers for app, server, and browser-compatible code:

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
- `detectRepoProviderFromUrl`
- `detectDeployProviderFromUrl`
- `repoProviderCatalog`
- `deployProviderCatalog`

### `@disco/core/node`

Node/server-only helpers:

- `DEFAULT_CONFIG`
- `mergeConfig`
- `loadDiscoConfig`
- `validateDiscoConfig`
- `buildExampleConfig`
- `generateDiscoFeed`
- `listStarterTemplates`
- `getStarterTemplate`
- `createStarterProject`
- `resolveConfiguredOutputPath`
- `resolveApprovedEntriesPath`
- `resolveApprovedEntriesYamlPath`
- `resolveProjectSettingsPath`
- `collectCommits`
- `collectCommitsInWindow`
- `enrichWithAI`
- `deliverWebhook`
- `createApprovedEntriesDocument`
- `toApprovedEntry`
- `mergeApprovedEntries`
- `buildFeedFromApprovedEntries`
- `writeApprovedArtifacts`
- `serializeApprovedEntriesYaml`
- `readApprovedEntriesDocument`

### `@disco/core/types`

Stable shared contracts for config, feed, entries, providers, deploy events,
approved entries, hosted page settings, evidence records, generated changelog
entries, and writeback results.

### `@discologs/js`

Browser/app helpers for consuming already-published Discologs artifacts:

- `createDiscologsClient`
- `buildDiscologsUrls`
- `DiscologsClientError`

This package never reads git history and never performs hosted publish actions.

Hosted-only models must stay in `Disco-Cloud`.

## Allowed Imports

OSS examples, tests, and CLI code may import the supported package entrypoints.

Cloud may import OSS only through its local facades:

- `src/core/oss-runtime.ts` imports `@disco/core`
- `src/core/oss-node.ts` imports `@disco/core/node`
- `src/core/oss-types.ts` imports `@disco/core/types`

Cloud app code should import Cloud-owned modules such as `src/core/config.ts`,
`src/core/output.ts`, or `src/core/types.ts`. Those modules may re-export named
facade symbols for compatibility, but they must not re-export whole OSS
entrypoints.

## Prohibited Imports

Do not import:

- `@disco/core/src/*`
- `@disco/core/*` except `node`, `types`, or `package.json`
- `vendor/disco/packages/*/src/*`
- `../Disco/packages/*/src/*`
- `disco` package internals

Do not add:

- `export * from '@disco/core'`
- `export * from '@disco/core/node'`
- `export * from '@disco/core/types'`

Broad pass-through barrels make Cloud depend on internals by accident.

## Local Development and Production

Cloud can use a local submodule or file dependency during development, but that
dependency must point at package roots such as `vendor/disco/packages/core`.
Production should move to pinned published package versions once the first
launch-grade package release is available.

The production contract is the package entrypoint list above, not the submodule
directory layout.

## Migration Notes

See [API Migration Notes](./api-migration.md) for deprecated imports and their
replacements.

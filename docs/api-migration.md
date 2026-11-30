# API Migration Notes

Use this note when moving code onto the launch-grade OSS and Cloud boundary.

## Deprecated Imports

| Deprecated pattern | Replacement |
| --- | --- |
| `createGithubRepoProvider`, `createGitlabRepoProvider`, `createLocalRepoProvider` from `@disco/core` | Build an app-owned adapter that satisfies `RepoProvider` from `@disco/core/types`. |
| `createVercelDeployProvider`, `createRenderDeployProvider`, `createGenericDeployProvider`, `createNoopDeployProvider` from `@disco/core` | Build a Cloud-owned adapter that satisfies `DeployProvider`; keep provider detection with `detectDeployProviderFromUrl`. |
| `resolveRepoProvider`, `resolveDeployProvider` from `@disco/core` | Use local runtime facades in the consuming app. Cloud owns hosted provider assembly. |
| `resolveServerRepoProvider` from `@disco/core/node` | Use `collectCommits` or `collectCommitsInWindow`, or create a server-owned repo provider adapter. |
| `parseCommitRecord`, `parseSubject` from `@disco/core/node` | Keep parsing inside the runtime that owns the source payload, or use high-level ingestion helpers. |
| `ensureCleanWriteback`, `ensureWritebackBranch`, `commitWriteback` from `@disco/core/node` | Keep git branch/commit writeback in the consuming app; OSS only promises local artifact helpers. |
| `import { generateUpdates } from 'disco'` | Use `@disco/core` / `@disco/core/node` for programmatic generation or invoke the `disco` binary. |
| hand-written `disco.config.json` onboarding snippets | Use `disco init --template <local\|github-actions\|generic-ci\|deploy-hook>` or `createStarterProject()` from `@disco/core/node`. |
| custom programmatic feed builders assembled from low-level helpers | Prefer `generateDiscoFeed()` from `@disco/core/node`; use low-level helpers only when you intentionally own ingestion/filtering. |
| new integrations built directly on `bundleCommits()` | Use `collectChangelogEvidence()` plus `bundleEvidence()` so pull requests, builds, deployments, release tags, and release windows remain reviewable. `bundleCommits()` remains a compatibility shim. |
| `vendor/disco/packages/*/src/*` | Import package entrypoints only. |

## Compatibility

The OSS contract has explicit export tests in
`packages/core/src/public-api.test.ts`. If a symbol is not listed there or in
[OSS and Cloud Contract](./oss-cloud-contract.md), treat it as internal.

# Package Release Process

Disco publishes three public npm packages:

- `@disco/core`
- `disco`
- `@discologs/js`

The release workflow is Changesets-driven and should be reproducible from a
clean checkout.

## Required Checks

Run before every publish:

```bash
bun install --frozen-lockfile
bun run check
bun run pack:check
```

`pack:check` builds every public package, runs `npm pack`, installs the packed
tarballs into a fresh consumer project, verifies public imports, verifies that
the `disco` package root import stays private, and runs a first-run CLI smoke:

```bash
disco init --repo . --product-name "Smoke App" --out generated/disco-feed.json
disco validate-config
disco generate --skip-enrichment
```

## Changesets

Add a changeset for every user-facing package change:

```bash
bun run changeset
```

Use clear summaries because Changesets generates package changelogs from these
entries.

Version packages locally only when preparing a release PR:

```bash
bun run version:packages
```

## CI Publish Path

The GitHub release workflow:

1. checks out full history
2. installs Bun `1.3.9`
3. installs Node `22` for npm publishing
4. runs `check:fast` and `pack:check`
5. opens a version PR or publishes packages through Changesets
6. publishes with npm provenance enabled

Required repository secrets:

- `NPM_TOKEN`
- `GITHUB_TOKEN` from Actions

The workflow requires `id-token: write` so npm provenance can attach build
identity.

## Local Publish Fallback

Use local publish only if CI is unavailable:

```bash
npm whoami
bun run check
bun run pack:check
bun run release:packages
```

Do not publish from a dirty worktree. If publish fails after versioning, keep
the version commit/PR and rerun the same command after the registry or auth
issue is fixed.

## Compatibility Policy

- Stable public imports are `@disco/core`, `@disco/core/node`, and
  `@disco/core/types`.
- App-side artifact consumption uses `@discologs/js`.
- The `disco` package is a binary-only package.
- Deprecated imports should receive a migration note in
  [API Migration Notes](./api-migration.md).
- Removing or renaming a stable export requires a major version unless a
  compatibility shim is documented.

# Contributing

## Setup

```bash
bun install
bun run check:fast
bun run pack:check
```

Recommended background reading:

- [README](/Users/bikram/Developer/Disco/README.md)
- [OSS Architecture](/Users/bikram/Developer/Disco/docs/architecture.md)
- [Programmatic API](/Users/bikram/Developer/Disco/docs/programmatic-api.md)
- [Package Release Process](/Users/bikram/Developer/Disco/docs/package-release.md)

## Guidelines

- keep changes small and focused
- preserve deterministic behavior in the core engine
- add tests for generation and filtering changes
- do not add hosted-runtime or internal operating docs to this public repo

## Repo Boundaries

The public repo owns only the OSS engine and CLI:

- `packages/core`
- `packages/cli`
- `examples`
- public docs

Hosted-product code belongs in the private `Disco-Cloud` repo. If a change
depends on auth, billing, multi-tenant state, hosted dashboards, or deployment
runbooks, it probably belongs there instead.

## Typical Change Areas

- generation behavior
  - add or update tests under `packages/core/src`
- config or feed schema
  - update docs in `docs/`
  - update example config or examples as needed
- package or CLI behavior
  - run `bun run pack:check` to validate real package consumers

## Quality Bar

## Before Opening a PR

```bash
bun run check
```

If you add or change public behavior, update the relevant docs in `docs/`.

## Package Releases

Disco uses Changesets for package versioning.

1. Record package-facing changes with `bun run changeset`.
2. Validate with `bun run check` and `bun run pack:check`.
3. Apply version bumps with `bun run version:packages`.
4. Publish from CI or locally with `bun run release:packages`.

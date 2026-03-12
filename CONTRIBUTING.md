# Contributing

## Setup

```bash
bun install
bun run check:fast
bun run pack:check
```

## Guidelines

- keep changes small and focused
- preserve deterministic behavior in the core engine
- add tests for generation and filtering changes
- do not add hosted-runtime or internal operating docs to this public repo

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

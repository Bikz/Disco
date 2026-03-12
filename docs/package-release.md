# Package Release Process

Disco publishes two public npm packages:

- `@disco/core`
- `disco`

## Local release checklist

1. Record user-facing package changes with:

```bash
bun run changeset
```

2. Validate the repository:

```bash
bun run check
bun run pack:check
```

3. Apply version bumps:

```bash
bun run version:packages
```

4. Commit the versioned package changes.

5. Publish from CI or locally with:

```bash
bun run release:packages
```

## What `pack:check` verifies

`bun run pack:check` builds both public packages and runs `npm pack` against
each one to confirm the published tarball contains:

- compiled `dist` output
- package metadata
- README
- LICENSE
- importable manifest targets
- a successful fresh-project install smoke test

This protects Disco Cloud from accidentally consuming repo-only source layouts
that would fail after publishing.

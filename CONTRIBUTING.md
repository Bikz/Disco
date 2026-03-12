# Contributing

## Setup

```bash
bun install
bun run check:fast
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

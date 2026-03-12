# Getting Started

## Install

```bash
bun install
```

## Create a Config

```bash
cp disco.config.example.json disco.config.json
```

Start by setting:

- `productName`
- `repoPath`
- `bundling.mode`
- optional `repo.repositoryUrl`

## Generate a Feed

```bash
bun run generate
```

This writes `src/data/generated-updates.json` by default.

## Preview and Validate

```bash
bun run generate:preview
bun run validate-config
```

## Optional AI

Set `GOOGLE_GENERATIVE_AI_KEY` to enable narrative enrichment. Without it,
Disco falls back to deterministic rule-based generation.

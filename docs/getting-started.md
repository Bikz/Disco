# Getting Started

## Use Disco from npm

Install the public packages with your package manager of choice:

```bash
bun add @disco/core
bun add -d disco
```

or:

```bash
npm install @disco/core
npm install --save-dev disco
```

Use the CLI with:

```bash
npx disco generate
```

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

## Use Disco as a Library

The supported entrypoints are:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`

See [Programmatic API](/Users/bikram/Developer/Disco/docs/programmatic-api.md)
for examples, or start from the runnable
[Package Consumer Example](/Users/bikram/Developer/Disco/examples/package-consumer/README.md).

## Preview and Validate

```bash
bun run generate:preview
bun run validate-config
```

## Optional AI

Set `GOOGLE_GENERATIVE_AI_KEY` to enable narrative enrichment. Without it,
Disco falls back to deterministic rule-based generation.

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

## Deployment Automation Patterns

Most OSS users automate Disco one of three ways, depending on how tightly they
want changelog generation to match what gets deployed.

### 1. Prebuild hook in the app repo

Use this when the changelog should be regenerated every time the app builds.

```json
{
  "scripts": {
    "prebuild": "disco generate",
    "build": "next build"
  }
}
```

This is the simplest option when Disco is installed directly in the app repo.

### 2. GitHub Actions before deployment

Use this when you want generation to happen in CI before the deploy step.

```yaml
name: build-and-deploy

on:
  push:
    branches:
      - main

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: oven-sh/setup-bun@v2

      - name: Install dependencies
        run: bun install

      - name: Generate changelog feed
        run: bunx disco generate

      - name: Build app
        run: bun run build
```

This is usually the best OSS default if you already deploy through GitHub
Actions.

### 3. Post-deploy webhook or deploy hook

Use this when you want Disco to run only after a production deployment succeeds.

Typical flow:

1. your deploy provider sends a webhook after a successful production deploy
2. that webhook triggers `disco webhook deliver` or a small wrapper script
3. the updated feed is stored or published by your app pipeline

This is the most flexible option, but it requires more wiring than a prebuild
or CI step.

## Which pattern should I pick?

- Choose **prebuild** if you want the lowest-friction setup.
- Choose **GitHub Actions** if your deploy pipeline already lives in CI.
- Choose **post-deploy webhooks** if your deployment system is the source of
  truth for what actually shipped.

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

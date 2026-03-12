# Automation Guide

Disco is designed to work well in OSS workflows where your repository or CI
pipeline is the source of truth.

This guide covers the three main automation patterns:

1. prebuild hooks inside the app repo
2. CI generation in GitHub Actions
3. post-deploy generation via webhooks or deploy hooks

## Pick the right pattern

Choose **prebuild** when:

- you want the lowest-friction setup
- the changelog should regenerate on every build
- Disco is installed directly in the app repo

Choose **GitHub Actions** when:

- your build and deploy already happen in CI
- you want changelog generation to be visible in pull requests and deploy logs
- you want a single automation path for all environments

Choose **post-deploy hooks** when:

- your deployment platform is the source of truth for what actually shipped
- you only want to regenerate after production deploys succeed
- you already have webhook or job-trigger infrastructure

## Pattern 1: prebuild hook

Add Disco to the target repo and run it before the app build.

```json
{
  "scripts": {
    "prebuild": "disco generate",
    "build": "next build"
  }
}
```

Typical result:

1. code changes land
2. the build starts
3. `disco generate` writes the latest feed
4. the app build bundles that feed into the deployed artifact

This is the simplest OSS integration when the feed should ship with the app.

## Pattern 2: GitHub Actions

Run Disco in CI before deployment.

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

      - name: Generate changelog
        run: bunx disco generate

      - name: Build app
        run: bun run build
```

If your app expects the feed at a custom path, configure that in
`disco.config.json`.

This is usually the best OSS default because:

- it is easy to reason about
- it keeps deploy behavior explicit
- it works even if your app does not support a prebuild hook

## Pattern 3: post-deploy hooks

Trigger Disco only after a successful production deployment.

Typical flow:

1. deployment provider finishes a production deploy
2. a webhook or internal hook triggers a small script
3. the script runs `disco generate` or a wrapper around it
4. the resulting feed is stored, committed, or published by your app pipeline

Example wrapper:

```bash
#!/usr/bin/env bash
set -euo pipefail

bunx disco generate
```

This pattern is more accurate for “what actually shipped,” but it needs more
plumbing than prebuild or CI generation.

## Recommended artifact flow

In OSS mode, the normal artifact flow is:

1. Disco reads the target repo
2. Disco writes `generated-updates.json`
3. your app or static asset pipeline serves that file

If you want deterministic reviewable artifacts, also keep:

- `disco.entries.json`
- `disco.entries.yaml`

## Notes on deploy-aware accuracy

Disco Cloud handles deploy-aware automation as a hosted feature.

In OSS mode, teams usually choose one of these approximations:

- run on every production build
- run only on successful production deploy hooks
- run on a schedule plus deploy hooks

If deploy accuracy matters more than simplicity, prefer post-deploy generation.

## AI provider notes for automation

For automated enrichment, choose the provider that best matches your runtime:

- Use **Vertex AI** for GCP-hosted CI or deploy environments with ADC or service
  accounts.
- Use **Google GenAI** for the simplest local or CI setup with a single API key.
- Use **OpenAI** if your team already provisions OpenAI credentials in CI.
- Use **OpenRouter** if you want OpenAI-compatible routing with provider
  aggregation.

For Vertex in CI or hosting environments, set:

```bash
export GOOGLE_CLOUD_PROJECT="your-project"
export GOOGLE_CLOUD_LOCATION="us-central1"
```

and make sure ADC is available through either:

- `GOOGLE_APPLICATION_CREDENTIALS`
- workload identity
- ambient service credentials on the host platform

## Suggested starting point

If you are choosing from scratch:

1. start with **GitHub Actions**
2. move to **prebuild** if the feed should always ship with the app bundle
3. move to **post-deploy hooks** if you need tighter “actually shipped” control

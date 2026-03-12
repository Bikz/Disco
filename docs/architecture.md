# Disco OSS Architecture

This document explains the supported architecture of the public `Disco` repo.

## What belongs here

The OSS repo owns the reusable changelog engine:

- commit ingestion from local git
- filtering and visibility heuristics
- changelog entry generation and grouping
- feed and widget payload shaping
- AI enrichment configuration and provider selection
- local CLI workflows for generation, preview, validation, and webhook delivery

## Repository layout

- [`packages/core`](/Users/bikram/Developer/Disco/packages/core)
  - public engine code and shared contracts
- [`packages/cli`](/Users/bikram/Developer/Disco/packages/cli)
  - the `disco` CLI
- [`examples/package-consumer`](/Users/bikram/Developer/Disco/examples/package-consumer)
  - reference consumer for the published packages
- [`docs`](/Users/bikram/Developer/Disco/docs)
  - user-facing OSS documentation

## Public package surface

The supported OSS surface is intentionally narrow:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`
- `disco`

If a helper is not documented in the README, package READMEs, or
[`docs/programmatic-api.md`](/Users/bikram/Developer/Disco/docs/programmatic-api.md),
treat it as internal and unstable.

## Core execution flow

The standard CLI path is:

1. load `disco.config.json`
2. collect commits from the configured local repo
3. filter internal or non-customer-visible work
4. bundle commits into changelog entries
5. optionally enrich the grouped output with AI
6. emit a stable feed JSON file

The same engine can also be used programmatically through `@disco/core`.

## AI enrichment model

Disco supports:

- Vertex AI
- Google GenAI Developer API
- OpenAI Responses API
- OpenRouter

The public contract is config-driven. Provider client implementations stay
internal to `@disco/core`.

## What does not belong here

The public repo must not absorb hosted-product concerns such as:

- auth/session handling
- GitHub App installation lifecycle
- billing
- worker orchestration
- hosted dashboards
- multi-tenant SaaS state
- runbooks or internal deployment notes

Those belong in the private `Disco-Cloud` repo.

## Contribution guidelines

When contributing to OSS:

- keep deterministic generation behavior intact
- add tests for filtering, generation, or config changes
- update docs when the public contract changes
- avoid exporting low-level helpers unless we intend to support them long term

Run before opening a PR:

```bash
bun run check
bun run pack:check
```

# Disco OSS Agent Context

Disco is an open-core changelog generator.

This repository is the public engine and CLI surface, not the hosted Disco
Cloud control plane.

## Primary Public Surfaces

- `packages/core`
  - filtering, generation, config/schema, provider contracts, output builders
- `packages/cli`
  - CLI entrypoints for local and CI usage
- `disco.config.example.json`
  - public configuration template

## Core Flow

1. Load `disco.config.json`
2. Collect commit history for the configured repo
3. Filter internal noise and non-customer-visible commits
4. Group commits into deploy or weekly bundles
5. Rewrite changelog entries deterministically
6. Optionally enrich output with AI
7. Emit `generated-updates.json` plus optional approved-entry artifacts

## Guidance

- Preserve deterministic fallback behavior when AI keys are missing.
- Do not change the public feed shape casually.
- Prefer edits inside `packages/core` and `packages/cli` over compatibility
  shims.
- Keep the OSS repo free of hosted-runtime docs and private operating notes.

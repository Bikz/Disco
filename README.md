# Disco

Disco is the open-core changelog engine behind Disco Cloud.

It turns git history into customer-facing changelog feeds with deterministic
filtering, grouping, rule-based narrative generation, and optional AI polish.

## OSS Scope

This repository is the public `disco` repo. It contains:

- `@disco/core`
  - changelog filtering, grouping, generation, provider contracts, feed output,
    and widget/feed payload builders
- `disco` CLI
  - local and CI workflows for `init`, `generate`, `preview`,
    `validate-config`, and webhook delivery
- examples and docs for local usage

Published package targets:

- `@disco/core`
- `disco`

Disco Cloud, the hosted review/publish product, lives in a separate private
repository.

## Package Layout

- `packages/core`
  - public engine and schema surface
- `packages/cli`
  - public CLI entrypoints
- `examples/package-consumer`
  - runnable consumer example for package users
- `scripts`
  - maintainer utilities like local git hook setup

## Quickstart

If you want to consume Disco as packages:

```bash
npm install @disco/core
npm install --save-dev disco
```

1. Install dependencies

```bash
bun install
```

2. Create a local config

```bash
cp disco.config.example.json disco.config.json
```

3. Generate a changelog feed

```bash
bun run generate
```

4. Inspect the CLI

```bash
bun run disco --help
```

5. Run the package-consumer example

```bash
bun run example:consumer
```

## How OSS and Cloud Fit Together

Disco is the public engine and CLI.

Typical OSS users do one of these:

- run `disco generate` locally or in CI to produce a JSON changelog feed
- import `@disco/core` into their own app to filter commits, bundle entries, and
  render the feed however they want

Disco Cloud is the private hosted product that adds:

- GitHub OAuth and GitHub App onboarding
- review and approval workflows
- hosted changelog pages
- billing, analytics, and multi-channel delivery

The private `Disco-Cloud` repo should consume the public OSS contracts and
engine rather than forking them.

## Common Commands

```bash
bun run disco init
bun run generate
bun run generate:preview
bun run validate-config
bun run webhook:deliver
bun run check
```

## Automate on Deploy

The typical OSS automation pattern is to run Disco as part of your app's build
or deploy pipeline so the generated feed matches what ships.

Common setups:

- prebuild hook in the app repo
- GitHub Actions step before deployment
- post-deploy webhook or deploy hook

See
[docs/getting-started.md](/Users/bikram/Developer/Disco/docs/getting-started.md)
for concrete examples of each pattern.

## Output Artifacts

Disco writes a stable feed plus optional approved-entry artifacts:

- `src/data/generated-updates.json`
- `disco.entries.json`
- `disco.entries.yaml`

The exact feed shape is documented in
[docs/feed-schema.md](/Users/bikram/Developer/Disco/docs/feed-schema.md).

## AI Enrichment

Disco works without AI by falling back to deterministic generation.

Disco supports four enrichment providers:

- `vertex`
- `google-genai`
- `openai`
- `openrouter`

If `enrichment.provider` is omitted, Disco auto-detects from env vars in this
order:

1. `vertex`
2. `google-genai`
3. `openai`
4. `openrouter`

Common env setups:

```bash
# Google GenAI Developer API
export GOOGLE_GENERATIVE_AI_KEY="..."

# Vertex AI (ADC / service account)
export GOOGLE_CLOUD_PROJECT="your-project"
export GOOGLE_CLOUD_LOCATION="us-central1"

# OpenAI Responses API
export OPENAI_API_KEY="..."

# OpenRouter
export OPENROUTER_API_KEY="..."
```

To pin a provider explicitly, set `enrichment.provider` in
`disco.config.json`.

Example:

```json
{
  "enrichment": {
    "provider": "vertex",
    "model": "gemini-2.5-flash"
  }
}
```

If no valid provider config is present, Disco keeps generating rule-based
output instead of failing.

## Documentation

- [Docs Index](/Users/bikram/Developer/Disco/docs/README.md)
- [Getting Started](/Users/bikram/Developer/Disco/docs/getting-started.md)
- [Automation Guide](/Users/bikram/Developer/Disco/docs/automation-guide.md)
- [Config Reference](/Users/bikram/Developer/Disco/docs/config-reference.md)
- [Feed Schema](/Users/bikram/Developer/Disco/docs/feed-schema.md)
- [OSS Architecture](/Users/bikram/Developer/Disco/docs/architecture.md)
- [Programmatic API](/Users/bikram/Developer/Disco/docs/programmatic-api.md)
- [Package Consumer Example](/Users/bikram/Developer/Disco/examples/package-consumer/README.md)
- [Widget & Embed Guide](/Users/bikram/Developer/Disco/docs/widget-embed-guide.md)
- [Package Release Process](/Users/bikram/Developer/Disco/docs/package-release.md)
- [Disco Cloud Integration](/Users/bikram/Developer/Disco/docs/cloud-integration.md)
- [Upgrade to Disco Cloud](/Users/bikram/Developer/Disco/docs/cloud-upgrade.md)
- [Public API Pruning Plan](/Users/bikram/Developer/Disco/docs/public-api-pruning-plan.md)
- [Open-Source Strategy](/Users/bikram/Developer/Disco/docs/open-source-strategy.md)
- [Contributing](/Users/bikram/Developer/Disco/CONTRIBUTING.md)

## Public Repo Policy

This OSS repo intentionally does not contain:

- private Disco Cloud runtime code
- internal planning artifacts
- deployment and billing operations docs
- blocker notes and incident records

Those move with Disco Cloud into the private repository.

## Contributing

Start with:

```bash
bun install
bun run check:fast
```

Then read:

- [Contributing](/Users/bikram/Developer/Disco/CONTRIBUTING.md)
- [OSS Architecture](/Users/bikram/Developer/Disco/docs/architecture.md)
- [Package Release Process](/Users/bikram/Developer/Disco/docs/package-release.md)

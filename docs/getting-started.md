# Getting Started

This is the canonical first-run path for external users. Run these commands in
the application repository whose changelog you want Disco to generate.

## 1. Install

```bash
bun add @disco/core
bun add @discologs/js
bun add -d disco
```

or with npm:

```bash
npm install @disco/core
npm install @discologs/js
npm install --save-dev disco
```

## 2. Scaffold Config

```bash
bunx disco init --repo . --product-name "Acme App"
```

This creates `disco.config.json`.

Useful variants:

```bash
bunx disco init --template github-actions --repo .
bunx disco init --template generic-ci --repo . --package-manager npm
bunx disco init --template deploy-hook --repo . --out public/changelog/feed.json
```

List templates with:

```bash
bunx disco templates
```

## 3. Validate

```bash
bunx disco validate-config
```

Validation checks the config shape, enum values, numeric ranges, the configured
repo path, and the generated feed artifact path.

## 4. Generate

```bash
bunx disco generate
```

By default Disco writes:

```text
src/data/generated-updates.json
```

That feed is the artifact your app should consume. You can point it somewhere
else during init:

```bash
bunx disco init --repo . --out public/changelog/feed.json
```

## 5. Consume the Artifact

Common consumers:

- a docs site that reads the JSON at build time
- an app route that renders release updates
- a static file upload step in CI
- a Slack or Discord webhook delivery step

For feed shape, see [Feed Schema](./feed-schema.md). For rendering helpers, see
[Widget & Embed Guide](./widget-embed-guide.md). App frontends can use
`@discologs/js` to fetch already-published feed and widget artifacts.

## CLI Commands

```bash
bunx disco init --help
bunx disco generate --help
bunx disco validate-config --help
bunx disco preview
bunx disco publish
bunx disco backfill --publish-at 2026-03-08T12:00:00.000Z
bunx disco webhook deliver
```

`disco publish` writes a local feed with `publishedAt` and sends configured
webhooks. It is not the hosted Cloud publish/review workflow.

## Optional AI Enrichment

Disco works without AI. Set `enrichment.enabled` to `false` for deterministic
OSS generation.

If you want AI polish, configure one provider and set the matching environment
variables:

```json
{
  "enrichment": {
    "enabled": true,
    "provider": "openai",
    "model": "gpt-4.1-mini"
  }
}
```

```bash
export OPENAI_API_KEY="..."
```

Supported providers are documented in [Support Matrix](./support-matrix.md).
Production setup patterns live in
[Production Integration](./production-integration.md).

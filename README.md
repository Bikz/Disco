# Disco

Disco is the open-source changelog engine behind Discologs. It turns release
evidence into customer-facing updates with deterministic filtering, grouping,
feed generation, optional AI polish, and webhook delivery.

Think of it as the public engine for the Mintlify of changelogs: easy automatic
change updates that help internal and external users stay current with what
shipped.

## Install

```bash
bun add @disco/core
bun add @discologs/js
bun add -d disco
```

npm, pnpm, and yarn work too:

```bash
npm install @disco/core
npm install @discologs/js
npm install --save-dev disco
```

## First Changelog

Run these commands inside the app repo whose changelog you want to generate:

```bash
bunx disco init --repo . --product-name "Acme App"
bunx disco validate-config
bunx disco generate
```

The default artifact is:

```text
src/data/generated-updates.json
```

That JSON feed is the stable output your app, docs site, release page, or CI
pipeline should publish or render.

## Starter Templates

```bash
bunx disco templates
bunx disco init --template local
bunx disco init --template github-actions
bunx disco init --template generic-ci
bunx disco init --template deploy-hook
```

Templates can be customized with:

```bash
bunx disco init --repo . --out public/changelog/feed.json --package-manager bun
```

For GitHub-hosted CI, the repo also ships a composite action:

```yaml
- uses: Bikz/Disco/actions/generate@main
  with:
    output: public/changelog/feed.json
```

## Package Layout

- `@disco/core`: runtime-safe feed/widget helpers.
- `@disco/core/node`: Node-only config, git, generation, scaffold, and
  artifact helpers.
- `@discologs/js`: browser/app client for consuming published feed and widget
  artifacts.
- `disco`: CLI binary for local, CI, and deploy-hook workflows.
- `examples/package-consumer`: low-level package consumer example.
- `examples/production-integration`: external-style SDK integration example.

Supported imports are intentionally narrow:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`
- `@discologs/js`

Do not import source files or undocumented subpaths.

## OSS vs Cloud

OSS gives you:

- local git changelog generation
- evidence-backed generation from commits, pull requests, builds, deployments,
  tags, and release windows
- JSON feed and widget payload builders
- Slack/Discord webhook payload delivery
- starter templates for local development, GitHub Actions, generic CI, and
  deploy hooks
- optional AI enrichment when you provide provider credentials

Disco Cloud adds hosted product workflows:

- GitHub App onboarding
- review and approval dashboards
- managed hosted changelog pages
- billing, analytics, teams, and managed delivery

See [Support Matrix](./docs/support-matrix.md) for the stable, experimental,
GitHub-only, and Cloud-required boundaries.

## Common Commands

```bash
bunx disco init --repo .
bunx disco validate-config
bunx disco generate
bunx disco preview
bunx disco publish
bunx disco webhook deliver
```

`disco publish` is a local artifact command. It stamps `publishedAt`, writes the
configured JSON feed, and delivers optional webhooks; hosted approvals,
immutable versions, and latest aliases are Disco Cloud responsibilities.

Contributors working in this repository should use Bun:

```bash
bun install
bun run check
bun run pack:check
```

## Docs

- [Getting Started](./docs/getting-started.md)
- [Programmatic API](./docs/programmatic-api.md)
- [Production Integration](./docs/production-integration.md)
- [Support Matrix](./docs/support-matrix.md)
- [Release Semantics](./docs/release-semantics.md)
- [Config Reference](./docs/config-reference.md)
- [Feed Schema](./docs/feed-schema.md)
- [Evidence Generation Pipeline](./docs/evidence-generation.md)
- [Widget & Embed Guide](./docs/widget-embed-guide.md)
- [Package Release Process](./docs/package-release.md)
- [OSS and Cloud Contract](./docs/oss-cloud-contract.md)
- [API Migration Notes](./docs/api-migration.md)

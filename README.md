# Disco

Disco turns shipped git history into a customer-facing changelog for teams that continuously deploy and do not cut formal releases.

Instead of asking teams to manufacture release notes after the fact, Disco:

- reads recent commit history from a target repo
- filters for customer-visible work
- turns each shipped deploy into a changelog entry by default
- rewrites those entries into product-language summaries
- renders the result as a polished public changelog UI

## Why this exists

Modern product teams ship every day. Traditional changelog tooling assumes version tags and formal releases, which makes it awkward for products that auto-deploy on every push.

Disco is opinionated around a different workflow:

- deployments are continuous
- the changelog should reflect what actually shipped
- the audience is customers, not developers
- raw commits are receipts, not the primary story

## Current MVP

The current Disco repo includes:

- a standalone Bun + Vite + React app
- a git ingestion script at `scripts/generate-updates.ts`
- a generated feed at `src/data/generated-updates.json`
- a branded Disco UI that renders those update entries

Today the rewrite layer is heuristic. It already produces useful output for repositories with decent commit hygiene, and it is designed so an LLM pass can be added later without changing the publishing model.

## Commands

```bash
bun install
bun run generate
bun run dev
```

Useful commands:

```bash
bun run generate:dealscan
bun run export:dealscan:web
bun run typecheck
bun run lint
bun run build
```

## Config

Create a local `disco.config.json` from `disco.config.example.json`.

Example:

```json
{
  "productName": "DealScan",
  "repoPath": "../DealScan",
  "siteUrl": "https://dealscan.io",
  "bundling": {
    "mode": "deploy",
    "days": 150,
    "maxEntries": 60
  }
}
```

## How the pipeline works

1. `git log` collects recent commits from the configured repo.
2. Disco scores commits for customer visibility using commit types and changed paths.
3. Disco groups those commits either by deploy or by weekly digest, depending on config.
4. Each entry is turned into a title, summary, themes, and optional source receipts.
5. The generated feed is written to `src/data/generated-updates.json`.
6. The web app renders the feed as a public changelog surface.

For DealScan specifically, `bun run export:dealscan:web` writes a backfilled feed directly to:

`../DealScan/apps/web/src/data/changelog-feed.json`

## Recommended next steps

- trigger generation from a successful production deploy instead of just on push
- add an optional LLM rewrite pass for sharper customer language
- add RSS, email digests, and embeddable widgets
- support GitHub App auth so Disco can run as a hosted product

## Notes

- `disco.config.json` is intentionally ignored so each machine can point Disco at a different repo.
- The checked-in generated feed is demo output. Re-run `bun run generate` whenever you want to refresh the changelog from the target repo.

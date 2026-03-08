# Disco

Disco turns shipped git history into a polished, AI-powered customer-facing changelog for teams that continuously deploy.

Instead of asking teams to manufacture release notes after the fact, Disco:

- reads your recent commit history directly from a target repository
- filters out internal churn (e.g., `chore`, `docs`, test files) to find customer-visible work
- clusters shipped commits by calendar day
- feeds the raw commit subjects to Gemini to generate punchy, human-sounding summaries and day intros
- outputs a clean JSON feed ready to be consumed by your product's frontend
- can optionally fan the finalized changelog out to Slack or Discord via webhook

## Why this exists

Modern product teams ship every day. Traditional changelog tooling assumes version tags and formal releases, which makes it awkward for products that auto-deploy on every push.

Disco is opinionated around a different workflow:

- deployments are continuous
- the changelog should reflect what actually shipped
- the audience is customers, not developers
- raw commits are receipts, not the primary story, so AI is used to translate them into product language

## Current Implementation

The Disco repo includes:

- a standalone Bun + Vite + React app (currently acting primarily as the engine)
- a git ingestion and AI-enrichment script at `scripts/generate-updates.ts`
- a generated feed output, typically written to the target project (e.g., DealScan)

The rewrite layer uses Gemini to inject personality, avoid buzzwords, and create a cohesive narrative for each day's updates.

## Setup & Configuration

### Environment Variables

Disco requires a Gemini API key to run the AI enrichment pass. Create a `.env.local` or use `.envrc` (if using `direnv`):

```bash
export GOOGLE_GENERATIVE_AI_KEY="..."
```

### Configuration File 

Create a local `disco.config.json` (you can copy `disco.config.example.json`).

Example connecting Disco to an adjacent repository:

```json
{
  "productName": "DealScan",
  "repoPath": "../DealScan",
  "siteUrl": "https://dealscan.io",
  "webhookUrl": "https://hooks.slack.com/services/...",
  "webhookFormat": "slack",
  "bundling": {
    "mode": "deploy",
    "days": 3650,
    "maxEntries": 250
  },
  "filters": {
    "customerPathHints": ["apps/web/src", "src/features", "src/components"],
    "nonCustomerPathHints": ["docs/", "__tests__", ".github/"],
    "internalPathHints": ["apps/api/prisma", "packages/contracts"],
    "excludedSubjectHints": ["\\bdebug(?:ging)?\\b", "\\bprompt crud\\b"],
    "internalSubjectHints": ["\\b(metrics?|schema|migration|telemetry)\\b"],
    "userFacingRefactorHints": ["(dashboard|upload|chat|auth|navigation)"],
    "visibleExceptions": ["(dashboard|upload|chat|auth|export)"]
  }
}
```

`filters` lets each target repo replace Disco's built-in visibility heuristics without patching the engine. Pattern-based fields take regex source strings and are compiled case-insensitively.

If `webhookUrl` is present, Disco will POST the final changelog to Slack or Discord after writing the JSON feed. Set `webhookFormat` explicitly when the URL shape is ambiguous; otherwise Disco will infer it from the URL.

*Note: `disco.config.json` is intentionally gitignored so each developer or environment can configure it for their local setup.*

## Commands

Install dependencies:
```bash
bun install
```

Generate the changelog feed for your configured repo:
```bash
bun run generate
```

For DealScan specifically (writes the backfilled feed directly to the web app):
```bash
bun run export:dealscan:web
```

## How the pipeline works

1. `git log` collects recent commits from the configured repo.
2. Disco scores commits for customer visibility using regex heuristics on commit types and changed paths.
3. Disco bundles those commits (typically by calendar day for `deploy` mode).
4. The `enrichWithAI()` pass batches the day's commits and sends them to Gemini, generating a `dayTitle`, a `dayDescription` intro paragraph, and rewritten bullet points.
5. The generated feed is written out as JSON.
6. If configured, Disco also posts a concise Slack or Discord summary via webhook.
7. The target product (e.g. DealScan's `ChangelogPage.tsx`) imports and renders the resulting JSON feed.

# Evidence Generation Pipeline

Disco generates changelog entries from structured release evidence, not only
raw commit messages. The public OSS contract is intentionally small:

- `collectChangelogEvidence(input)` converts commits, pull requests, builds,
  deploys, tags, and release windows into normalized `ChangelogEvidence[]`.
- `generateChangelogEntriesFromEvidence(evidence, config, options)` produces
  canonical `GeneratedChangelogEntry[]` records with validation-ready metadata.
- `bundleEvidence(evidence, config, options)` adapts generated records into the
  existing `DiscoEntry[]` feed shape.
- `rewriteChangelogEntriesWithAI(entries, options)` optionally applies
  schema-constrained rewriting and falls back to deterministic entries if the
  model is unavailable or invalid.

`bundleCommits()` remains as a compatibility helper. New integrations should
prefer evidence so reviewers can inspect why an entry exists.

## Generated Entry Schema

Each generated entry contains:

- `title` and `summary`
- `category`: `new`, `improved`, `fixed`, `performance`, `security`,
  `breaking`, or `internal`
- `audience`: `external-users`, `admins`, `developers`, or `internal`
- `confidence`: a `0..1` score derived from evidence strength
- `evidence`: source references for commits, pull requests, branches, builds,
  deployments, release tags, and release windows
- `flags`: `breakingChange`, `security`, and `internalOnly`
- `visibility`: `public`, `internal`, or `hidden`
- `generation`: pipeline version, source, grouping key, rules, generated time,
  and cache key

The feed `DiscoEntry` keeps existing fields and now also carries these
provenance fields when generated from evidence.

## Non-LLM Safe Mode

The deterministic path is always valid and requires no network access:

```ts
import {
  bundleEvidence,
  collectChangelogEvidence,
} from '@disco/core';

const evidence = collectChangelogEvidence({ commits, pullRequests });
const entries = bundleEvidence(evidence, config, {
  safeMode: true,
  generatedAt: new Date().toISOString(),
});
```

If AI rewriting is enabled, use `getGeneratedChangelogEntryJsonSchema()` as the
structured output schema and pass results through
`rewriteChangelogEntriesWithAI()`. Invalid output is discarded and the entry
source becomes `deterministic-fallback`.

## Evaluation Fixture

`packages/core/src/fixtures/evals/evidence-mixed.json` exercises the expected
quality bar:

- noisy internal CI work is filtered out
- customer-facing PR labels raise confidence
- build and deployment success become provenance
- release windows stay attached to generated entries

Run it with:

```bash
bun run test -- packages/core/src/evidence.evals.test.ts
```

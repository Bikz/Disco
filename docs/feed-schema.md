# Feed Schema

Disco emits a JSON feed shaped like this:

```json
{
  "project": {
    "name": "Acme",
    "slug": "acme",
    "targetRepo": "../acme",
    "generatedAt": "2026-03-11T18:00:00.000Z",
    "publishedAt": "2026-03-11T18:00:00.000Z",
    "siteUrl": "https://acme.com",
    "sourceOfTruth": "git",
    "reviewMode": "app-writeback"
  },
  "overview": {
    "entries": 12,
    "commitsConsidered": 84,
    "customerVisibleCommits": 16,
    "shippingIntensity": "steady",
    "mode": "deploy",
    "shippedAccuracy": "deploy-correlated"
  },
  "entries": []
}
```

## Entry Fields

Each `entries[]` item includes:

- `id`
- `title`
- `summary`
- `shippedAt`
- `kind`
- `themes`
- `highlights`
- `dayTitle`
- `dayDescription`
- `sources`
- `deploy`
- `links`
- `category`
- `audience`
- `confidence`
- `evidence`
- `flags`
- `visibility`
- `generation`

The last seven fields are present when entries are produced by the evidence
pipeline. They are additive and keep older feed consumers compatible.

## Evidence Provenance

Evidence-backed entries include `evidence[]` references:

```json
{
  "id": "commit:abc123",
  "kind": "commit",
  "title": "feat(widget): add public changelog feed",
  "url": "https://github.com/acme/app/commit/abc123",
  "provider": "github",
  "occurredAt": "2026-05-20T13:08:00.000Z",
  "commitHash": "abc123"
}
```

Supported evidence kinds are `commit`, `pull_request`, `review`, `label`,
`branch`, `build`, `deployment`, `release_tag`, and `release_window`.

`generation.rules` records the deterministic rules used to keep the entry
reviewable. If AI rewriting fails validation, `generation.source` is
`deterministic-fallback` and the original deterministic title/summary remain.

The TypeScript source of truth lives in
[`packages/core/src/types.ts`](../packages/core/src/types.ts).

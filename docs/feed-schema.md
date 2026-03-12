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

The TypeScript source of truth lives in
[`packages/core/src/types.ts`](/Users/bikram/Developer/Disco/packages/core/src/types.ts).

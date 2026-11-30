# @disco/core

`@disco/core` is the public changelog generation engine behind Disco.

It includes:

- config loading and validation
- commit filtering heuristics
- changelog bundling and output shaping
- high-level `generateDiscoFeed()` SDK generation
- starter-template scaffolding helpers
- multi-provider AI enrichment
- provider contracts and normalization helpers
- feed and widget surface builders

## Install

```bash
npm install @disco/core
```

## Supported entrypoints

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`

The supported import surface is intentionally narrow and documented in
[OSS and Cloud Contract](https://github.com/Bikz/Disco/blob/main/docs/oss-cloud-contract.md).
Do not import package source files or undocumented subpaths.

## High-level SDK

```ts
import { generateDiscoFeed, mergeConfig } from '@disco/core/node';

const result = await generateDiscoFeed(
  mergeConfig({
    productName: 'Acme App',
    repoPath: '.',
    enrichment: { enabled: false },
  }),
  { skipEnrichment: true },
);

console.log(result.feed.entries);
```

See the root repository docs for setup, schema details, and upgrade guidance:

- [Getting Started](https://github.com/Bikz/Disco/blob/main/docs/getting-started.md)
- [Programmatic API](https://github.com/Bikz/Disco/blob/main/docs/programmatic-api.md)
- [OSS and Cloud Contract](https://github.com/Bikz/Disco/blob/main/docs/oss-cloud-contract.md)
- [Package Consumer Example](https://github.com/Bikz/Disco/blob/main/examples/package-consumer/README.md)
- [Config Reference](https://github.com/Bikz/Disco/blob/main/docs/config-reference.md)
- [Feed Schema](https://github.com/Bikz/Disco/blob/main/docs/feed-schema.md)

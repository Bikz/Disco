# Programmatic API

Disco exposes three supported package entrypoints:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`

These are the only entrypoints Disco Cloud and third-party consumers should
depend on directly.

If you want a runnable end-to-end example instead of snippets, start with the
[Package Consumer Example](/Users/bikram/Developer/Disco/examples/package-consumer/README.md).

## `@disco/core`

Use this entrypoint for shared, runtime-safe changelog logic:

- filtering heuristics
- commit bundling
- pull request enrichment helpers
- feed and widget builders
- provider contracts

Example:

```ts
import {
  buildWidgetSurfaceModel,
  bundleCommits,
  getVisibilityRules,
  isCustomerVisible,
} from '@disco/core';
import type { DiscoConfig, RepoCommitRecord } from '@disco/core/types';

const config: DiscoConfig = {
  productName: 'Example Product',
  repoPath: '../target-repo',
};

const rules = getVisibilityRules(config);
const visibleCommits = commits.filter((commit) =>
  isCustomerVisible(commit, rules),
);
const entries = bundleCommits(visibleCommits, config);
const widget = buildWidgetSurfaceModel({
  project: {
    name: config.productName,
    slug: 'example-product',
    targetRepo: config.repoPath,
    generatedAt: new Date().toISOString(),
    sourceOfTruth: 'git',
    reviewMode: 'app-writeback',
  },
  overview: {
    entries: entries.length,
    commitsConsidered: visibleCommits.length,
    customerVisibleCommits: visibleCommits.length,
    shippingIntensity: 'quiet',
    shippedAccuracy: 'git-inferred',
  },
  entries,
});
```

## `@disco/core/node`

Use this entrypoint for Node-only helpers:

- config loading
- local git ingestion
- webhook delivery
- local artifact writeback

Example:

```ts
import {
  loadDiscoConfig,
  resolveConfiguredOutputPath,
  validateDiscoConfig,
} from '@disco/core/node';

const config = await loadDiscoConfig();
const errors = validateDiscoConfig(config);
if (errors.length > 0) {
  throw new Error(errors.join('\n'));
}

console.log(resolveConfiguredOutputPath(config));
```

## `@disco/core/types`

Use this entrypoint for stable contracts only:

- `DiscoConfig`
- `DiscoFeed`
- `DiscoEntry`
- provider and deploy types

Example:

```ts
import type { DiscoFeed } from '@disco/core/types';

function renderFeed(feed: DiscoFeed) {
  return feed.entries.map((entry) => entry.title);
}
```

## CLI

The public CLI package is `disco`.

Supported command surface:

```bash
disco init
disco generate
disco preview
disco publish
disco backfill
disco validate-config
disco webhook deliver
```

For scripted automation, prefer invoking the CLI as a process instead of
importing CLI internals directly.

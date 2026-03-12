# Package Consumer Example

This example shows the intended public `@disco/core` usage pattern:

- define a `DiscoConfig`
- filter raw commits with `getVisibilityRules()` and `isCustomerVisible()`
- bundle visible commits into changelog entries with `bundleCommits()`
- shape a compact widget payload with `buildWidgetSurfaceModel()`

## Run from this repository

```bash
bun install
bun run example:consumer
```

The example prints a small JSON payload containing:

- the visible commit subjects
- the first generated changelog entry
- the widget surface model

## Reuse outside this repository

In your own project, install the published packages:

```bash
npm install @disco/core
npm install --save-dev disco
```

Then copy the same import pattern used in
[demo.ts](/Users/bikram/Developer/Disco/examples/package-consumer/demo.ts):

```ts
import {
  buildWidgetSurfaceModel,
  bundleCommits,
  getVisibilityRules,
  isCustomerVisible,
} from '@disco/core';
import type { DiscoConfig, DiscoFeed, RepoCommitRecord } from '@disco/core/types';
```

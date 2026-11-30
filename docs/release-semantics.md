# Release Semantics

Disco works best when release evidence has machine-readable meaning before AI
polish runs. The default OSS path is deterministic and can run without a model;
AI should improve wording, not invent release facts.

## Conventional Commits

Use Conventional Commits when possible:

```text
feat(widget): add public changelog feed
fix(api): retry webhook redeliveries safely
perf(search): cache changelog lookups
```

The public runtime helpers parse and validate these subjects:

```ts
import {
  parseConventionalCommit,
  validateConventionalCommit,
} from '@disco/core';

const parsed = parseConventionalCommit('feat(widget): add public feed');
const result = validateConventionalCommit('fix: repair embed cache');
```

Non-conforming subjects are still supported. Disco classifies them with
deterministic heuristics and records lower confidence so reviewers can inspect
the result.

## Keep a Changelog Output

Disco categories map cleanly to Keep a Changelog-style sections:

| Disco category | Suggested section |
| --- | --- |
| `new` | Added |
| `improved` | Changed |
| `fixed` | Fixed |
| `performance` | Changed |
| `security` | Security |
| `breaking` | Changed |
| `internal` | Internal |

Use `mapCategoryToKeepAChangelogSection()` when rendering custom Markdown.
The feed should still keep evidence references; rendered sections are an output
shape, not the source of truth.

## semantic-release

If a repo already uses semantic-release, run Disco after tests and before or
after semantic-release depending on what artifact your app needs:

```yaml
name: release

on:
  push:
    branches:
      - main

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bunx disco validate-config
      - run: bunx disco generate
      - run: npx semantic-release
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

semantic-release can own package versioning and GitHub releases. Disco owns the
customer-facing changelog feed consumed by your app, docs site, or Cloud import.

## Changesets

Disco itself uses Changesets for package release discipline. For monorepos that
already use Changesets, keep Changesets as the versioning source and run Disco
against the application package or workspace whose public changelog should be
generated.

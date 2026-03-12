# ADR 0034: Public API Pruning Strategy

## Context

Disco now has the correct top-level OSS package shape:

- `@disco/core`
- `@disco/core/node`
- `@disco/core/types`
- `disco`

But those packages still expose too many low-level helpers because the
monorepo split optimized for safety and speed. `Disco-Cloud` also still
re-exports OSS barrels wholesale, which makes the private repo accidentally
depend on internal implementation details.

If we leave the current surface in place:

- OSS users get a confusing contract
- future refactors become harder
- `Disco-Cloud` stays coupled to public repo internals

## Decision

We will keep the public OSS product categories exactly as they are:

- CLI
- core engine
- node helpers
- stable types/contracts

We will **prune internal helpers from the public barrels** and narrow the
documented surface to the real OSS user journeys.

We will do this in three steps:

1. document the stable contract in the OSS repo
2. update `Disco-Cloud` to stop re-exporting OSS barrels wholesale
3. remove undocumented low-level helpers from the public OSS barrels

## Alternatives Considered

### Leave the broad surface in place

Pros:

- zero short-term migration work

Cons:

- confusing public API
- accidental support burden
- private repo stays tightly coupled to OSS internals

### Remove large parts of OSS entirely

Pros:

- smaller public repo

Cons:

- worse developer adoption
- weaker standalone value
- undermines the open-core story

### Keep package categories, prune helper sprawl

Pros:

- preserves adoption-friendly OSS shape
- improves clarity
- strengthens the `Disco` / `Disco-Cloud` boundary

Cons:

- requires an explicit migration in `Disco-Cloud`
- some refactoring work before the first trimmed release

## Consequences

Positive:

- clearer public contract
- easier package maintenance
- cleaner split between OSS and hosted product

Costs:

- `Disco-Cloud` must migrate off broad re-export wrappers
- future OSS releases must treat the narrowed surface as a compatibility
  promise

## Rollback

If pruning breaks real consumers or creates too much friction, we can:

1. temporarily re-export a removed helper in the next patch release
2. document it as transitional
3. continue the migration with a slower deprecation schedule

The package categories themselves are not being removed, so rollback is limited
to export-surface adjustments rather than architectural reversal.

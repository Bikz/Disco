# ADR 0033: Package Release Boundary for Disco OSS

## Context

Disco is now split into a public open-core repository and a private hosted
Disco Cloud repository. The OSS repo needs to be consumable as a real package
boundary, not just as a source checkout. Without a compiled package flow,
Disco Cloud remains structurally coupled to repo layout instead of depending on
versioned public artifacts.

## Decision

Disco will publish two public packages:

- `@disco/core`
- `disco`

The OSS repo will:

- build compiled `dist` outputs with `tsup`
- ship package-specific README and LICENSE files
- use Changesets for versioning and release coordination
- validate tarballs with a `pack:check` smoke test before release

Disco Cloud should move toward consuming pinned released versions of these
packages instead of relying on direct source coupling.

## Alternatives

### Keep source-only packages

Pros:
- less release tooling

Cons:
- fragile npm story
- unclear boundary for Disco Cloud
- easier to accidentally depend on repo-only layouts

### Keep using a git submodule as the main integration

Pros:
- simple short-term synchronization

Cons:
- not a real product contract
- harder to version, publish, and support for outside users

## Consequences

Pros:
- clearer OSS product boundary
- real npm-compatible packaging
- safer future Disco Cloud upgrades
- stronger confidence that the public repo works independently

Cons:
- more build and release tooling to maintain
- compiled package output becomes part of the support surface

## Rollback

If the packaging layer proves too heavy, Disco can stop publishing packages and
return to source-only consumption, but the package metadata and tarball checks
can remain without harming local development.

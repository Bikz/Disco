# ADR 0031: Open-Core Product Boundary

## Context

Disco has grown into two things at once:

- a trustworthy changelog generation engine
- a hosted control plane for review, publish, delivery, and analytics

The repository now contains both the engine-side logic that makes Disco
credible and the hosted runtime that makes Disco monetizable. Without a clear
boundary, Disco risks either:

- keeping too much closed and weakening trust and adoption, or
- opening too much and giving away the hosted SaaS moat

The product direction is explicitly toward "Mintlify for changelogs," which
means Git-native adoption should stay easy while the hosted workflow remains a
valuable paid upgrade.

## Decision

Adopt an **open-core model with a clearly closed hosted runtime**.

Specifically:

- open source the deterministic engine, config/schema surface, CLI, local
  preview/writeback artifacts, and feed/widget contracts
- keep the hosted control plane, Bun API, worker runtime, Convex backend,
  GitHub OAuth/App hosted lifecycle, billing, analytics, secure delivery, and
  custom-domain hosting primitives closed source

The recommended public package surface is:

- `@disco/core`
- `disco` CLI
- optional public widget/feed renderer package

The recommended closed runtime surface is:

- `apps/api`
- `convex`
- `src/server`
- hosted dashboard/account/billing flows

## Alternatives

### Keep the whole product closed source

Rejected because Disco’s adoption and trust story depend on teams being able to
inspect and run the core engine themselves.

### Open source the entire stack

Rejected because it gives away the hosted workflow, billing, analytics, and
operational systems that form Disco Cloud’s monetization layer.

### Use a source-available license for almost everything

Rejected for now because it adds licensing complexity and blurs the product
boundary at a stage where Disco needs simplicity and a clear upgrade story.

## Consequences

### Positive

- Disco keeps a strong developer-trust and bottoms-up adoption wedge.
- Disco Cloud remains clearly monetizable around workflow, hosting, and ops.
- The upgrade path from local/CI adoption to hosted usage is easier to explain.
- Public package boundaries will force cleaner architecture.

### Negative

- The repo/package split will take intentional cleanup work.
- Some teams will self-host the open core and never convert.
- Public APIs for the engine and CLI must be maintained more carefully.

## Rollback

If open-core packaging proves too costly or weakens monetization, Disco can:

- keep the published engine surface stable
- stop broadening the open package set
- move new hosted-only features exclusively into the closed runtime

Do not collapse the engine back into a closed runtime unless the business model
fundamentally changes.

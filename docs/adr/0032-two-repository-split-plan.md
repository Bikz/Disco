# ADR 0032: Two-Repository Split Plan

## Context

Disco is now one repository containing both:

- the open-core changelog engine and CLI
- the hosted Disco Cloud runtime

This creates confusion around licensing, contribution boundaries, operational
secrets, and the long-term package story. Disco needs a clean open-core model,
but the hosted runtime should remain private.

## Decision

Split Disco into two repositories:

1. `disco` as the public open-core repository
2. `disco-cloud` as the private hosted runtime repository

The split will not happen as an immediate raw copy. Instead:

1. refactor the current repository into explicit public/private package
   boundaries
2. extract the private hosted runtime into `disco-cloud`
3. clean the current repository into the public `disco` repo

The current `Disco` repository remains the canonical public repo.

## Alternatives

### Keep one mixed repository with selective licensing

Rejected because it keeps operational and contribution boundaries muddy and
makes it harder to publish a clean open-core product.

### Create a new public repo and keep the current repo private

Rejected because the current repository name and history are already aligned
with the public product identity.

### Copy files into a second repo without package cleanup

Rejected because it would duplicate logic, lose clarity, and create long-term
drift between the public and private codebases.

## Consequences

### Positive

- clearer product boundary
- cleaner public OSS experience
- private hosted runtime can evolve independently
- easier package publishing and versioning for `@disco/core`

### Negative

- short-term refactor cost
- two-repo release coordination becomes necessary
- some shared files must be split before extraction

## Rollback

If the two-repo split proves too operationally expensive, keep the monorepo
refactor and stop before extraction. The explicit package boundaries will still
improve clarity even if both public and private code temporarily remain in one
repository.

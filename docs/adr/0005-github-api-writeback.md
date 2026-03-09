# ADR 0005: GitHub API Writeback for Hosted Publish

## Context

Disco’s hosted flow can now onboard GitHub projects, queue webhook-driven jobs,
and refresh from GitHub REST data.

The biggest remaining hosted trust gap is publish execution:

- approved drafts still depend on local git for commit/writeback
- that is fine for CLI and local demo mode
- it is not a production path for a hosted SaaS

## Decision

Disco will add a GitHub API writeback service for the hosted publish flow.

The first version:

- targets GitHub repositories only
- uses GitHub’s git data APIs to create one commit for all Disco artifact files
- creates the writeback branch when missing
- updates the branch ref to the new commit
- leaves the local git writeback path intact as the fallback for OSS/CLI mode and
  non-GitHub repositories

This keeps Disco’s existing local workflow stable while giving hosted publish a
real remote execution path.

## Alternatives

### 1. Keep hosted publish on local git only

Pros:

- lowest short-term effort

Cons:

- not a credible hosted architecture
- ties publish correctness to filesystem assumptions

### 2. Use the contents API one file at a time

Pros:

- straightforward implementation

Cons:

- creates multiple commits per publish
- weakens the “one approved publish = one writeback commit” product story

### 3. Wait until GitHub App token exchange is complete

Pros:

- fewer interim auth assumptions

Cons:

- delays the biggest hosted trust improvement

## Consequences

### Positive

- Hosted Disco can now publish approved artifacts back to GitHub without local
  repo access.
- The writeback result still maps cleanly to branch URL, commit URL, and
  publish timestamp in the control plane.
- Local git writeback remains unchanged for OSS and development flows.

### Negative

- The first hosted implementation still uses a token-based execution path rather
  than a full GitHub App installation token lifecycle.
- PR-mode writeback is still not part of the hosted path yet.

## Rollback

If the GitHub API path causes issues, Disco can roll back by:

- disabling the hosted GitHub writeback branch in `publishApprovedDraft`
- continuing to use the existing local git writeback path
- keeping the GitHub API writeback service unused until it is hardened further

Because the local writeback path remains intact, rollback would not affect the
core OSS workflow.

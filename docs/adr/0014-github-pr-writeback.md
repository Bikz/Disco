# ADR 0014: GitHub PR Writeback

## Context

Disco already supports hosted GitHub commit-mode writeback for approved
changelogs, but a sellable hosted product needs a safer option for repositories
with branch protections and collaborative review requirements.

The previous GitHub branch update path also used a forced ref update, which was
too risky for production-facing publish automation.

## Decision

Add GitHub PR-mode writeback and make hosted branch updates fast-forward only.

Specifically:

- support `pull-request` writeback strategy for GitHub-backed publish flows
- create or reuse an open PR for the managed Disco writeback branch
- surface PR metadata in the writeback result shown in the dashboard
- stop force-updating GitHub refs and return an actionable conflict error when
  the managed branch has changed remotely

## Alternatives

### Keep commit-only GitHub writeback

Rejected because many teams need a reviewable publish artifact instead of direct
commits to the managed branch.

### Force-update the writeback branch to avoid conflicts

Rejected because it can overwrite remote branch history and makes hosted
publishes less trustworthy.

### Require PR mode for all GitHub projects

Rejected because commit mode is still the fastest path for lower-friction teams
and local development flows.

## Consequences

### Positive

- Disco can support stricter repository workflows without giving up Git-backed
  publish artifacts.
- Hosted publish errors are safer and easier to reason about.
- The control plane can explain branch, commit, and PR outcomes clearly.

### Negative

- Writeback logic is more complex and now depends on GitHub PR endpoints in
  addition to Git data endpoints.
- Existing PR reuse adds more API calls during publish.

## Rollback

If PR-mode writeback causes instability, keep the non-force branch update path
but disable PR creation and fall back to commit-mode writeback for GitHub
projects.

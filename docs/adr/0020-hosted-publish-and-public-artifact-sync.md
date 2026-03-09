# ADR 0020: Hosted Publish and Public Artifact Sync

## Context

Disco's hosted dashboard now runs against the Bun API and Convex state path,
but a few important control-plane actions still depended on old local-style API
assumptions:

- bootstrapping the current project snapshot
- session-scoped sync and backfill actions
- approving a draft through the hosted runtime
- keeping public hosted/feed/widget metadata in sync after publish

That mismatch made the hosted dashboard feel production-ready in the UI while
still depending on demo-era behavior underneath.

## Decision

Disco now treats the Bun API as the production control-plane boundary for these
actions:

- `GET /api/project` returns the current session-scoped snapshot
- `POST /api/projects/sync` and `POST /api/projects/backfill` provide
  compatibility routes for session-scoped project automation
- `POST /api/drafts/:draftId/approve` performs hosted-safe publish work through
  `publishApprovedDraft`, using GitHub App installation tokens when the project
  is GitHub-backed
- successful hosted publishes now upsert public artifact metadata in Convex for:
  - hosted changelog pages
  - public feed JSON
  - widget JSON
  - widget loader script

The Bun API also now returns explicit `401`/`403` responses for hosted auth and
billing authorization failures instead of surfacing them as generic server
errors.

## Alternatives

### Keep the old local compatibility behavior

This would have been less work short term, but it would keep the hosted control
plane partially dependent on the demo/local runtime.

### Queue publish approval entirely through jobs only

This is still viable later, but it would not solve the immediate mismatch
between the dashboard's "approve latest draft" flow and the hosted Bun API.

### Skip public artifact metadata until object storage exists

That would postpone useful hosting primitives and make custom-domain-ready
surface resolution harder to layer in later.

## Consequences

### Positive

- Hosted dashboard actions now align more closely with the real production
  runtime shape.
- Draft approval in hosted mode now performs the same publish/writeback loop the
  product promises.
- Public artifact metadata is durable and ready for later host/path-based
  routing improvements.
- Authentication and billing failures now fail cleanly for users.

### Negative

- The Bun API now contains more orchestration logic and needs continued tests as
  more publish and artifact flows are added.
- Public routes still render primarily from current snapshot data; artifact
  metadata is durable now, but full artifact-first serving is still a follow-up.

## Rollback

If this publish/data-flow approach proves too eager or too coupled to the Bun
API, Disco can roll back by:

1. reverting the hosted approval route to a review-only mutation
2. removing public artifact upserts from hosted publish
3. falling back to direct snapshot reads for all public surfaces

The Convex state model and GitHub writeback implementation would remain usable.

# Disco Execution Plan

## Current Product Position

Disco has moved beyond a prototype engine and now has:

- a stable changelog generation core
- review/edit/approve semantics
- Git-backed writeback artifacts
- a hosted changelog surface
- a Convex-backed Cloud state path

The product is not ship-ready yet because the core hosted journeys are still missing:

- real user identity and authorization
- real multi-project/workspace scoping
- GitHub App callbacks and install token lifecycle
- compare-range and backfill ingestion depth
- production GitHub writeback

## North Star User Journeys

1. A product lead signs in with GitHub, installs Disco, selects a repo, and creates a project.
2. Disco automatically generates a draft when shipped code changes.
3. A reviewer edits and approves the draft with attributable identity and policy enforcement.
4. Disco writes approved artifacts back to the repo and publishes the hosted changelog.
5. A team embeds the changelog and distributes it across channels.
6. A customer subscribes to updates and receives reliable follow-up notifications.

## Feature Status

### Ship-ready

- deterministic changelog generation core
- fixture-backed generation tests
- local review/writeback loop
- local quality gates

### Partial

- hosted dashboard UX
- hosted changelog page
- Convex-backed Cloud state
- channel publishing metadata
- subscriber capture
- guided onboarding with editable repository and deploy settings
- guided onboarding with editable channel destinations

### Missing or not production-ready

- auth and workspace membership
- project scoping beyond a singleton state bridge
- GitHub App install flow
- webhook ingress and idempotent jobs
- production GitHub API writeback
- billing and operational hardening

## Prioritization

### Current phase

Hosted GitHub ingestion is now the highest-ROI ship blocker.

Reason:

- Disco now has GitHub onboarding, webhook automation, and a first API-backed sync path.
- The remaining hosted gap is ingestion depth: compare ranges, backfills, and real shipped-boundary computation.
- Closing that gap gets us much closer to trustworthy production writeback and monetizable hosted automation.

## Active Epic

## Epic 4: Webhook Ingress, Security, and Job Backbone

### Goal

Give Disco Cloud a production-quality automation backbone: verified webhook ingress, idempotent event handling, and a durable job model that can drive draft generation and publish actions.

### Acceptance criteria

- webhook payloads have a first-class domain model and are persisted durably
- GitHub webhook verification and idempotency are designed and scaffolded
- Disco can enqueue background work instead of coupling product flows to request lifetimes
- local development retains a simple harness for replaying webhook events

### Scope for this implementation slice

- add webhook delivery and job records to the shared Cloud model
- create a verified ingress contract for GitHub webhook payloads
- add local/job harness primitives that can replay and inspect queued work
- surface webhook/job health in the dashboard

### Out of scope for this slice

- API-first GitHub commit ingestion
- production GitHub writeback

## Next Epics

1. Epic 4: Webhook Ingress, Security, and Job Backbone
2. Epic 5: API-First GitHub Ingestion and Backfills
3. Epic 6: Approval, Publish, and GitHub Writeback
4. Epic 7: Hosted Auth and Attributed User Sessions

## Definition of Done for the current slice

- planning docs refreshed
- ADR written
- code implemented
- tests and checks green
- progress committed atomically

## Progress Log

- [x] Core engine modularized and stabilized
- [x] Local Cloud review/writeback flow
- [x] Hosted changelog product surface
- [x] Convex foundation and first hosted state path
- [x] Multi-tenant hosted identity and project scoping
- [x] Role-aware authorization across local API, Convex, and dashboard
- [x] Guided repository, deploy, and channel setup onboarding
- [x] Project-scoped GitHub App onboarding model and dashboard panel
- [x] Webhook deliveries and queued jobs in the shared Cloud model
- [x] Local API and Convex automation health surfaces
- [x] API-backed GitHub sync path for hosted automation jobs
- [ ] Hosted auth and user attribution
- [ ] Real GitHub App install and callback flow
- [ ] Compare-range and backfill ingestion depth
- [ ] Production GitHub writeback

## Next Phase

### Epic 6: Approval, Publish, and GitHub Writeback

#### Goal

Replace the remaining local-only writeback path with production GitHub API writeback so hosted Disco can commit approved artifacts back to customer repos safely.

#### Acceptance criteria

- Approved draft publish can write back to GitHub without local git access.
- Branch creation and file updates happen through GitHub APIs.
- Disco can choose direct commit or PR mode through a hosted-safe execution path.
- The control plane reports GitHub writeback success and failure clearly.

#### First implementation slice

- add a GitHub writeback service for branch and file updates
- move the hosted publish flow off local git assumptions
- preserve the current local git writeback path for OSS/CLI mode
- surface GitHub writeback metadata in the control plane

#### Current status

- [x] GitHub onboarding is now a first-class setup surface with durable state
- [x] repository provider changes now reset GitHub onboarding to sane defaults
- [x] webhook ingress contract
- [x] job queue and idempotency model
- [x] background automation for draft generation and publish flows
- [x] API-backed GitHub commit ingestion
- [ ] compare-range ingestion for shipped boundaries
- [ ] historical backfills and range-based draft generation

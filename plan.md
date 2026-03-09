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
- GitHub App onboarding
- webhook-driven automation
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

GitHub-first onboarding is now the highest-ROI ship blocker.

Reason:

- Disco already has role-aware authorization and project-scoped setup surfaces.
- The next missing step is a credible GitHub installation journey teams can understand and trust.
- Once onboarding is modeled clearly, webhook automation and production GitHub writeback can land on a stable product contract.

## Active Epic

## Epic 3: GitHub Identity and GitHub App Onboarding

### Goal

Make GitHub the first-class hosted onboarding path for Disco Cloud, with a durable project-scoped installation model that can evolve into real App install, repo discovery, and webhook health.

### Acceptance criteria

- Projects persist GitHub App install state, account selection, repository selection mode, and webhook readiness.
- The dashboard exposes GitHub onboarding as a dedicated setup surface instead of burying it inside generic readiness flags.
- Switching the repository provider to GitHub initializes Disco into a ready-to-install state.
- The state is available in both the local API path and the Convex path.
- Local fallback remains intact while real App auth/install callbacks are still unimplemented.

### Scope for this implementation slice

- add a shared GitHub App onboarding domain model
- persist that model through local API and Convex mutations
- expose a dedicated GitHub onboarding panel in the dashboard
- connect launch-readiness UX to GitHub installation health

### Out of scope for this slice

- real GitHub App installation callbacks
- webhook ingestion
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
- [ ] Hosted auth and user attribution
- [ ] Real GitHub App install and callback flow
- [ ] Webhook-driven automation
- [ ] Production GitHub writeback

## Next Phase

### Epic 4: Webhook Ingress, Security, and Job Backbone

#### Goal

Give Disco Cloud a production-quality automation backbone: verified webhook ingress, idempotent event handling, and a durable job model that can drive draft generation and publish actions.

#### Acceptance criteria

- webhook payloads have a first-class domain model and are persisted durably
- GitHub webhook verification and idempotency are designed and scaffolded
- Disco can enqueue background work instead of coupling product flows to request lifetimes
- local development retains a simple harness for replaying webhook events

#### First implementation slice

- add webhook delivery and job records to the shared Cloud model
- create a verified ingress contract for GitHub webhook payloads
- add local/job harness primitives that can replay and inspect queued work
- surface webhook/job health in the dashboard

#### Current status

- [x] GitHub onboarding is now a first-class setup surface with durable state
- [x] repository provider changes now reset GitHub onboarding to sane defaults
- [ ] webhook ingress contract
- [ ] job queue and idempotency model
- [ ] background automation for draft generation and publish flows

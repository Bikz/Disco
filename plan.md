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

Finish Epic 2 before moving to GitHub onboarding.

Reason:

- It directly unblocks authenticated review, attributable activity, and GitHub onboarding.
- It reduces product risk more than adding more UI polish.
- It preserves the local product loop while making the hosted model real.

## Active Epic

## Epic 2: Hosted Identity and Authorization

### Goal

Move Disco Cloud from seeded viewer identity to authenticated users and enforceable roles without breaking the current project loop.

### Acceptance criteria

- Convex-backed user identity is available in the hosted app.
- Review, approval, and publish actions are attributed to the signed-in user.
- Workspace membership roles gate at least publish and settings mutations.
- Existing draft/review/publish behaviors continue to work.
- Local fallback remains intact when hosted auth is not configured.

### Scope for this implementation slice

- add hosted auth provider wiring
- thread authenticated user identity into Convex mutations
- enforce role-aware guards for publish-sensitive actions
- surface the signed-in user state clearly in the dashboard

### Out of scope for this slice

- GitHub App installation
- webhook ingestion
- production writeback through GitHub APIs

## Next Epics

1. Epic 3: GitHub Identity and GitHub App Onboarding
2. Epic 4: Webhook Ingress, Security, and Job Backbone
3. Epic 5: API-First Ingestion and PR Enrichment
4. Epic 6: Approval, Publish, and GitHub Writeback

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
- [ ] Hosted auth and user attribution
- [ ] GitHub auth and app onboarding
- [ ] Webhook-driven automation
- [ ] Production GitHub writeback

## Next Phase

### Epic 2: Hosted Identity and Authorization

#### Goal

Move Disco Cloud from demo actors to authenticated users and enforceable roles without breaking the current project loop.

#### Acceptance criteria

- Convex-backed user identity is available in the hosted app.
- Review, approval, and publish actions are attributed to the signed-in user.
- Workspace membership roles gate at least publish and settings mutations.
- Local fallback remains usable for development when hosted auth is not configured.

#### First implementation slice

- add hosted auth provider wiring
- thread authenticated user identity into Convex mutations
- enforce role-aware guards for publish-sensitive actions
- surface the signed-in user state clearly in the dashboard

#### Current status

- [x] role-aware guards now exist across local API, Convex mutations, and the dashboard
- [x] review actions now default to the current viewer identity instead of freeform reviewer spoofing
- [ ] hosted auth provider wiring
- [ ] authenticated user identity sourced from Convex auth instead of seeded viewer state

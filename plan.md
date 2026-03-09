# Disco Execution Plan

## Current Product Position

Disco has moved beyond a prototype engine and now has:

- a stable changelog generation core
- review/edit/approve semantics
- Git-backed writeback artifacts
- a hosted changelog surface
- a Convex-backed Cloud state path

The product is not ship-ready yet because the core hosted journeys are still missing:

- real hosted auth provider and server-verified sessions
- real multi-project/workspace scoping
- GitHub App callbacks and install token lifecycle
- compare-range and backfill ingestion depth
- hosted auth-backed reviewer attribution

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
- production GitHub commit-mode writeback
- explicit signed-in and signed-out dashboard session shell
- callback-safe GitHub App install lifecycle in the dashboard

### Missing or not production-ready

- auth and workspace membership
- project scoping beyond a singleton state bridge
- GitHub App install flow
- webhook ingress and idempotent jobs
- compare-range and backfill ingestion depth
- billing and operational hardening

## Prioritization

### Current phase

GitHub App install and callback flow are now the highest-ROI ship blockers.

Reason:

- Disco now has a real session shell for sign-in, attributable review and publish actions, GitHub onboarding, webhook automation, API-backed sync, and hosted-safe commit-mode writeback.
- The next blocked North Star journey is self-serve GitHub onboarding: users still cannot complete a real GitHub App install callback and repository discovery lifecycle.
- Closing that gap unlocks actual repo connection instead of simulated install state.

## Active Epic

## Epic 7: Hosted Auth and GitHub App Install Flow

### Goal

Give Disco Cloud a real hosted identity and installation flow so teams can sign in, connect GitHub, and perform attributable review and publish actions.

### Acceptance criteria

- hosted users can authenticate into the dashboard
- GitHub App installation state can be initiated and completed through a real flow
- review and publish actions are attributed to the signed-in user
- local development still has a deterministic fallback when hosted credentials are absent

### Scope for this implementation slice

- add hosted auth session plumbing and route-level gating
- add install-state transitions and callback-safe persistence for GitHub App onboarding
- thread authenticated user identity through review, approval, and publish events
- preserve current local development flows behind explicit fallback behavior

### Out of scope for this slice

- compare-range ingestion and historical backfills
- billing and entitlement gating

## Next Epics

1. Epic 7: Hosted Auth and GitHub App Install Flow
2. Epic 8: Compare-Range Ingestion and Historical Backfills
3. Epic 9: GitHub PR Writeback and Conflict Handling
4. Epic 10: Billing, Entitlements, and Operational Hardening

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
- [x] Hosted-safe GitHub commit-mode writeback for approved changelog publishes
- [x] Hosted session shell and attributable review/publish actions
- [x] Callback-safe GitHub App install preparation and completion flow
- [ ] Real GitHub App install and callback flow
- [ ] Compare-range and backfill ingestion depth
- [ ] PR-mode GitHub writeback and conflict handling

## Next Phase

### Epic 7: Hosted Auth and GitHub App Install Flow

#### Goal

Replace seeded viewer state with authenticated hosted users and a real GitHub App installation lifecycle.

#### Acceptance criteria

- Hosted sessions gate protected routes and actions cleanly.
- Review, change-request, approval, and publish actions are attributed to the signed-in user.
- GitHub onboarding can represent real install initiation, callback completion, and repo selection readiness.
- Local development remains usable without blocking on external credentials.

#### First implementation slice

- add GitHub App callback and install persistence in the project model
- connect onboarding state to real callback parameters and repository selection updates
- surface install lifecycle blockers and next actions in the dashboard
- preserve the new attributable session shell while a real hosted auth provider lands later

#### Current status

- [x] GitHub onboarding is now a first-class setup surface with durable state
- [x] GitHub install sessions now persist callback state, install timing, and install errors
- [x] repository provider changes now reset GitHub onboarding to sane defaults
- [x] webhook ingress contract
- [x] job queue and idempotency model
- [x] background automation for draft generation and publish flows
- [x] API-backed GitHub commit ingestion
- [x] GitHub commit-mode writeback for approved publishes
- [x] hosted session shell and attributed sessions
- [ ] real install callback and repo discovery flow

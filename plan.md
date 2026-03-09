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
- GitHub App webhook-backed automation and installation-scoped sync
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
- post-install GitHub repository discovery with branch sync
- installation-token-backed GitHub server auth for discovery, sync, and writeback
- compare-range aware webhook sync from GitHub push boundaries
- missed-event recovery via stored GitHub sync head cursor

### Missing or not production-ready

- auth and workspace membership
- project scoping beyond a singleton state bridge
- GitHub App webhook-backed automation
- webhook ingress and idempotent jobs
- deeper historical backfill ingestion beyond the sync cursor
- billing and operational hardening

## Prioritization

### Current phase

Deeper historical backfill ingestion beyond the sync cursor is now the
highest-ROI ship blocker.

Reason:

- Disco now has a real session shell for sign-in, attributable review and publish actions, GitHub onboarding, webhook automation, API-backed sync, and hosted-safe commit-mode writeback.
- The next blocked North Star journey is automated hosted sync: users can now
  complete a callback-safe install, discover repositories, use
  installation-scoped server auth, hydrate onboarding from installation
  webhooks, sync from webhook compare ranges, and recover from missed events via
  a stored sync cursor, but deeper history backfills are still incomplete.
- Closing that gap unlocks a real GitHub-native onboarding loop instead of a
  partially simulated install state.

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

- finish GitHub onboarding from install initiation through repository discovery
- keep review and publish attribution tied to the active session shell
- preserve current local development flows behind explicit fallback behavior
- stage the codebase for installation-token-backed sync next

### Out of scope for this slice

- compare-range ingestion and historical backfills
- billing and entitlement gating

## Next Epics

1. Epic 7: Hosted Auth and GitHub App Install Flow
2. Epic 8: GitHub Webhooks and Sync Hardening
3. Epic 9: Compare-Range Ingestion and Historical Backfills
4. Epic 10: GitHub PR Writeback and Conflict Handling
5. Epic 11: Billing, Entitlements, and Operational Hardening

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
- [x] Post-install GitHub repository discovery with default-branch sync
- [x] Installation-token-backed GitHub server auth
- [x] GitHub installation webhooks update onboarding state and gate push syncs by connected repo
- [x] Compare-range aware GitHub webhook sync
- [x] Missed-event recovery via GitHub sync cursor
- [ ] Deeper backfill ingestion depth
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
- connect onboarding state to real callback parameters and repository discovery updates
- surface install lifecycle blockers and next actions in the dashboard
- preserve the new attributable session shell while a real hosted auth provider lands later

#### Current status

- [x] GitHub onboarding is now a first-class setup surface with durable state
- [x] GitHub install sessions now persist callback state, install timing, and install errors
- [x] repository provider changes now reset GitHub onboarding to sane defaults
- [x] repository discovery can now hydrate selected repositories and default branch from GitHub
- [x] installation webhooks now hydrate onboarding state and keep unrelated push events out of the sync queue
- [x] webhook ingress contract
- [x] job queue and idempotency model
- [x] compare-range sync now prefers webhook `before`/`after` boundaries over blind recent-commit windows
- [x] manual and automated GitHub sync now recover from the last successful synced head sha
- [x] background automation for draft generation and publish flows
- [x] API-backed GitHub commit ingestion
- [x] GitHub commit-mode writeback for approved publishes
- [x] hosted session shell and attributed sessions
- [x] real install callback and repo discovery flow
- [x] GitHub installation tokens for per-install sync and writeback
- [x] compare-range aware GitHub sync with install-scoped auth
- [x] missed-event recovery via stored sync head
- [ ] deeper history backfill

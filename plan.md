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
- PR-mode writeback and conflict handling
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
- explicit GitHub history backfill with paginated commit ingestion

### Missing or not production-ready

- auth and workspace membership
- project scoping beyond a singleton state bridge
- GitHub App webhook-backed automation
- webhook ingress and idempotent jobs
- billing and operational hardening

## Prioritization

### Current phase

PR-mode writeback and conflict handling is now the highest-ROI ship blocker.

Reason:

- Disco now has a real session shell for sign-in, attributable review and publish actions, GitHub onboarding, webhook automation, API-backed sync, and hosted-safe commit-mode writeback.
- The next blocked North Star journey is trustworthy hosted publish: users can now
  complete a callback-safe install, discover repositories, use
  installation-scoped server auth, hydrate onboarding from installation
  webhooks, sync from webhook compare ranges, and recover from missed events via
  a stored sync cursor, and they can now trigger an explicit deeper backfill for
  onboarding recovery. The next missing layer is conflict-aware publish
  semantics that teams can trust on real repositories.

## Active Epic

## Epic 10: GitHub PR Writeback and Conflict Handling

### Goal

Make Disco publish flows trustworthy on real customer repositories by adding PR-mode writeback, conflict-aware handling, and clearer operator feedback when commit-mode is unsafe.

### Acceptance criteria

- Disco can write approved artifacts to a dedicated GitHub branch and open a PR for review.
- Publish attempts fail safely when branch or file conflicts would overwrite customer work.
- The dashboard explains whether publish used direct commit mode or PR mode and surfaces recovery steps.
- Local development remains usable with deterministic fallback behavior when hosted credentials are absent.

### Scope for this implementation slice

- extend hosted writeback beyond direct commit mode
- add conflict-aware GitHub file/branch handling
- surface PR/writeback outcomes clearly in the control plane
- preserve the existing commit-mode path as the fast default for lower-friction repos

### Out of scope for this slice

- billing and entitlement gating
- full hosted auth provider rollout

## Next Epics

1. Epic 10: GitHub PR Writeback and Conflict Handling
2. Epic 11: Hosted Auth and Workspace Membership
3. Epic 12: Billing, Entitlements, and Operational Hardening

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
- [x] Deeper backfill ingestion depth
- [ ] PR-mode GitHub writeback and conflict handling

## Next Phase

### Epic 10: GitHub PR Writeback and Conflict Handling

#### Goal

Add conflict-aware GitHub PR writeback so hosted publishes are safe on production repositories with real collaboration and branch protections.

#### Acceptance criteria

- Approved drafts can publish through a PR-oriented writeback path.
- Direct commit mode and PR mode are both visible and intentional.
- Writeback conflicts produce actionable operator feedback instead of ambiguous failures.
- Hosted publish metadata captures branch, commit, and PR context when available.

#### First implementation slice

- add a GitHub PR writeback adapter beside the existing commit-mode adapter
- detect and report conflicting file updates before publish completes
- surface writeback mode, branch, and PR state in the dashboard
- keep local writeback tests deterministic while adding hosted GitHub regression coverage

#### Current status

- [x] GitHub compare-range sync and missed-event recovery are in place
- [x] explicit historical backfill is available from the control plane
- [x] GitHub installation tokens are used for hosted sync and writeback
- [x] commit-mode GitHub writeback already works for approved publishes
- [ ] PR-mode GitHub writeback
- [ ] conflict-aware publish errors and recovery guidance

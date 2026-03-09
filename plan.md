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
- durable hosted workspace membership and auth-backed session hydration
- real multi-project/workspace scoping
- GitHub App webhook-backed automation and installation-scoped sync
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
- GitHub PR-mode writeback with fast-forward-safe branch updates
- Convex auth snapshots and hosted identity hydration
- explicit hosted auth runtime modes for production gating
- split auth gate and inline session surfaces
- workspace access roster and role editing
- hosted sign-out URL support for provider-managed sessions

### Missing or not production-ready

- auth and workspace membership
- project scoping beyond a singleton state bridge
- GitHub App webhook-backed automation
- webhook ingress and idempotent jobs
- billing and operational hardening

## Prioritization

### Current phase

Hosted auth and workspace membership are now the highest-ROI ship blockers.

Reason:

- Disco now has a real session shell for sign-in, attributable review and publish actions, GitHub onboarding, webhook automation, API-backed sync, hosted-safe commit-mode writeback, and PR-mode writeback.
- The next blocked North Star journey is true hosted team operation: users can
  now install Disco, sync from GitHub, recover history, and publish via commit
  or PR mode, but identity is still demo-session based instead of being a
  server-verified hosted auth model with durable workspace membership.
- The hosted auth foundation now exists, but Disco still needs a real
  provider-backed sign-in flow and stricter unauthenticated hosted gating.

## Active Epic

## Epic 11: Hosted Auth and Workspace Membership

### Goal

Replace demo-session identity with server-verified hosted auth and durable workspace membership so Disco can support real team collaboration and authorization.

### Acceptance criteria

- Hosted sessions are verified server-side instead of only living in client/demo state.
- Review, publish, and setup actions are attributed to authenticated users with workspace roles.
- Project selection and workspace membership persist cleanly across local and Convex-backed paths.
- Local development still has an explicit fallback mode when hosted auth credentials are absent.

### Scope for this implementation slice

- add a real hosted auth provider path on top of the existing session shell
- persist authenticated users and workspace membership in the Cloud model
- enforce role-aware access from authenticated identity instead of seeded fallback state
- preserve local fallback flows for development and tests

### Out of scope for this slice

- billing and entitlement gating

## Next Epics

1. Epic 11: Hosted Auth and Workspace Membership
2. Epic 12: Billing, Entitlements, and Operational Hardening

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
- [x] PR-mode GitHub writeback and conflict handling
- [x] Convex auth snapshots and hosted identity hydration
- [x] explicit hosted auth runtime modes for production gating
- [x] split auth gate and inline session surfaces
- [x] workspace access roster and role editing
- [x] hosted sign-out URL support for provider-managed sessions

## Next Phase

### Epic 11: Hosted Auth and Workspace Membership

#### Goal

Add server-verified hosted auth and workspace membership so Disco Cloud can move beyond demo-session identity.

#### Acceptance criteria

- Hosted auth can issue real user sessions for the dashboard.
- Review and publish history remain attributable to the authenticated user.
- Workspace membership and role enforcement are durable and not derived only from seeded local state.
- Local development can still opt into the current fallback session shell without breaking tests.

#### First implementation slice

- integrate the chosen hosted auth provider into the dashboard shell
- persist authenticated users and workspace memberships in the Cloud model
- replace seeded viewer bootstrap with authenticated session hydration when available
- keep fallback auth explicit for local-only workflows and tests

#### Current status

- [x] GitHub compare-range sync, missed-event recovery, and explicit backfill are in place
- [x] GitHub installation tokens are used for hosted sync and writeback
- [x] commit-mode and PR-mode GitHub writeback now both work for approved publishes
- [x] hosted branch updates now fail safely instead of force-updating remote refs
- [x] Convex snapshots now carry auth metadata and can hydrate hosted identity
- [x] demo-owned workspaces can now be claimed by a hosted authenticated user
- [x] hosted deployments can now require provider-backed sign-in instead of silently allowing demo access
- [ ] server-verified hosted auth provider
- [x] durable workspace membership and authenticated session hydration
- [ ] provider-backed hosted sign-in and sign-out UX
- [x] stricter hosted access gating for unauthenticated Convex sessions

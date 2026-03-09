# Disco Execution Plan

## Current Product Position

Disco has moved beyond a prototype engine and now has:

- a stable changelog generation core
- review/edit/approve semantics
- Git-backed writeback artifacts
- a hosted changelog surface
- a Convex-backed Cloud state path

The product is not ship-ready yet because the core hosted journeys are still missing:

- server-enforced plan gating and workspace entitlements
- artifact-first public hosting and custom-domain-ready resolution
- production-grade observability and alerting
- staging-validated deploy/runbook confidence
- final hosted auth credential rollout and production environment wiring
- hosted security hardening and tenant-isolation verification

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
- production Bun API and Bun worker runtime
- GitHub-only OAuth session flow in the hosted server
- durable Convex-backed jobs for sync, draft generation, publish, and delivery
- Stripe checkout, portal, and webhook billing flow
- session-scoped hosted control-plane API parity for sync, backfill, repo discovery, and draft approval
- durable public artifact metadata for hosted page, feed JSON, widget JSON, and widget loader publishing
- hardened hosted auth/session boundaries and published-only public surfaces
- artifact-backed public payload storage for hosted HTML, feed JSON, and widget JSON

### Missing or not production-ready

- server-side billing entitlement gating
- artifact-first public serving and host/domain resolution
- custom-domain verification lifecycle
- production observability wiring (Sentry/OTEL/alerts)
- deployment environment validation beyond workflow scaffolding

## Prioritization

### Current phase

Billing entitlements and public distribution reliability are now the highest-ROI ship blockers.

Reason:

- Disco now has a real hosted auth path, GitHub App onboarding, webhook-backed
  automation jobs, Bun API/worker runtime, and hosted-safe publish/writeback.
- The next blocked North Star journeys are monetization and reliable public
  distribution: teams can generate and publish, but plan limits are not enforced
  server-side yet and public hosting still leans more on snapshots than durable
  artifact resolution.
- Shipping Disco as a sellable SaaS now depends more on entitlements,
  distribution hardening, and ops confidence than on dashboard identity work.

## Active Epic

## Epic 12: Billing Entitlements and Public Distribution

### Goal

Turn Disco's hosted runtime into a sellable, enforceable SaaS by adding
workspace plan gating and making public changelog/feed/widget serving rely on
durable hosted artifact metadata instead of dashboard-era assumptions.

### Acceptance criteria

- Workspace plans and limits are enforced server-side.
- Hosted/public endpoints can resolve published artifacts without relying only
  on the current in-memory-style snapshot path.
- Billing state is visible in the dashboard and reflected in gated behavior.
- Embed/feed/widget surfaces have stable copy-paste snippets and production-safe
  routing.

### Scope for this implementation slice

- add server-side workspace entitlement helpers
- gate projects, automation, and advanced hosted features by plan
- harden public feed/widget/page resolution around durable public artifact records
- polish the dashboard billing/embed surfaces so teams understand what they get

### Out of scope for this slice

- full automated custom-domain provisioning
- enterprise SSO and audit logging

## Next Epics

1. Epic 12: Billing Entitlements and Public Distribution
2. Epic 13: Observability, Alerts, and Production Runbooks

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
- [x] production Bun API and Bun worker runtime foundation
- [x] Stripe checkout, portal, and webhook billing flow
- [x] hosted control-plane Bun API parity for current-session bootstrap, backfill, repo discovery, and draft approval
- [x] durable public artifact metadata sync on hosted publish
- [x] durable public artifact payload storage and serving for hosted HTML, feed JSON, and widget JSON
- [x] widget loader support for scoped workspace/project public routes
- [x] workspace entitlement model for starter, growth, and enterprise
- [x] server-side gating for webhook automation, backfill, widget access, advanced channel publish, and enterprise custom domains
- [x] hosted page settings save path in the Bun API with Git-backed GitHub writeback
- [x] artifact-first public route gating for hosted page, feed JSON, and widget JSON
- [x] host-based public route resolution primitives for custom-domain-ready hosted pages
- [x] Sentry and OTEL-backed observability hooks for the Bun API and worker
- [x] custom-domain verification status and DNS check action in the hosted control plane
- [x] deployable Cloud Monitoring alert policies and operator runbooks
- [x] deploy-time hosted smoke validation for API, auth, widget, and public surfaces
- [x] frontend route and panel code-splitting to remove the production bundle warning
- [x] secure per-channel credential storage for Slack, Discord, and email delivery setup
- [x] worker-backed publish and delivery execution using stored channel credentials
- [x] Convex/API/worker snapshot metadata preservation for sync and publish recovery
- [x] production runtime now fails closed instead of silently booting the demo shell
- [x] Bun API now serves the built dashboard bundle and deploy workflows inject hosted frontend runtime env
- [x] hosted auth/session, worker secret, and public-surface hardening for tenant isolation and approved-only output

## Next Phase

### Epic 12: Billing Entitlements and Public Distribution

#### Goal

Make Disco's monetization and public delivery surfaces production-ready.

#### Acceptance criteria

- Workspace plans and limits are enforced server-side.
- Billing status is visible and actionable in the dashboard.
- Public hosted/feed/widget routes can resolve durable published artifact metadata.
- Embed snippets match the real routed public surface shape.

#### First implementation slice

- add workspace entitlement helpers based on Stripe-backed billing state
- gate project creation and advanced hosted features by plan
- make public routes aware of durable public artifact metadata and custom-domain-ready host state
- tighten the dashboard billing and embed surfaces to reflect actual runtime limits

#### Current status

- [x] GitHub OAuth sessions, GitHub App automation, and Bun API/worker runtime are in place
- [x] Stripe checkout, portal, and webhook processing are in place
- [x] hosted publish now syncs public artifact metadata into Convex
- [x] widget loader now supports scoped workspace/project public routes
- [x] workspace plan gating and entitlements
- [x] artifact-first public serving and host resolution
- [x] custom-domain-ready dashboard status and verification flow
- [x] Sentry and OTEL hooks for hosted publish, webhook ingress, and worker execution
- [x] alert routing and hosted failure runbooks

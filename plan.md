# Disco Production SaaS Plan

## Purpose

This document turns Disco's current direction into an execution plan for a production SaaS.

It is intentionally grounded in the current repository:

- the changelog engine is already strong
- local review/writeback flows already exist
- hosted page and control-plane prototypes already exist
- Convex-backed Cloud state now exists as a real migration path

The goal is to incrementally evolve Disco from a strong local product prototype into a GitHub-first hosted SaaS without throwing away the existing engine.

## Product Thesis

Disco should become the system that turns shipped code into reviewed, customer-facing changelogs.

The winning wedge is not "AI release notes."

The winning wedge is:

- shipped-state awareness
- deterministic generation with optional AI polish
- review-before-publish
- Git-backed writeback
- hosted distribution surfaces

## Strategic Direction

The production path is:

1. Freeze and package the core engine.
2. Build a real multi-tenant hosted backend.
3. Make GitHub App onboarding the default integration.
4. Move automation to webhook-driven jobs.
5. Keep Git-backed approved artifacts as the durable output.

## Current Baseline

### What Disco already has

- Modular generation, filtering, enrichment, and feed assembly under `src/core/*`
- Golden tests and local publish-flow tests
- Draft generation, editing, review, approval, and writeback semantics
- Hosted changelog UI and a working dashboard prototype
- Channel models for hosted page, embed, widget, Slack, Discord, and email digest
- Local Cloud API harness for end-to-end product simulation
- Convex runtime/provider scaffolding and a first real Convex-backed Cloud state path

### What is still prototype-grade

- Auth and authorization
- Multi-tenant persistence
- GitHub-native onboarding and webhook ingestion
- Production writeback via GitHub APIs
- Durable job execution and retries
- Billing, compliance, and operational hardening

## Delivery Principles

- Keep `@disco/core` trustworthy and independently usable.
- Do not regress the local CLI or local review/writeback loop.
- Prefer GitHub App installation tokens over broad OAuth repo scopes.
- Treat webhook verification, idempotency, and token lifecycle as P0 platform work.
- Preserve review-first and Git-backed publishing as product invariants.
- Ship in thin vertical slices that can be demoed to design partners.

## Epics

## Epic 0: Product Boundaries and Package Freeze

### Objective

Turn the current engine into a stable product boundary that the hosted SaaS can depend on.

### Why now

Without a stable core/server boundary, every SaaS change risks breaking the CLI and local workflows.

### Scope

- Formalize `@disco/core` export surface
- Separate pure/shared modules from server-only modules
- Define versioned feed and artifact contracts
- Keep writeback and local disk/git behaviors in server-side modules only

### Current repo anchors

- `src/core/generation/*`
- `src/core/filtering.ts`
- `src/core/pull-requests.ts`
- `src/core/enrichment.ts`
- `src/core/types.ts`
- `src/core/writeback.ts`

### Deliverables

- Stable public exports for core generation and feed types
- Explicit `shared` vs `server` boundaries
- Release/versioning discipline for the CLI and core package
- Clear "supported contract" documentation

### Exit criteria

- A downstream repo can consume Disco without editing engine code
- The feed schema is explicitly versioned
- Shared modules do not import Node-only or Git-only code

## Epic 1: Multi-Tenant Cloud Backend

### Objective

Replace local-only persistence with a real hosted control-plane data model.

### Why now

Everything customer-facing depends on durable projects, drafts, channels, analytics, and membership.

### Scope

- Workspaces
- Users
- Membership and roles
- Projects
- Drafts
- Deploy events
- Published entries
- Channel config and delivery logs
- Subscribers
- Analytics events

### Recommended implementation

- Use Convex as the first production backend path for application state
- Keep the current snapshot-style bridge temporarily where it speeds migration
- Normalize into first-class tables incrementally, not in one rewrite

### Current repo anchors

- `convex/schema.ts`
- `convex/cloud.ts`
- `src/core/cloud-store.ts`
- `src/core/cloud-state.ts`
- `src/hooks/useConvexCloudProject.ts`

### Deliverables

- Durable workspace/project records
- Real project-scoped queries and mutations
- Role-aware user attribution for review actions
- Removal of local file persistence from the hosted runtime path

### Exit criteria

- Hosted Disco state no longer depends on local disk
- Multiple workspaces and projects can coexist safely
- Review and publish activity is user-attributed

## Epic 2: GitHub Identity and GitHub App Onboarding

### Objective

Make GitHub the primary production identity and repo integration surface.

### Why now

This is the fastest path to a trustworthy self-serve onboarding flow.

### Scope

- GitHub-only login
- GitHub App install flow
- Installation persistence
- Repo discovery and selection
- Default branch detection
- Installation/repository scope sync

### Product decisions

- GitHub App is the primary repo integration
- OAuth, if used, is for user identity only
- Avoid broad `repo` OAuth scope for login-only flows

### Current repo anchors

- `src/components/providers/DiscoCloudProvider.tsx`
- `src/core/convex-runtime.ts`
- `convex/auth.config.ts`

### Deliverables

- "Continue with GitHub"
- "Install Disco GitHub App"
- Repo picker after install
- Workspace membership tied to GitHub identity

### Exit criteria

- A user can sign in with GitHub
- A user can install the Disco GitHub App on selected repos
- Disco can list accessible repos for a workspace

## Epic 3: Webhook Ingress, Security, and Job Backbone

### Objective

Move Disco Cloud automation from demo/local flows to production-safe event-driven execution.

### Why now

Without a real webhook and job system, onboarding, sync, deploy correlation, and publishing will be brittle.

### Scope

- GitHub webhook ingestion
- Signature verification
- Idempotency
- Queue-backed job execution
- Retry and dead-letter strategy
- Cron safety net for missed events

### Required security behaviors

- Verify `X-Hub-Signature-256`
- Use constant-time comparison
- Persist delivery ids for dedupe
- Record webhook failures and suspicious requests

### Current repo anchors

- `src/core/cloud-api.ts`
- `src/core/providers.ts`
- `src/core/server-providers.ts`

### Deliverables

- `/webhooks/github`
- internal job trigger and dispatcher
- `push`, `installation`, `installation_repositories`, and deploy-related event handling
- backfill/replay tooling

### Exit criteria

- GitHub webhook events can trigger sync/generation jobs safely
- Duplicate events do not create duplicate work
- Failed jobs are retryable and observable

## Epic 4: API-First Ingestion and PR Enrichment

### Objective

Replace local git assumptions with GitHub API-driven ingestion for the hosted product.

### Why now

A SaaS cannot rely on access to the customer's local checkout.

### Scope

- Commit listing
- Compare-range ingestion
- Changed-file collection
- Commit-to-PR mapping
- Deploy boundary ingestion

### Current repo anchors

- `src/core/ingestion.ts`
- `src/core/pull-requests.ts`
- `src/core/server-providers.ts`
- `scripts/generate-updates.ts`

### Deliverables

- GitHub API client layer for installation tokens
- Compare-based shipped boundary ingestion
- PR enrichment using commit SHA lookups
- Rate-limit-aware request strategy

### Exit criteria

- Hosted Disco can generate drafts without a local repo clone
- Entries link back to PRs and commits reliably
- Deploy-correlated mode works from GitHub and deploy inputs

## Epic 5: Draft Generation and Review Workspace

### Objective

Make the Disco dashboard a real team review product instead of a prototype shell.

### Why now

This is the trust layer customers will pay for.

### Scope

- Draft queue
- Draft detail view
- Inline edits
- Reviewer assignment
- Approval policies
- Change requests
- Review timeline and diffing

### Current repo anchors

- `src/components/cloud/ControlPlanePanel.tsx`
- `src/hooks/useCloudProject.ts`
- `src/core/cloud-store.ts`

### Deliverables

- Production draft editor route
- Persisted review actions
- Reviewer policy enforcement
- Activity timeline and publish readiness state

### Exit criteria

- A non-engineer can review, edit, and approve a draft confidently
- Publish is blocked when review policy is not satisfied
- Draft history survives reload and is attributable to real users

## Epic 6: Approval, Publish, and GitHub Writeback

### Objective

Replace local git writeback with production-safe repo writeback via GitHub APIs.

### Why now

Git-backed output is one of Disco's core moats, and it must work in the hosted product.

### Scope

- Branch creation/update
- Artifact writeback
- Commit creation
- Optional PR mode
- Conflict and retry handling

### Artifacts to preserve

- `disco.entries.json`
- `disco.entries.yaml`
- public feed JSON
- project settings artifact

### Current repo anchors

- `src/core/cloud-publish.ts`
- `src/core/writeback.ts`
- `src/core/storage.ts`

### Deliverables

- GitHub API writeback implementation
- Direct-commit mode
- Optional PR-open mode
- Publish logs and conflict handling

### Exit criteria

- Approving a draft writes artifacts back to the customer repo through GitHub APIs
- The dashboard shows branch/commit/PR metadata
- Hosted publish remains consistent with the Git-backed source of truth

## Epic 7: Hosted Public Changelog, Feed, and Widget

### Objective

Ship a customer-facing output surface that is good enough to buy on its own.

### Why now

The hosted page and embed surfaces are the clearest paid-product value unlock.

### Scope

- Hosted changelog page
- Public feed endpoint
- Widget loader and snippet
- Theme/branding/custom domain path
- CDN and cache invalidation behavior

### Current repo anchors

- `src/components/cloud/HostedChangelogPage.tsx`
- `src/core/output.ts`
- `src/components/cloud/ProductSurfaces.tsx`

### Deliverables

- Public hosted changelog route
- Versioned JSON feed endpoint
- Widget snippet generator
- Brand/theme controls connected to durable state

### Exit criteria

- A customer can publish a branded changelog page
- A product team can embed Disco updates in their product or marketing site
- Public outputs are cacheable and safe to expose

## Epic 8: Channel Delivery and Audience System

### Objective

Make "review once, publish everywhere" real.

### Why now

This is the second major monetizable capability after hosted publishing.

### Scope

- Slack delivery
- Discord delivery
- Email digest generation
- Subscriber lifecycle
- Retry and delivery logs

### Current repo anchors

- `src/core/channel-publishers.ts`
- `src/core/cloud-store.ts`
- `src/components/cloud/HostedChangelogPage.tsx`

### Deliverables

- Real secret-backed Slack/Discord delivery
- Email digest preparation and subscriber targeting
- Unsubscribe flow and duplicate handling
- Delivery status UI

### Exit criteria

- Approved content can be delivered to configured channels
- Delivery failures are visible and retryable
- Subscriber state is durable and auditable

## Epic 9: Deploy Correlation and Backfills

### Objective

Make shipped-state accuracy a durable product advantage.

### Why now

Deploy-aware changelog generation is one of Disco's strongest differentiators.

### Scope

- Persist deploy events
- Compute shipped boundaries between deploy SHAs
- Support git-only fallback with explicit labeling
- Initial history backfills
- Dedupe repeated deploys and handle rollbacks

### Current repo anchors

- `src/core/providers.ts`
- `src/core/cloud-store.ts`
- `src/core/ingestion.ts`

### Deliverables

- Durable `DEPLOY_EVENTS` equivalent
- Boundary comparison logic
- Backfill jobs for first-run projects
- Accuracy labeling in UI and public surfaces

### Exit criteria

- Production deploys drive shipped bundles when available
- Duplicate deploys do not duplicate customer-facing entries
- Git-only fallback remains available and clearly labeled

## Epic 10: Analytics, Billing, and SaaS Operations

### Objective

Turn Disco from a strong product into a viable business.

### Why now

Once the product loop works, the next blockers are monetization, observability, and trust.

### Scope

- Product analytics
- Publish and delivery analytics
- Stripe billing
- Plan gating
- Monitoring
- Alerting
- Backups
- Security scanning

### Current repo anchors

- `src/core/cloud-store.ts`
- `businessplan.md`
- `build-and-ship-plan.md`

### Deliverables

- Usage and funnel metrics
- Stripe checkout and entitlement sync
- Operational dashboards and alerts
- Backup and restore procedures
- Security CI and runtime hardening

### Exit criteria

- Disco can charge for hosted value
- Core webhook, queue, and publish failures are observable
- The platform has a credible security and reliability baseline

## Recommended Sequence

1. Epic 0: Product boundaries and package freeze
2. Epic 1: Multi-tenant backend
3. Epic 2: GitHub identity and App onboarding
4. Epic 3: Webhook ingress and jobs
5. Epic 4: API-first ingestion and PR enrichment
6. Epic 5: Draft review workspace
7. Epic 6: Approval, publish, and GitHub writeback
8. Epic 7: Hosted page, feed, and widget
9. Epic 8: Channel delivery and audience system
10. Epic 9: Deploy correlation and backfills
11. Epic 10: Analytics, billing, and operations

## Incremental Shipping Plan

## Milestone A: Sellable Alpha

Ship enough for design partners to publish real changelogs:

- GitHub login
- GitHub App install
- Repo selection
- Draft generation
- Inline review/edit
- Approval
- GitHub writeback commit mode
- Hosted changelog page
- Public embed feed

## Milestone B: Self-Serve Beta

Make Disco viable without hand-holding:

- Webhook-driven automation
- Backfills
- Deploy-aware shipped-state
- Widget embed
- Slack/Discord delivery
- Subscriber capture and email digest preparation

## Milestone C: Monetized SaaS

Turn usage into revenue and trust:

- Billing
- Plan limits
- Custom domains
- Analytics dashboards
- Operational monitoring and alerting

## Immediate Next Tasks

These are the best near-term steps from the current repo state:

1. Normalize Convex-backed Cloud state around real project/workspace ids instead of the current singleton bridge.
2. Introduce GitHub-only auth and a GitHub App install flow.
3. Add webhook ingress with signature verification and idempotency.
4. Replace local-repo ingestion assumptions with GitHub API ingestion for hosted generation.
5. Design the GitHub writeback layer so approval can create commits and optional PRs without local git access.

## Definition of Success

Disco has reached production SaaS readiness when:

- a GitHub user can sign in, install the app, and select a repo without manual setup
- Disco can generate and persist drafts from shipped code automatically
- a reviewer can edit, approve, and publish from the dashboard
- approved content writes back to the customer repo and publishes to a hosted surface
- public outputs are stable, cached, and safe
- webhook, queue, publish, and delivery failures are observable and recoverable
- the product can charge for hosted value without weakening the OSS/core adoption wedge

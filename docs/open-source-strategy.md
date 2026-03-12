# Disco Open-Source Strategy

## Summary

Disco should ship as an **open-core product**.

The open-source surface should be large enough that a team can trust Disco,
adopt it locally, and get real value without buying the hosted product. The
closed-source surface should contain the multi-tenant hosted control plane,
managed integrations, secure credential handling, billing, and the operational
systems that make Disco a SaaS rather than just a CLI.

The recommended split is:

- **Open source**
  - deterministic changelog engine
  - config schema and feed schema
  - CLI and local preview flows
  - local Git and generic provider interfaces
  - widget/feed rendering contract
  - examples, docs, and migration guides
- **Closed source**
  - Disco Cloud dashboard
  - Bun API and worker runtime
  - Convex backend and multi-tenant data model
  - GitHub OAuth session layer
  - GitHub App installation lifecycle for hosted tenants
  - secure channel credential storage and fanout
  - billing, entitlements, and account management
  - hosted artifact delivery, custom-domain routing, and analytics

This keeps the trust anchor open while protecting the parts customers actually
pay for.

## Why This Fits Disco

Disco's moat is not "we can parse git." The moat is:

- shipped-state aware changelog automation
- review-before-publish workflows
- Git-backed writeback
- multi-surface delivery
- hosted control plane convenience
- trustworthy, deterministic output with optional AI polish

The first three are important adoption and trust levers. They should be open.
The last three are where SaaS value compounds. They should be closed.

If Disco keeps too much closed:

- adoption gets harder
- trust gets weaker
- "AI release notes" looks commodity
- migration risk feels high for buyers

If Disco opens too much:

- the best monetizable workflows become easy to clone
- support and ops burden rises
- Disco Cloud loses leverage as the obvious upgrade path

## Current Repo Mapping

### Strong candidates to open source

These paths contain the real trust and adoption wedge:

- `/Users/bikram/Developer/Disco/src/core/filtering.ts`
- `/Users/bikram/Developer/Disco/src/core/generation/`
- `/Users/bikram/Developer/Disco/src/core/pull-requests.ts`
- `/Users/bikram/Developer/Disco/src/core/enrichment.ts`
- `/Users/bikram/Developer/Disco/src/core/providers.ts`
- `/Users/bikram/Developer/Disco/src/core/types.ts`
- `/Users/bikram/Developer/Disco/src/lib/types.ts`
- `/Users/bikram/Developer/Disco/src/core/config.ts`
- `/Users/bikram/Developer/Disco/scripts/disco.ts`
- `/Users/bikram/Developer/Disco/scripts/generate-updates.ts`
- `/Users/bikram/Developer/Disco/disco.config.example.json`

These should become a public package set:

- `@disco/core`
- `disco` CLI
- optional `@disco/widget` or a small public widget renderer package

### Strong candidates to keep closed source

These paths are the hosted product:

- `/Users/bikram/Developer/Disco/apps/api/`
- `/Users/bikram/Developer/Disco/convex/`
- `/Users/bikram/Developer/Disco/src/server/`
- `/Users/bikram/Developer/Disco/src/hooks/useConvexCloudProject.ts`
- `/Users/bikram/Developer/Disco/src/hooks/useDiscoAuth.ts`
- `/Users/bikram/Developer/Disco/src/components/cloud/`
- `/Users/bikram/Developer/Disco/src/core/server-github-app-auth.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-repositories.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-writeback.ts`
- `/Users/bikram/Developer/Disco/src/core/server-github-writeback-pr.ts`
- `/Users/bikram/Developer/Disco/src/core/server-webhooks.ts`
- `/Users/bikram/Developer/Disco/src/core/channel-publishers.ts`
- `/Users/bikram/Developer/Disco/src/server/channel-credentials.ts`
- `/Users/bikram/Developer/Disco/src/server/public-artifacts.ts`
- `/Users/bikram/Developer/Disco/src/server/worker-jobs.ts`

### Gray-area modules

These should be split carefully instead of simply marked open or closed:

- `/Users/bikram/Developer/Disco/src/core/cloud-publish.ts`
  - open the artifact-generation logic
  - keep hosted publish orchestration closed
- `/Users/bikram/Developer/Disco/src/core/output.ts`
  - open feed and widget payload builders
  - keep hosted page/account-specific projection closed
- `/Users/bikram/Developer/Disco/src/core/server-github.ts`
  - open a generic GitHub ingestion library if it is useful without hosted auth
  - keep installation-token orchestration and hosted rate-limit policy closed

## Recommended Product Boundary

## Open Source Surface

### 1. `@disco/core`

This should be the fully open trust anchor.

Contents:

- commit filtering heuristics
- commit grouping and bundling
- deterministic narrative generation
- optional AI enrichment interface
- config loading and validation
- feed types
- approved-entry artifact types
- JSON/YAML artifact generation
- generic webhook formatting
- generic provider interfaces

Value to users:

- they can run Disco locally or in CI
- they can inspect how changelog output is generated
- they can contribute adapters and filtering rules
- they can self-host generation without buying Disco Cloud

### 2. `disco` CLI

This should stay open and polished.

Contents:

- `init`
- `generate`
- `preview`
- `validate-config`
- `backfill` for local/CI workflows
- local widget/feed preview if feasible

Value to users:

- easy adoption wedge
- Git-native workflow
- natural bridge from "try it locally" to "use Cloud for review/publish"

### 3. Public feed and widget contracts

The public output contracts should be open and versioned.

Contents:

- feed schema
- widget payload schema
- widget renderer or reference implementation
- embed examples

Value to users:

- makes integration feel safe
- improves ecosystem adoption
- helps hosted customers trust stability

### 4. Example projects and docs

Open docs should include:

- GitHub Actions examples
- Vercel/Render examples
- sample `disco.config.json`
- migration guide from handwritten changelogs
- "Disco local only" guide
- "Upgrade to Disco Cloud" guide

## Closed Source Surface

### 1. Disco Cloud dashboard

Keep the hosted review UI and account management private.

Why:

- it is directly monetizable
- it bundles multi-user workflow value
- it is hard to support as a forked ecosystem

### 2. Multi-tenant backend and worker runtime

Keep the Bun API, Convex schema/functions, and worker runtime private.

Why:

- these contain account semantics, billing, credentials, job execution, and
  hosted control-plane logic
- they are the operational heart of the SaaS
- copying them would create direct hosted competition more than ecosystem value

### 3. GitHub OAuth + GitHub App hosted lifecycle

Keep hosted onboarding private.

Why:

- this is core SaaS differentiation
- it depends on secure credential handling and multi-tenant workflow state
- it is where support burden concentrates

### 4. Billing, entitlements, analytics, and delivery logs

Keep all billing and account expansion systems private.

Why:

- these are classic monetization layers
- they are not needed for local adoption
- they create little community contribution upside compared with copy risk

### 5. Secure delivery infrastructure

Keep secure channel credentials, delivery fanout, retry orchestration, and
operator tooling private.

Why:

- these are high-risk security-sensitive systems
- open-sourcing them would not materially improve Disco adoption
- they are better treated as managed SaaS functionality

## Open Core vs Closed Core

## Option A: Open core

### Pros

- strongest trust story for changelog correctness
- easiest adoption path for devtools teams
- better SEO and community contribution potential
- easier migration from local/CI usage into hosted Disco Cloud
- protects the monetizable hosted layer while making the engine a standard

### Cons

- requires careful repo/package boundaries
- increases maintenance surface for public APIs
- some buyers will self-host forever and never convert
- competitors can reuse parts of the open engine

### Best fit for Disco

Very strong. Disco’s wedge starts with trust and developer adoption. Open core
aligns with that better than a fully closed model.

## Option B: Closed core

### Pros

- simpler code ownership and monetization boundary
- easier to move quickly without worrying about public API stability
- less risk of near-clone hosted competitors reusing the engine

### Cons

- weaker trust for generated customer-facing content
- much harder to differentiate from "AI release notes" tools
- worse developer-led adoption
- slower bottoms-up growth
- harder to justify Git-native claims when the core is hidden

### Best fit for Disco

Weak. Closed core would likely make Disco feel like a generic SaaS rather than
the trustworthy "Mintlify for changelogs" product we want.

## Option C: Source-available hosted runtime + open core

### Pros

- strongest transparency story
- can still protect commercial use with licensing terms
- helpful if Disco later targets larger technical buyers who care about deep
  inspection

### Cons

- more licensing complexity
- more operational confusion
- can create awkward expectations around self-hosting the SaaS
- often worse than either fully OSS or clearly closed hosted runtime

### Best fit for Disco

Possible later, but not the right first move.

## Recommendation

Ship Disco as **open core with a clearly closed hosted runtime**.

That means:

- open source the engine, CLI, schemas, local preview flow, and widget/feed
  contracts
- keep the hosted control plane, Bun API, worker, Convex backend, billing,
  OAuth/GitHub App lifecycle, analytics, and delivery systems private

## Similar Products and What They Suggest

The current market supports this positioning.

### Similar changelog/release-note products

- [LaunchNotes](https://www.launchnotes.com/pricing)
  - premium product communication platform with embedded widget and roadmap
  - paid hosted SaaS model
- [AnnounceKit](https://announcekit.app/pricing)
  - changelog + widgets + email + roadmap with project-based pricing
  - strong example of monetizing distribution and branding
- [Beamer](https://www.getbeamer.com/pricing)
  - in-app and standalone changelog with analytics and announcements
  - strong example of monetizing engagement surfaces
- [Headway](https://headwayapp.co/)
  - simpler changelog/widget product with a low-cost pro tier
  - shows that lightweight changelog tooling can still support paid hosting
- [Frill](https://frill.co/pricing)
  - changelog + roadmap + feedback
  - leans toward "customer communication suite" rather than pure changelog
- [Canny changelog](https://canny.io/features/changelog)
  - changelog tied to feedback/roadmap loop
  - reinforces that changelog is often monetized as part of a broader workflow

### Product-platform analogs

- [Mintlify](https://mintlify.com/pricing)
  - not open core in the classic sense, but a strong example of monetizing the
    hosted control plane around a version-controlled source of truth
- [GitLab](https://about.gitlab.com/pricing)
  - classic open-core company; useful model for buyer trust plus paid SaaS
- [PostHog](https://posthog.com/)
  - strong developer-product example where open source drives trust and
    adoption, while hosted convenience and scale monetize

## What These Comparables Mean for Disco

1. The market already pays for hosted changelog/distribution tooling.
2. The winning paid layer is not raw content generation; it is:
   - workflow
   - hosting
   - embeds
   - delivery
   - analytics
   - permissions
3. Developer trust still matters enough that Disco benefits from exposing the
   engine.
4. Disco should be more Git-native and more review-centric than these tools.
   That is the differentiator.

## Recommended Packaging Plan

## Phase 1: Clarify boundaries inside this repo

- move open modules into a clean public package surface
- isolate hosted-only code under `apps/api`, `convex`, and `src/server`
- stop importing hosted runtime code from engine-facing packages

Exit criteria:

- a contributor can identify the public engine without understanding hosted
  internals

## Phase 2: Publish the open core

- publish `@disco/core`
- publish `disco` CLI
- add public examples and docs
- add a public license and contribution guide

Exit criteria:

- a team can install Disco, generate a feed, and preview output without any
  hosted account

## Phase 3: Reposition Disco Cloud

- explicitly market Cloud as the managed review/publish/distribution layer
- gate hosted value behind:
  - team workflows
  - GitHub App onboarding
  - hosted pages
  - widget management
  - billing and entitlements
  - analytics

Exit criteria:

- the upgrade path from OSS to Cloud is obvious and non-coercive

## Phase 4: Expand the paid moat

- custom domains
- advanced segmentation and notifications
- richer analytics
- enterprise workflows
- audit and approvals

Exit criteria:

- hosted value keeps growing even if the open engine gets better

## Licensing Recommendation

### Open-source packages

Use a permissive license such as MIT or Apache-2.0 for:

- `@disco/core`
- `disco` CLI
- feed/widget schemas and examples

Why:

- fastest adoption
- lowest friction for startups and devtools teams
- strongest ecosystem upside

### Closed hosted runtime

Keep the hosted runtime private and not published under an OSS license.

If Disco later wants more transparency without full openness, revisit a
source-available license for selected server components. Do not start there.

## Risks

### Risk: self-hosters never convert

Mitigation:

- make the open core genuinely useful
- make Cloud clearly better at review, distribution, onboarding, and ops

### Risk: competitors clone the engine

Mitigation:

- keep the managed workflow, hosting, delivery, analytics, and GitHub App
  lifecycle as the product moat

### Risk: package split creates churn

Mitigation:

- do boundary cleanup before publishing
- keep public APIs small and explicit

## Final Recommendation

Disco should be:

- **open** where trust and developer adoption matter
- **closed** where multi-tenant hosted workflow and monetization matter

In practice:

- **Open:** engine, CLI, schemas, local preview, widget/feed contracts
- **Closed:** Disco Cloud dashboard, Bun API, worker, Convex backend, GitHub
  OAuth/App hosted orchestration, billing, analytics, secure delivery, and
  custom-domain hosting workflow

That is the cleanest way to become the "Mintlify for changelogs" without
giving away the SaaS itself.

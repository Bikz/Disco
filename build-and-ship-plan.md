# Disco Build And Ship Plan

## Objective

Build Disco from a strong local changelog engine into a sellable product:

- open-source core and CLI for adoption
- hosted control plane for monetization
- public changelog and distribution surfaces for end-user value

This plan assumes Disco is initially targeting B2B SaaS teams using GitHub plus Vercel or Render.

## Product Definition

### What we are shipping

Disco as three layers:

- `@disco/core`
- `disco` CLI
- Disco Cloud

### What “v1 ready to sell” means

A team can:

1. connect a repo
2. connect deploy signals or run in git-only fallback
3. generate draft changelogs from shipped code
4. review and edit drafts
5. approve and write approved artifacts back to Git
6. publish to a hosted page
7. fan out to Slack/Discord
8. see basic analytics and publish history

## Workstreams

## 1. Open-Source Core

### Goal

Make the local/core experience independently valuable and trustworthy.

### Scope

- git commit ingestion
- filtering heuristics
- deploy normalization
- generation engine
- webhook formatting
- approved-entry writeback
- stable feed schema

### Must-have deliverables

- stable `@disco/core` modules
- stable `disco` CLI commands
- repo config validation
- deterministic fallback when AI is unavailable
- fixture-backed generation stability
- writeback tests and API transport tests

### Current status

Partially complete:

- core contracts exist
- generation subsystem is modularized
- local review/writeback works
- API transport smoke coverage exists
- provider normalization exists
- PR enrichment exists

### Remaining work

- formalize exported package boundaries for `@disco/core`
- trim shared vs server-only boundaries further where needed
- add release tagging/versioning discipline for the CLI/core
- publish a clean install path for downstream repos

### Acceptance criteria

- a new repo can install and run Disco without editing engine code
- local generation and publish are reproducible
- output stays stable across refactors

## 2. GitHub and GitLab Integrations

### Goal

Make repo onboarding and PR enrichment real for hosted users.

### Scope

- GitHub App onboarding
- GitLab integration equivalent
- repo metadata sync
- PR metadata enrichment
- writeback branch/PR support

### Must-have deliverables

- provider auth flows
- project setup UX
- repo connection persistence
- PR metadata fetching by commit hashes
- repo writeback with direct commit or PR strategy

### Recommended order

1. GitHub first
2. GitLab second once the interfaces are proven

### Acceptance criteria

- a user can connect GitHub without manual config
- Disco can retrieve PR links for relevant commits
- approved publish can commit to a branch or open a PR

## 3. Deploy Correlation

### Goal

Know what actually shipped.

### Scope

- Vercel deploy normalization
- Render deploy normalization
- generic webhook fallback
- git-only fallback labeling

### Must-have deliverables

- webhook endpoint handling
- persisted deploy events
- correlation of deploy events to entries by commit SHA
- production-environment filtering

### Next improvements

- deploy history persistence in the cloud model
- dedupe repeated deploys of the same SHA
- more precise shipped bundles based on production deploy boundaries

### Acceptance criteria

- a production deploy webhook updates shipped accuracy from `git-inferred` to `deploy-correlated`
- duplicate deploys do not create duplicate published entries by default

## 4. Review Workflow

### Goal

Make Disco Cloud the easiest place to review and approve changelogs.

### Scope

- draft generation
- edit title and summary
- reviewer assignment
- approval states
- publish history

### Must-have deliverables

- draft queue UI
- draft detail view
- inline editing
- reviewer state and timestamps
- publish confirmation and error state

### Acceptance criteria

- non-engineering users can review and publish without touching the repo directly
- edits persist and are reflected in writeback artifacts

## 5. Writeback and Publish

### Goal

Keep Git as the durable approved output layer.

### Scope

- canonical `disco.entries.json`
- derived `disco.entries.yaml`
- public feed output
- writeback branch handling
- commit metadata
- later: PR creation

### Must-have deliverables

- deterministic artifact generation from approved entries
- tracked writeback result in the cloud API
- branch and commit metadata surfaced in the UI

### Next improvements

- add PR creation mode for GitHub and GitLab
- expose writeback URLs in the UI

### Acceptance criteria

- approval updates canonical artifacts and writeback metadata every time
- the UI shows what branch/commit/PR holds the published changelog

## 6. Hosted Public Changelog

### Goal

Make hosted publishing a paid, obvious value unlock.

### Scope

- Disco-hosted changelog page
- optional custom domain
- project branding
- feed-backed rendering

### Must-have deliverables

- public hosted route per project
- clean default theme
- changelog entry page structure
- subscribe/share affordances later if useful

### Acceptance criteria

- a paying customer can publish a branded changelog page without building their own frontend

## 7. Notification Channels

### Goal

Make “review once, publish everywhere” real.

### Scope

- Slack webhook publishing
- Discord webhook publishing
- email digest later in v1.5

### Must-have deliverables

- channel config in app
- channel health status
- publish from approved content only

### Acceptance criteria

- approved publish sends matching content to connected channels
- failures are visible and non-destructive

## 8. Analytics

### Goal

Give customers a reason to stay on the hosted product.

### Scope

- page views
- entry views
- publish cadence
- channel usage

### Must-have deliverables

- project analytics overview
- basic hosted page usage metrics

### Later

- per-entry engagement
- comparative trend reporting

## 9. Billing and Packaging

### Goal

Enable paid conversion without slowing core product delivery too early.

### Scope

- workspace tier flags
- feature gating
- billing provider integration

### Sequence

1. hard-code early design-partner access
2. add tier gating internally
3. add billing once hosted value is clearly differentiated

### Acceptance criteria

- hosted-only features can be turned on and off per workspace

## 10. Documentation and Launch Assets

### Goal

Make Disco understandable and adoptable.

### Must-have deliverables

- polished README
- install guide
- local quickstart
- hosted quickstart
- “why Disco” landing page copy
- comparison page vs manual changelogs and generic release-note tools

## Release Plan

## Phase 1: OSS Foundation

### Goal

Make local Disco obviously useful and trustworthy.

### Ship checklist

- stable CLI
- configurable filters
- webhook formatting
- local writeback
- generation golden fixtures
- cloud publish smoke tests
- API transport smoke tests

### Exit criteria

- downstream repos can adopt Disco locally with minimal friction

## Phase 2: Design Partner Cloud Alpha

### Goal

Support a handful of real teams manually.

### Ship checklist

- repo connection persistence
- draft review UI
- hosted changelog page
- Slack/Discord publishing
- branch writeback metadata in UI
- basic deploy correlation for Vercel and Render

### Exit criteria

- 3 to 5 teams publishing real changelogs through Disco Cloud

## Phase 3: Hosted Beta

### Goal

Open the product to self-serve early adopters.

### Ship checklist

- GitHub onboarding
- stable hosted project setup
- custom domain support
- workspace/project settings
- analytics overview
- tier gating

### Exit criteria

- self-serve setup to first publish is fast and repeatable

## Phase 4: Paid Launch

### Goal

Start charging for Disco Cloud.

### Ship checklist

- pricing page
- billing
- upgrade flows
- support docs
- case studies or customer proof

### Exit criteria

- at least several retained paying workspaces

## Engineering Priorities By Order

### Now

1. GitHub PR and writeback URL metadata in the cloud model
2. provider-backed PR enrichment for real provider integrations
3. deploy-event persistence and dedupe
4. hosted changelog rendering from approved feed artifacts
5. cloud review editing UI improvements

### Next

1. GitHub app onboarding
2. branch/PR writeback mode
3. project settings and workspace persistence
4. channel management UI
5. analytics foundation

### Later

1. GitLab onboarding
2. email digests
3. custom domains
4. reviewer assignment and roles
5. billing

## Non-Goals For Initial Product

- support inbox summarization
- roadmap planning
- customer feedback intelligence
- broad enterprise workflow automation
- markdown CMS authoring

Those are possible future expansions, but they should not distract from winning the changelog wedge.

## Team and Execution Model

### Product discipline

Every new feature should answer:

- does this improve trust?
- does this reduce review friction?
- does this increase publish reach?
- does this create clearer paid value?

If not, it is probably not a v1 priority.

### Engineering discipline

Every major slice should include:

- local automated tests
- fixture or smoke coverage where appropriate
- config validation if the surface grows
- writeback-safe behavior

### Customer feedback loop

For each design partner:

- record setup time
- record first publish time
- record edits needed before approval
- record what outputs they actually used

That data should directly shape the roadmap.

## Success Milestones

### Milestone 1

Disco is a strong OSS tool teams can adopt locally.

### Milestone 2

Disco Cloud supports real reviewed publishes for design partners.

### Milestone 3

Hosted pages and channel publishing create obvious paid value.

### Milestone 4

Self-serve onboarding converts free users into paying teams.

## Definition Of “Ready To Sell”

Disco is ready for meaningful GTM when:

- setup is clear
- generation quality is stable
- hosted review works reliably
- writeback is trustworthy
- hosted publishing feels polished
- Slack/Discord delivery works
- at least a few real teams are publishing through it regularly

At that point Disco stops being “a promising changelog engine” and becomes a real product.

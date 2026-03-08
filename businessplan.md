# Disco Business Plan

## Vision

Disco becomes the Git-native system of record for customer-facing product updates.

Mintlify made it dramatically easier for software teams to publish docs from the repo they already use. Disco should do the same for changelogs and release communication:

- turn shipped code into clear customer-facing updates
- let teams review and edit drafts before publish
- write approved output back to Git-backed artifacts
- publish everywhere customers and internal teams actually consume updates

The product is not a generic CMS and not just an AI copywriter. It is release communication infrastructure for fast-moving SaaS teams.

## Problem

Teams ship constantly, but changelogs are usually:

- stale
- manually maintained
- incomplete
- disconnected from what actually shipped
- fragmented across a public page, Slack posts, internal notes, and ad hoc PM summaries

That creates three painful outcomes:

- customers do not understand product momentum
- internal teams do not have a trusted shipped-history layer
- product and engineering leaders either spend time writing release notes or stop publishing them altogether

## Product Thesis

The winning wedge is not “AI-generated release notes.”

The winning wedge is:

**Disco turns shipped code into reviewed, customer-facing changelogs without adding release-management overhead.**

The strongest product attributes are:

- Git-native source of truth
- deploy-aware shipped-state
- optional AI polish on top of deterministic rule-based generation
- review-before-publish workflow
- multi-channel output
- writeback into repo-backed artifacts

## Product Shape

Disco should exist as three connected products:

### 1. Open-source core

`@disco/core` and the `disco` CLI should stay open and useful on their own.

Open-source Disco should support:

- git ingestion
- filtering heuristics with config overrides
- deploy/webhook normalization
- changelog generation
- webhook formatting
- local review/writeback workflows

This is the adoption wedge and trust layer.

### 2. Disco Cloud

The paid product is the hosted control plane.

Disco Cloud should provide:

- hosted review workflow
- GitHub/GitLab app onboarding
- deploy correlation setup
- hosted changelog pages
- Slack/Discord/email delivery
- team approvals
- analytics
- workspace/project management
- managed writeback

### 3. Public output surfaces

Disco should power:

- hosted public changelog pages
- embeddable JSON feeds and widgets
- internal release digests
- in-app “what’s new” surfaces over time

## Ideal Customer Profile

The first ICP should be narrow and practical:

- B2B SaaS companies
- 5 to 50 engineers
- shipping weekly or daily
- web-first product teams
- already using GitHub plus Vercel or Render
- product-led founders, PMs, and engineering leads who care about external communication but do not want heavyweight release tooling

These teams feel changelog pain sharply enough to buy, but do not want enterprise release-management software.

## Buyer and User

### Economic buyer

- founder
- Head of Product
- VP Product
- engineering leader at a startup or small growth company

### Daily user

- PM
- product marketer
- engineering lead
- founder

### Secondary internal stakeholders

- customer success
- support
- sales

These teams benefit from a trustworthy shipped-update feed even if they do not own the tool.

## Positioning

### Category

Git-native changelog automation and release communication.

### Positioning statement

Disco helps SaaS teams turn shipped code into reviewed, customer-facing changelogs and release updates, with Git as the source of truth and deploy signals determining what actually shipped.

### Messaging principles

Lead with:

- “Turn shipped code into customer-facing changelogs”
- “Know what actually shipped, not just what merged”
- “Review once, publish everywhere”

Avoid leading with:

- “AI-generated changelogs”
- “release notes with AI”
- “automated marketing copy”

The AI helps, but it is not the trust anchor.

## Differentiation

Disco should win on:

### 1. Git-native trust

Output ties directly to commits, deploy events, and repo-backed artifacts.

### 2. Shipped-state accuracy

Disco cares about what shipped to production, not just what merged to main.

### 3. Review workflow

Teams can approve, edit, and publish without abandoning Git-backed truth.

### 4. Multi-channel publishing

One reviewed source can power:

- public changelog
- embedded feed
- widget
- Slack/Discord/email digests

### 5. Open-source adoption

Teams can start with the CLI locally and grow into the hosted control plane.

## Revenue Model

### Core principle

Open-source core for adoption. Monetize the hosted control plane and managed team workflows.

### Pricing model

Charge by workspace/team value, not token usage.

Suggested packaging:

#### Open Source

- free
- self-hosted/local generation
- config-driven filtering
- local writeback
- manual webhook delivery

#### Starter

- 1 project
- hosted changelog page
- Disco branding
- limited history
- basic review flow
- 1 delivery channel

#### Team

- multiple projects
- Slack/Discord delivery
- custom domain
- team approvals
- analytics
- GitHub/GitLab app onboarding

#### Growth

- multiple workspaces or larger workspace limits
- reviewer assignment
- audit history
- advanced analytics
- email digests
- richer role controls

#### Enterprise

- SSO
- audit trail
- security review support
- retention controls
- private networking or dedicated hosting if needed
- custom integrations

### Early pricing guidance

Start with something simple and learn:

- free OSS
- low-friction hosted entry tier
- meaningful paid tier in the $49 to $199 per month range for early teams
- custom pricing for enterprise only after the core workflow is proven

## Go-to-Market Strategy

### Phase 1: Design-partner GTM

Goal:

- prove that teams will trust Disco to review and publish real changelogs

Approach:

- onboard 5 to 10 design partners manually
- prioritize teams already publishing weak or inconsistent changelogs
- offer setup help and tight feedback loops
- use their repos and changelog flows to sharpen the product

Success metrics:

- weekly active review usage
- real publishes from Disco
- retention after initial setup
- at least 3 teams willing to act as references

### Phase 2: OSS-led acquisition

Goal:

- build a pipeline of self-serve technical adopters

Approach:

- publish polished GitHub repo and docs
- include quickstart and real examples
- make local setup feel delightful
- post technical writeups and demos showing before/after changelogs
- show exact outputs from real repos

Channels:

- GitHub
- X / LinkedIn
- engineering/product communities
- Vercel and Render ecosystem content
- launch directories where developer tools perform well

### Phase 3: Product-led conversion

Goal:

- convert OSS and self-serve users into hosted control-plane customers

Approach:

- let teams start free with local generation
- make hosted review, hosted pages, analytics, and multi-channel publish the obvious upgrade
- show clear value in time saved and consistency gained

## Distribution Channels

### 1. Open-source repo

This is the top acquisition channel early.

Needs:

- strong README
- examples
- screenshots
- comparison to manual changelog workflows
- setup guides for GitHub/Vercel/Render

### 2. Content

Best content themes:

- how to generate changelogs from git and deploys
- how to know what actually shipped
- how to publish better SaaS changelogs
- how product, support, and customer success can share one release narrative

### 3. Direct outbound

Target companies that:

- have public changelog pages that are stale or weak
- announce updates inconsistently
- ship fast and visibly

Outbound should offer:

- a working sample changelog generated from their public repo or observable shipping behavior
- a short teardown of how Disco would improve their workflow

### 4. Ecosystem partnerships

Longer-term leverage:

- GitHub Marketplace
- Vercel ecosystem
- Render ecosystem
- product ops and PLG communities

## Why Customers Buy

Disco should solve one high-value job:

**“Help us communicate shipped product progress reliably without adding manual process.”**

This delivers value across:

- product marketing
- PM
- eng leadership
- support and success
- external customer trust

## Expansion Path

Once Disco wins the changelog wedge, expansion can move into:

- release digests for internal teams
- in-app “what’s new”
- segmented updates by customer type or product area
- roadmap-to-release intelligence
- support-facing release context

But Disco should not start there. The product must first be the best reviewed changelog workflow for SaaS teams.

## Risks

### 1. “AI release notes” commoditization

Mitigation:

- anchor on Git + deploy accuracy + review + writeback, not just generated text

### 2. Bad output trust

Mitigation:

- review workflow by default
- deterministic fallback
- source links and deploy metadata
- stable fixtures and correctness tests

### 3. Too-broad ICP

Mitigation:

- start with B2B SaaS web teams only

### 4. Weak differentiation from generic changelog tools

Mitigation:

- lean hard into Git-native, deploy-aware, review-first positioning

## Near-Term Success Metrics

The first metrics that matter:

- number of repos generating changelogs weekly
- number of approved publishes per active workspace
- time from setup to first publish
- percent of generated drafts approved with light edits
- number of delivery channels enabled per workspace
- retention after 30 and 90 days

## Conclusion

Disco has a credible path to becoming “Mintlify for changelogs” if it stays disciplined about the wedge.

The business works if:

- open source drives trust and adoption
- Disco Cloud becomes the easiest review-and-publish layer
- the product remains Git-native and deploy-aware
- pricing tracks team workflow value, not AI usage

The goal is not to sell changelog copy.

The goal is to own the system that turns shipped product work into trusted, publishable release communication.

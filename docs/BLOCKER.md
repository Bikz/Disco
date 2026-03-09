# Blocker: Live Hosted Environment Validation Requires External Credentials and Cloud Access

## What happened

Disco is now locally production-shaped:

- GitHub-only human login is wired through the Bun API
- GitHub App install, webhook, repo discovery, compare-range sync, backfill, and writeback flows are implemented
- Convex is the durable hosted state path
- Bun API and worker are the production runtime boundary
- Stripe checkout, portal, and webhook reconciliation are implemented
- public hosted page, feed JSON, widget JSON, and widget loader are live in the Bun API
- the Bun API now serves the built dashboard bundle
- CI, deploy workflows, smoke checks, Sentry/OTEL hooks, alert sync, and runbooks are in the repo
- production now fails closed instead of silently booting the demo runtime

The remaining gap is no longer inside the repository: the full SaaS needs a
real hosted environment with valid credentials and provider configuration to be
exercised end to end.

## Why this blocks progress

The remaining acceptance criteria depend on systems that do not exist in this
workspace alone:

- GitHub OAuth client and callback configured against a live deployed URL
- GitHub App credentials plus a real installation against a live org/repo
- Convex hosted deployment and deploy key
- Stripe live or test workspace with real webhook delivery
- Google Cloud / Cloud Run staging or production services
- GitHub Environment secrets and variables for the deploy workflow
- optional Sentry / OTEL endpoints for real signal validation

Without those external resources, I can keep changing code locally, but I
cannot truthfully prove:

- real GitHub sign-in and session persistence in hosted mode
- real GitHub App installation callbacks and webhook signature validation
- real repository reads and writeback against GitHub APIs from the deployed app
- real Stripe checkout, portal, and webhook entitlements
- real staging deployment and post-deploy smoke success

At this point, continuing to code around those unknowns would be speculative and
lower-value than documenting the exact external path needed to finish.

## What was tried

- completed the Bun API and worker runtime
- moved durable runtime behavior to Convex
- added production-safe auth and session handling
- implemented GitHub App token caching, repo discovery, webhook ingestion, and
  compare-range sync
- implemented safe GitHub commit and PR writeback
- added secure channel credential storage and worker-backed delivery
- added public hosted/feed/widget routes and dashboard bundle serving
- added Stripe billing endpoints and webhook handling
- added CI, Cloud Run deploy workflows, smoke checks, observability hooks, and
  alert policy sync
- tightened production runtime guards so misconfigured deploys fail closed

These changes leave the codebase ready for real hosted validation, but they do
not provide the external accounts, secrets, and infrastructure needed to finish
the last mile.

## Possible paths forward

1. **Provision a staging environment**
   - create or confirm a Convex deployment
   - create or confirm a GCP project / Cloud Run target
   - configure GitHub Environment secrets and variables used by
     `.github/workflows/deploy.yml`

2. **Configure GitHub production integrations**
   - create or reuse a GitHub OAuth app for human sign-in
   - create or reuse a GitHub App for repo access and webhook delivery
   - install the app on at least one real test repository

3. **Configure billing**
   - create Stripe test products/prices
   - register the webhook endpoint against the deployed API
   - provide the Stripe secrets and price IDs

4. **Run the hosted deploy and smoke loop**
   - run the staging deploy workflow
   - verify `/api/health`, GitHub OAuth redirect, widget loader, hosted page,
     and public feed
   - complete a real sign-in, install, sync, draft, publish, and billing cycle

## Immediate next step once unblocked

Once those credentials and environments exist, the next execution pass should:

1. deploy staging through the GitHub workflow
2. run the hosted smoke suite against the live URL
3. validate the full GitHub sign-in -> install -> sync -> draft -> publish loop
4. validate Stripe checkout and portal flows
5. record any live-environment bugs as the final production hardening pass

# Post Plan Review

## Complete

- Core changelog engine is strong and well-tested.
- Local review, approval, and writeback flows exist.
- Hosted changelog page and dashboard foundation exist.
- Convex is now a real hosted state path instead of only scaffolding.
- Hosted Cloud state now carries workspace, project, and viewer context instead of assuming a singleton product shell.
- Repository and deploy setup are now editable onboarding surfaces instead of status-only placeholders.
- Channel destinations are now editable onboarding surfaces instead of milestone-only confirmation.
- GitHub App onboarding now exists as a durable project-scoped setup surface.
- Webhook deliveries and queued jobs are now durable, visible parts of the Cloud model.
- Hosted automation can now refresh from GitHub REST data when a GitHub token is configured.
- Hosted publish can now write approved changelog artifacts back to GitHub through the Git Data API without relying on local git access.
- Disco Cloud now has an explicit signed-in and signed-out session shell, and review/publish history can be attributed to the active operator instead of the seeded placeholder user.
- GitHub App onboarding now has a real install-session lifecycle with callback state, install completion, and install error tracking.
- GitHub App onboarding can now discover installed repositories from GitHub and sync the connected project's default branch after install.
- Disco now prefers short-lived GitHub installation access tokens over the static fallback token when app server credentials and an installation id are available.
- GitHub installation webhooks now update onboarding state directly, and unrelated push webhooks are recorded without triggering noisy sync jobs.
- Push-triggered hosted sync now prefers exact GitHub compare ranges from webhook `before`/`after` SHAs instead of always rebuilding from a recent commit window.

## Partial

- User identity now has a real session shell and backend viewer sync, but it is still demo-session auth rather than a server-verified hosted provider.
- Hosted project selection is now first-class, and role-aware authorization is in place, but identity is still seeded rather than authenticated.
- Channel setup can now capture destinations, but secret-backed delivery credentials and auth-bound ownership are still missing.
- GitHub onboarding is now durable through callback, repository discovery, installation-token-backed server auth, and webhook state hydration, but missed-event recovery is still missing.
- GitHub webhook ingress is now product-aware, but compare-range sync depth and broader missed-event recovery are still incomplete.
- Hosted sync is now compare-range aware for queued push deliveries, but missed-event recovery and deeper history backfills are still incomplete.
- GitHub ingestion exists for recent commits, but shipped-boundary compare ranges and historical backfills are still missing.
- Hosted authorization is role-aware, but review and publish events are still not bound to an authenticated user session.

## Missing

- GitHub sign-in and missed-event-resilient GitHub App sync
- historical backfill ingestion and replay
- billing, entitlement gating, and ops hardening

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Demo-session auth improves attribution now, but still needs to be replaced with a real hosted auth provider.
- GitHub commit-mode writeback is now hosted-safe, but PR-mode and conflict-aware review flows are still missing.
- GitHub ingestion still needs missed-event recovery and backfill depth before Disco can claim full shipped-state confidence in hosted mode.
- Self-serve onboarding is much closer, but hosted automation still needs resilient recovery when webhooks are delayed or missed before it can be considered production-safe.
- Repo connection after install is now largely automatic for discovered repos, installation-scoped auth is in place, webhook state hydration works, and compare-range sync is live, but deeper history coverage still limits reliability.

## Current Recommendation

Move into missed-event recovery and historical backfill next. Disco now has a session shell, attributable review and publish actions, onboarding, automation, ingestion, hosted-safe commit-mode writeback, callback-safe install state, post-install repository discovery, installation-scoped server auth, webhook-aware onboarding, and compare-range sync; the biggest remaining ship blocker is resilient recovery when events are delayed or missed plus deeper shipped-boundary history.

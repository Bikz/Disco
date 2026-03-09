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

## Partial

- User identity now has a real session shell and backend viewer sync, but it is still demo-session auth rather than a server-verified hosted provider.
- Hosted project selection is now first-class, and role-aware authorization is in place, but identity is still seeded rather than authenticated.
- Channel setup can now capture destinations, but secret-backed delivery credentials and auth-bound ownership are still missing.
- GitHub onboarding is now durable through callback and repository discovery, but it still relies on a server token instead of real installation token exchange.
- GitHub ingestion exists for recent commits, but shipped-boundary compare ranges and historical backfills are still missing.
- Hosted authorization is role-aware, but review and publish events are still not bound to an authenticated user session.

## Missing

- GitHub sign-in and installation-token-backed GitHub App sync
- webhook ingress, signature verification, and jobs
- compare-range and historical backfill ingestion
- billing, entitlement gating, and ops hardening

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Demo-session auth improves attribution now, but still needs to be replaced with a real hosted auth provider.
- GitHub commit-mode writeback is now hosted-safe, but PR-mode and conflict-aware review flows are still missing.
- GitHub ingestion still needs compare-range and backfill depth before Disco can claim full shipped-state confidence in hosted mode.
- Self-serve onboarding is much closer, but hosted GitHub sync still depends on a server token instead of installation-scoped credentials.
- Repo connection after install is now largely automatic for discovered repos, but webhook delivery and installation token exchange are still missing before this can be production-safe.

## Current Recommendation

Move into GitHub installation token exchange and webhook-backed sync next. Disco now has a session shell, attributable review and publish actions, onboarding, automation, ingestion, hosted-safe commit-mode writeback, callback-safe install state, and post-install repository discovery; the biggest remaining ship blocker is replacing the static GitHub token path with installation-scoped server auth and durable webhook automation.

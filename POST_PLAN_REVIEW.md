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

## Partial

- User identity now has a real session shell and backend viewer sync, but it is still demo-session auth rather than a server-verified hosted provider.
- Hosted project selection is now first-class, and role-aware authorization is in place, but identity is still seeded rather than authenticated.
- Channel setup can now capture destinations, but secret-backed delivery credentials and auth-bound ownership are still missing.
- GitHub onboarding is modeled and editable, but real install callbacks, repo discovery, and webhook lifecycle are still missing.
- GitHub install callbacks are now modeled and persisted, but repository discovery and full backend App integration are still missing.
- GitHub ingestion exists for recent commits, but shipped-boundary compare ranges and historical backfills are still missing.
- Hosted authorization is role-aware, but review and publish events are still not bound to an authenticated user session.

## Missing

- GitHub sign-in and GitHub App install flow
- webhook ingress, signature verification, and jobs
- compare-range and historical backfill ingestion
- billing, entitlement gating, and ops hardening

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Demo-session auth improves attribution now, but still needs to be replaced with a real hosted auth provider.
- GitHub commit-mode writeback is now hosted-safe, but PR-mode and conflict-aware review flows are still missing.
- GitHub ingestion still needs compare-range and backfill depth before Disco can claim full shipped-state confidence in hosted mode.
- Self-serve onboarding still stalls before value because users cannot yet authenticate or complete a real GitHub App install lifecycle.
- Repo connection after install is still partially manual because callback completion does not yet hydrate repository discovery from GitHub.

## Current Recommendation

Move into GitHub repository discovery and post-install sync next. Disco now has a session shell, attributable review and publish actions, onboarding, automation, ingestion, hosted-safe commit-mode writeback, and callback-safe install state; the biggest remaining ship blocker is that repo connection after install is still too manual to feel like a true GitHub-first onboarding loop.

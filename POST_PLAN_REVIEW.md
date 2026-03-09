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
- Disco now persists the last successful GitHub sync head and uses it to recover manual or delayed syncs when no fresh webhook compare range is available.
- Disco can now run an explicit deeper GitHub history backfill from the control plane, using paginated commit ingestion to recover older changelog coverage after install.
- Disco now supports GitHub PR-mode writeback, and hosted branch updates fail safely instead of force-updating a remote ref when the managed branch changes.
- Convex snapshots now carry auth metadata, and hosted authenticated users can hydrate and claim demo-owned workspace membership.
- Convex-backed deployments can now explicitly require hosted sign-in instead of silently falling back to demo access.
- The auth UX now separates the full-page access gate from the inline signed-in session card, which makes hosted and demo states clearer.
- Workspace access is now visible and editable through a shared roster with invited and active teammates.
- Hosted sessions can now expose provider-managed sign-out URLs instead of leaving logout as a dead end.

## Partial

- User identity now has a real session shell, backend viewer sync, Convex auth metadata, and hosted workspace hydration, but it is still missing a true provider-backed sign-in UX.
- Hosted runtime gating is now explicit, but the real provider sign-in and sign-out flow still needs to be wired to production credentials.
- Hosted project selection is now first-class, role-aware authorization is in place, and workspace hydration can now bind hosted identities, but unauthenticated hosted access still falls back to demo mode.
- Channel setup can now capture destinations, but secret-backed delivery credentials and auth-bound ownership are still missing.
- GitHub onboarding is now durable through callback, repository discovery, installation-token-backed server auth, webhook state hydration, missed-event recovery, explicit deeper history backfill, and PR-mode writeback, but hosted multi-user auth is still missing.
- GitHub webhook ingress is now product-aware and compare-range aware, but durable hosted auth and workspace membership are still incomplete.
- GitHub ingestion exists for recent commits and can now backfill deeper history, and hosted publish supports commit or PR mode, but authenticated multi-user Cloud still needs work.
- Hosted authorization is role-aware, but review and publish events are still not bound to an authenticated user session.

## Missing

- GitHub sign-in
- provider-backed hosted sign-in and sign-out UX
- billing, entitlement gating, and ops hardening

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Demo-session auth is now clearly separated from hosted auth hydration, but Disco still needs a real provider-backed sign-in path before hosted access is fully trustworthy.
- Hosted auth can now be required at runtime, but without the final provider flow Disco still depends on environment correctness instead of a fully exercised sign-in path.
- GitHub publish is now substantially safer, and durable hosted workspace hydration exists, but Disco Cloud still needs provider-backed sign-in and stricter hosted gating before teams can trust multi-user access.
- Self-serve onboarding is much closer, and hosted automation can now recover from missed events and older history gaps, but authenticated team operation still limits reliability.
- Repo connection after install is now largely automatic for discovered repos, installation-scoped auth is in place, webhook state hydration works, compare-range sync is live, missed-event recovery exists, explicit backfill is available, and PR-mode writeback works, but authenticated Cloud access is still missing.

## Current Recommendation

Continue the hosted auth epic with provider-backed sign-in and stricter hosted access gating next. Disco now has a session shell, attributable review and publish actions, onboarding, automation, ingestion, hosted-safe commit-mode writeback, callback-safe install state, post-install repository discovery, installation-scoped server auth, webhook-aware onboarding, compare-range sync, missed-event recovery, explicit backfill, PR-mode writeback, and Convex auth-backed workspace hydration; the biggest remaining ship blocker is a true production hosted auth experience.

# Post Plan Review

## Complete

- Core changelog engine is strong and well-tested.
- Local review, approval, and writeback flows exist.
- Hosted changelog page and dashboard foundation exist.
- Convex is now a real hosted state path instead of only scaffolding.
- The Bun API and Bun worker runtime now exist as the production edge/runtime
  boundary for hosted auth, webhooks, billing, jobs, and public surfaces.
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
- The hosted Bun API now supports current-session project bootstrap, session-scoped sync and backfill compatibility routes, and hosted draft approval that publishes through the GitHub-safe writeback path.
- Hosted publishes now sync durable public artifact metadata for the hosted page, feed JSON, widget JSON, and widget loader script.
- Stripe checkout, customer portal, and webhook reconciliation are now wired into the hosted backend and workspace billing state.
- Disco now has a shared entitlement model for starter, growth, and enterprise plans.
- Starter now blocks automatic GitHub webhook automation, explicit backfills, widget delivery, advanced channel publish, and enterprise-only custom domains from the server side.
- Hosted page settings now save through the Bun API and can write the Disco project settings artifact back to GitHub instead of depending on the local-only runtime.
- Hosted custom domains can now be DNS-verified from the control plane, and the verification status is stored durably on the hosted channel and public artifact metadata.
- Disco now ships alert policies as code, deploy-time alert sync, and explicit API/worker/webhook runbooks for hosted incidents.
- Disco deployments now run hosted smoke validation after Cloud Run rollout, covering API health, GitHub auth redirect, widget loader, and optional public project surfaces.
- The Vite production build no longer emits the oversized main-bundle warning; hosted dashboard surfaces now load through route and panel-level code-splitting.
- Slack, Discord, and email delivery setup now use secure credential metadata instead of plain destination strings alone, and the production worker can execute queued publish and delivery jobs with stored credentials.
- Hosted snapshot metadata now survives Convex, Bun API, and worker round-trips, which keeps GitHub sync cursors and publish recovery state durable.
- Production now fails closed when the hosted backend is missing instead of silently booting the demo runtime.
- Hosted deployments now serve the built dashboard shell from the Bun API, and the Cloud Run workflow injects the frontend runtime env needed for the hosted app to talk to Convex and the Bun API.
- Hosted auth and public delivery now fail more safely: GitHub OAuth redirects are sanitized, existing hosted users are no longer auto-linked by email, revoked members lose hosted access, worker endpoints require a dedicated internal secret in production, and public feed/widget routes derive from approved entries instead of live draft state.
- Public artifact records now store the actual hosted HTML, feed JSON, and widget JSON bodies, so Disco serves published payloads directly instead of reconstructing every public response from live control-plane state.

## Partial

- User identity now has a real hosted GitHub OAuth session path, backend viewer sync, Convex auth metadata, and hosted workspace hydration, but it still depends on real production credentials and environment setup to be fully exercised.
- Hosted runtime gating is now explicit and the Bun API returns proper auth failures, but production confidence still depends on staging validation with real provider credentials.
- Hosted project selection is now first-class, role-aware authorization is in place, and workspace hydration can now bind hosted identities, but unauthenticated hosted access still falls back to demo mode.
- Channel setup now captures secure credential state and ownership metadata, but live provider-backed delivery validation still depends on real workspace credentials.
- GitHub onboarding is now durable through callback, repository discovery, installation-token-backed server auth, webhook state hydration, missed-event recovery, explicit deeper history backfill, and PR-mode writeback, but full custom-domain lifecycle management is still incomplete.
- GitHub webhook ingress is now product-aware and compare-range aware, and the hosted runtime now has observability hooks, alert policies, and runbooks, but live provider-backed validation is still partial.
- Billing is now structurally in place with server-side entitlement enforcement, but richer upgrade-driven UX and limits communication still need polish.
- Public hosted/feed/widget paths now have durable artifact metadata, artifact-first gating, explicit custom-domain verification, and alert-backed operational docs, but full host/domain lifecycle management is still incomplete.

## Missing

- live credential-backed staging and production validation

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Hosted auth now exists in code, but staging and production still need real credential validation before it can be trusted operationally.
- Billing state now has first-pass entitlement enforcement, but the public hosting surface still needs better plan-aware UX polish.
- Public artifacts are now durable metadata, public routes are artifact-gated, and custom domains can be verified, but full domain lifecycle management still needs follow-through.
- Repo connection after install is now largely automatic for discovered repos, installation-scoped auth is in place, webhook state hydration works, compare-range sync is live, missed-event recovery exists, explicit backfill is available, PR-mode writeback works, hosted publish updates public artifact metadata, API/worker observability plus alert policies are live, and deploy-time smoke validation is automated, but live staging/prod credential exercise still depends on environment configuration.

## Current Recommendation

Continue with live environment validation next. Disco now has a session shell, real hosted GitHub OAuth flow, onboarding, automation, ingestion, hosted-safe commit-mode and PR-mode writeback, callback-safe install state, post-install repository discovery, installation-scoped server auth, webhook-aware onboarding, compare-range sync, missed-event recovery, explicit backfill, Stripe billing flows, server-side entitlements, Convex-backed public artifact metadata, artifact-first public routes, custom-domain verification, API/worker observability hooks, deployable alert policies, hosted incident runbooks, deploy-time smoke validation, and frontend code-splitting; the remaining work is now mostly real staging/production credential exercise.

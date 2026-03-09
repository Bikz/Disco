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

## Partial

- User identity exists in types/schema and view context, but is not yet authenticated.
- Review actions are scoped to a project/workspace context, but not yet bound to a real hosted auth session.
- Hosted project selection is now first-class, and role-aware authorization is in place, but identity is still seeded rather than authenticated.
- Channel setup can now capture destinations, but secret-backed delivery credentials and auth-bound ownership are still missing.
- GitHub onboarding is modeled and editable, but real install callbacks, repo discovery, and webhook lifecycle are still missing.
- Automation exists, but the sync job still reuses the current local feed instead of fetching fresh GitHub data.

## Missing

- GitHub sign-in and GitHub App install flow
- webhook ingress, signature verification, and jobs
- production GitHub API ingestion and writeback
- billing, entitlement gating, and ops hardening

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Auth without real hosted sessions will eventually limit reviewer attribution and auditability.
- API-first GitHub ingestion is still missing, so webhook automation currently proves the backbone more than the final production data flow.
- Writeback cannot become production-ready until GitHub API execution replaces the remaining local-only path.

## Current Recommendation

Move into API-first GitHub ingestion next. Disco now has both onboarding and automation scaffolding, so the highest-value gap is replacing local feed reuse with real GitHub compare/commit data.

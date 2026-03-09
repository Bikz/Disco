# Post Plan Review

## Complete

- Core changelog engine is strong and well-tested.
- Local review, approval, and writeback flows exist.
- Hosted changelog page and dashboard foundation exist.
- Convex is now a real hosted state path instead of only scaffolding.
- Hosted Cloud state now carries workspace, project, and viewer context instead of assuming a singleton product shell.
- Repository and deploy setup are now editable onboarding surfaces instead of status-only placeholders.
- Channel destinations are now editable onboarding surfaces instead of milestone-only confirmation.

## Partial

- User identity exists in types/schema and view context, but is not yet authenticated.
- Review actions are scoped to a project/workspace context, but not yet bound to a real hosted auth session.
- Hosted project selection is now first-class, and role-aware authorization is in place, but identity is still seeded rather than authenticated.
- Channel setup can now capture destinations, but secret-backed delivery credentials and auth-bound ownership are still missing.

## Missing

- GitHub sign-in and GitHub App install flow
- webhook ingress, signature verification, and jobs
- production GitHub API ingestion and writeback
- billing, entitlement gating, and ops hardening

## Remaining Risks

- Continuing to build on singleton state would create migration pain later.
- Auth without project/workspace scoping would force rework.
- Writeback and onboarding cannot become production-ready until identity and scoping are real.

## Current Recommendation

Keep pushing through the hosted identity epic: wire real Convex-backed auth next, then layer GitHub onboarding onto that authenticated workspace foundation.

# ADR 0029: Hosted Access and Public Surface Hardening

## Context

Disco's hosted Bun API had crossed a few trust boundaries that were acceptable
for an internal prototype but not for a production SaaS:

- GitHub OAuth could auto-link any existing Disco user by matching email.
- Hosted sessions could continue reading a workspace after membership was
  removed.
- Internal worker endpoints could fall back to the same secret used for user
  sessions.
- Public feed and widget routes were rebuilt from live snapshot state instead of
  the approved changelog artifact model.
- The widget loader assumed the wrong payload shape and injected remote data via
  `innerHTML`.

These issues undermined Disco's review-before-publish trust model and the
workspace isolation required for a multi-tenant hosted product.

## Decision

Harden hosted auth, worker auth, and public-surface serving rules.

Specifically:

- only auto-link hosted GitHub logins to existing Disco users when the existing
  user is still backed by a fallback/demo identity
- return no hosted session when workspace membership is missing or no longer
  active
- require a dedicated internal worker secret in production instead of falling
  back to the session-signing secret
- scope control-plane routes to the authenticated workspace before performing
  mutations
- serve public feed and widget data from approved changelog entries rather than
  the mutable live snapshot feed
- sanitize OAuth `returnTo` redirects to relative Disco paths only
- rebuild the widget loader to use DOM APIs and the actual widget payload shape

## Alternatives

### Keep email-based auto-linking for all existing users

Rejected because it allows a GitHub login with a matching email to absorb a
hosted Disco account that should require explicit migration or support
intervention.

### Downgrade removed members to read-only viewer access

Rejected because read access is still tenant access. Missing or revoked
membership must behave like a signed-out session for that workspace.

### Reuse the session secret for worker endpoints

Rejected because it collapses user-session and worker-control trust boundaries
into a single secret in production.

### Keep public surfaces tied to the live snapshot feed

Rejected because sync jobs and draft churn can then change public output without
an approved publish.

## Consequences

### Positive

- Hosted tenant isolation is stronger and easier to reason about.
- Public changelog/feed/widget output stays aligned with approved content.
- Worker control endpoints have a distinct production credential boundary.
- OAuth redirects and widgets are safer by default.

### Negative

- Hosted sign-in is stricter for legacy/demo data that previously auto-linked by
  email.
- Production environments must now provide `DISCO_INTERNAL_API_SECRET`.
- Public surfaces still depend on approved-entry state rather than fully
  immutable blob storage, which remains a future hardening opportunity.

## Rollback

If these restrictions create unacceptable migration friction during internal
testing, revert to the previous behavior only in non-production environments:

- allow fallback email linking for local/demo auth subjects only
- allow worker endpoints to reuse the session secret only outside production
- keep public routes pinned to approved entries even if other hosted restrictions
  are temporarily relaxed

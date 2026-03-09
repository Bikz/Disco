# ADR 0009: Prefer GitHub Installation Tokens Over Static Server Tokens

## Context

Disco Cloud already uses GitHub REST APIs for repository discovery, hosted sync,
and GitHub writeback. Until now, those server-side actions depended on a single
`DISCO_GITHUB_TOKEN` environment variable. That kept local development simple,
but it is not the right production shape for a GitHub App based SaaS because it
does not scope access to an installed account and does not use short-lived
installation credentials.

The project onboarding model already stores `installationId`, which gives Disco
enough information to upgrade server-side GitHub access without redesigning the
UI.

## Decision

Disco will add a server-only GitHub App auth module that:

- creates a signed GitHub App JWT from `DISCO_GITHUB_APP_ID` and
  `DISCO_GITHUB_APP_PRIVATE_KEY`
- exchanges that JWT for a short-lived installation access token when an
  installation id is present
- prefers that installation token for repository discovery, hosted sync, and
  GitHub writeback
- falls back to `DISCO_GITHUB_TOKEN` when GitHub App server credentials are not
  configured

This keeps local development easy while moving hosted GitHub operations toward a
production-safe auth path.

## Alternatives

### 1. Keep using only `DISCO_GITHUB_TOKEN`

This is simpler, but it keeps Disco dependent on a broad static token and blocks
the product from behaving like a real GitHub App installation.

### 2. Wait until the full webhook backend lands

That would avoid an intermediate step, but it delays a high-value security and
correctness improvement that the current architecture can already absorb cleanly.

### 3. Push installation-token exchange into the browser or Convex layer

That would leak privileged credential handling outside the server runtime and is
not acceptable for production.

## Consequences

- Disco now has one server-side source of truth for GitHub access-token
  resolution.
- Repository discovery, queued sync, and GitHub writeback can all move toward
  installation-scoped auth without changing their public UI contracts.
- `DISCO_GITHUB_TOKEN` remains available as a deterministic fallback for local
  use and transitional environments.
- The next backend step is webhook-backed install and sync automation, not
  reworking token plumbing again.

## Rollback

If this approach causes issues, Disco can roll back by:

- removing the installation-token resolver
- restoring direct `DISCO_GITHUB_TOKEN` usage in the local API
- leaving the onboarding `installationId` field intact until a later GitHub App
  backend implementation replaces this path

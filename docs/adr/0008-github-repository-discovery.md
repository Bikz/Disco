# ADR 0008: GitHub Repository Discovery After App Install

## Context

Disco Cloud now supports a callback-safe GitHub App install flow, but onboarding
still stalled immediately afterward because teams had to type repository names by
hand. The product already records installation account metadata in the project
onboarding model, and the local/hosted dashboard already exposes a GitHub setup
panel. What was missing was a server-side way to turn the installed account into
real repository choices and a sane default branch for the connected project.

This is also a data-flow change: repository discovery depends on a server-side
credential (`DISCO_GITHUB_TOKEN`) and cannot be implemented as a pure client or
Convex-only mutation.

## Decision

Disco will add a server-side repository discovery action that:

- calls the GitHub REST API for the installed account
- runs only from the local API/server layer where server credentials exist
- writes discovered repository names back into the existing
  `project.githubApp.selectedRepositories` field
- updates `project.githubApp.lastSyncedAt` and clears or sets
  `project.githubApp.lastError`
- syncs the project repository branch to the discovered default branch when the
  currently connected repo is part of the discovered set

The dashboard will surface this as an explicit “Discover repositories” action in
the GitHub onboarding panel after install is complete.

## Alternatives

### 1. Keep repository selection manual

This would be simpler short term, but it keeps a core onboarding step slow and
error-prone. It also makes Disco feel less like a GitHub-native SaaS product.

### 2. Introduce a separate discovered-repository catalog model now

This would preserve more raw data, but it increases scope and state complexity
before we actually need multi-repo pickers or installation-wide repository
management. The existing onboarding model is enough for the current journey.

### 3. Handle discovery only inside Convex mutations

Convex is part of the hosted state path, but the actual discovery call needs
server environment access. A local API side-effect bridge keeps the hosted UI
working now without leaking server credentials into the browser or Convex-only
logic.

## Consequences

- Onboarding becomes materially more self-serve right after GitHub App install.
- Discovery remains intentionally lightweight: it reuses existing onboarding
  fields instead of creating a full repository catalog.
- The local API remains the home for privileged GitHub side effects while
  Convex stays focused on shared application state.
- A later production backend can replace the token source and discovery
  implementation without changing the UI contract.

## Rollback

If this approach proves too limiting, Disco can roll back by:

- removing the discovery route and onboarding action
- returning to manual repository entry in the GitHub onboarding panel
- leaving the existing `selectedRepositories`, `lastSyncedAt`, and `lastError`
  fields in place until a fuller installation/repository model replaces them

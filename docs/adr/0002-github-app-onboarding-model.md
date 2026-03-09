# ADR 0002: GitHub App Onboarding Model

## Context

Disco's next ship-critical journey is GitHub onboarding:

- a user understands whether the hosted product is configured for GitHub
- a workspace installs the Disco GitHub App
- a team selects which repos Disco can access
- a project records the repository and installation context it depends on

The current codebase already has:

- project-level repository setup
- deploy setup
- hosted/channel setup
- Convex-backed workspace and project scoping

What it does not yet have is a first-class model for GitHub App installation
state, selected repositories, or webhook readiness. Without that, the onboarding
flow stays vague and the control plane cannot explain what is actually connected.

## Decision

Disco will introduce a project-level GitHub App onboarding state now, while the
real installation/auth flow is still being wired.

This state will live in the shared `CloudProject` model and be persisted through
both the local API path and the Convex snapshot path.

The onboarding model includes:

- app install readiness
- install status
- installation id
- account login and type
- repository selection mode
- selected repository list
- webhook readiness

This is intentionally a bridge model:

- enough structure to build the onboarding UX and API contracts now
- simple enough to evolve into real GitHub App installation data later

## Alternatives

### 1. Keep using generic setup booleans only

Pros:

- lowest immediate effort

Cons:

- onboarding remains vague
- cannot explain GitHub connection health
- forces a larger migration later when real GitHub App install data lands

### 2. Model GitHub installations only after auth and webhook infrastructure exist

Pros:

- avoids an interim abstraction

Cons:

- blocks product-quality onboarding UX
- delays a core North Star journey
- leaves too much ambiguity in the dashboard

### 3. Normalize GitHub installations into a separate relational store immediately

Pros:

- strongest long-term data shape

Cons:

- more execution cost right now
- not necessary for the current snapshot-oriented hosted runtime

## Consequences

### Positive

- Disco can present a real GitHub onboarding journey now.
- The dashboard can explain install status, selected repos, and webhook
  readiness.
- Future GitHub auth and webhook work gets a stable application-layer contract.

### Negative

- The first version still stores onboarding state in the project model rather
  than a fully normalized installation system.
- A later migration may still separate workspace-level installations from
  project-level repo selections more formally.

## Rollback

If this model proves too constraining, Disco can fall back to setup milestones
only by:

- removing the GitHub onboarding panel
- ignoring the `githubApp` project field in the UI
- keeping repository/deploy/channel setup as the only onboarding surface

Because this state is additive and snapshot-based, rollback would not require
rewriting the core generation or publish flows.

# ADR 0007: GitHub App Install Callback State in Cloud Onboarding

## Context

Disco already models GitHub App onboarding, but until now it only stored editable
status fields. That left the install journey vulnerable to stale state and made
the callback lifecycle effectively manual.

To move closer to a real GitHub-first onboarding flow, Disco needs to remember
an install session token, persist callback results, and surface install errors
directly in the dashboard.

## Decision

Disco will persist GitHub App install session metadata in the project onboarding
model.

The onboarding state now tracks:

- install session start time
- callback state token
- installation id
- callback completion time
- last install error

The dashboard can prepare an install session, open the GitHub install URL with a
callback token, and finalize the install lifecycle through a dedicated callback
route.

## Alternatives

### 1. Keep install state fully manual

Pros:

- less code

Cons:

- users can mark install state incorrectly
- no trustworthy callback verification path

### 2. Wait for the full GitHub App backend before changing the model

Pros:

- fewer intermediate data fields

Cons:

- delays the onboarding flow improvements needed for ship readiness

## Consequences

### Positive

- Disco can now distinguish “ready to install”, “install in progress”, and
  “installed from a verified callback” in a durable way.
- The onboarding panel can show meaningful install recovery guidance when the
  callback state mismatches.
- The future GitHub App backend can reuse the same install-state model instead
  of inventing a new dashboard contract later.

### Negative

- This slice still uses an app-side callback route rather than a full hosted
  GitHub App server integration.
- Repository discovery after install is still not automatic yet.

## Rollback

If this callback-state model causes issues, Disco can roll back by:

- removing the prepare/complete install actions
- leaving the install status as a manually edited onboarding field
- retaining the rest of the GitHub onboarding model unchanged

Because the existing onboarding surface already existed, rollback is contained
to the new callback-state fields and routes.

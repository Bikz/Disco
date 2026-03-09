# ADR 0004: GitHub API Ingestion for Hosted Automation

## Context

Disco’s hosted automation backbone now has durable webhook deliveries and queued
jobs, but the `sync-project` job still falls back to the current local feed.

That proves the job model, but it is not the production data path we want:

- hosted Disco should not require local git access
- GitHub-first projects should be able to refresh from GitHub APIs directly
- the control plane needs a hosted ingestion path before GitHub writeback can be
  considered production-ready

## Decision

Disco will add a GitHub REST ingestion service for the hosted sync job.

The first version:

- loads recent commits from GitHub’s commits API
- fetches per-commit file lists from GitHub’s commit detail API
- normalizes those results into `RepoCommitRecord`
- rebuilds the feed for queued sync jobs when `DISCO_GITHUB_TOKEN` is available
- keeps the existing feed fallback when hosted credentials are not configured

This keeps the CLI/local git path intact while moving the hosted automation path
toward the production architecture.

## Alternatives

### 1. Keep hosted sync on local git only

Pros:

- lowest implementation cost

Cons:

- not viable for a hosted SaaS
- delays the real data path too long

### 2. Rebuild the whole repo provider contract first

Pros:

- cleaner long-term abstraction

Cons:

- more churn than needed for the next safe step
- slows product progress on the main hosted journey

### 3. Clone repositories in the hosted worker immediately

Pros:

- parity with the CLI path

Cons:

- heavier infra and security burden
- unnecessary before API-first ingestion is proven

## Consequences

### Positive

- Hosted automation can now fetch fresh GitHub data without local repo access.
- Disco keeps its stable local fallback for development and OSS usage.
- The next steps toward compare-range ingestion and GitHub writeback have a real
  hosted foundation.

### Negative

- The first GitHub API path still uses a simple token-based fetch rather than a
  full GitHub App installation token lifecycle.
- Commit detail loading is less efficient than an eventual compare-range and
  batch-enrichment flow.

## Rollback

If this path proves too brittle, Disco can roll back by:

- removing the GitHub API sync branch from the automation runner
- keeping webhook/job orchestration intact
- continuing to use the current feed fallback for local automation

Because the change is isolated behind the sync job, rollback would not affect
draft review, hosted pages, or Git-backed writeback artifacts.

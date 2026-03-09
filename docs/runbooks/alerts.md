# Disco Alert Runbooks

This document is the operator reference for the Cloud Monitoring policies that
ship with Disco's hosted runtime.

## API Errors

Alert policy: `Disco <Environment> API errors`

What it means:
- the Bun API is returning or logging unhandled server errors
- auth, webhook, billing, or hosted surface requests may be degraded

Immediate checks:
1. Open the API Cloud Run revision logs and filter by `severity=ERROR`.
2. Group by `request_id`, `route`, `workspace_slug`, and `project_slug`.
3. Check Sentry for the matching exception and stack trace.

Likely causes:
- missing or rotated runtime secret
- Convex outage or invalid deployment binding
- GitHub or Stripe upstream failures
- bad hosted auth callback configuration

Mitigation:
1. Identify whether failures are isolated to one route or systemic.
2. If systemic, pause new deploys and roll back to the previous good revision.
3. If route-specific, disable the affected operator action and communicate impact.
4. Re-run a staging smoke flow before resuming production deploys.

## Worker Job Failures

Alert policy: `Disco <Environment> worker job failures`

What it means:
- durable background jobs are failing in the Bun worker
- sync, generation, publish, or delivery work may be backing up

Immediate checks:
1. Filter worker logs on `jsonPayload.metric_name="worker.job.failed"`.
2. Note `job_id`, `job_kind`, `workspace_slug`, and `project_slug`.
3. Inspect the latest `jobAttempts` and job error payload in Convex.

Likely causes:
- GitHub App token generation failure
- GitHub compare/writeback conflict
- downstream webhook/delivery failure
- stale workspace/project configuration

Mitigation:
1. Confirm whether failures are retrying or dead-lettered.
2. For auth/token failures, rotate credentials and replay jobs.
3. For publish conflicts, re-run publish after confirming branch head state.
4. If failures are broad, scale the worker and pause high-volume backfills.

## Publish Pipeline Failures

Alert policy: `Disco <Environment> publish pipeline failures`

What it means:
- publish-stage jobs are failing specifically for `publish-draft` or
  `deliver-channel`
- customers may not be seeing approved changelog updates

Immediate checks:
1. Filter worker logs on `jsonPayload.metric_name="worker.job.failed"` and the
   affected `job_kind`.
2. Verify the latest writeback result in the dashboard or Convex snapshot.
3. Check whether the failure happened during GitHub writeback or channel fanout.

Mitigation:
1. If GitHub writeback failed, inspect branch head drift and retry safely.
2. If channel delivery failed, confirm channel credentials and retry the channel.
3. If the hosted page/feed artifact is already published, communicate that only
   downstream fanout is degraded.

## Webhook Signature Failures

Alert policy: `Disco <Environment> webhook signature failures`

What it means:
- GitHub or Stripe webhook signatures are being rejected
- automation or billing state may drift if the issue continues

Immediate checks:
1. Filter API logs on `jsonPayload.metric_name="webhook.github.invalid_signature"`
   or `jsonPayload.metric_name="webhook.stripe.invalid_signature"`.
2. Confirm whether failures started immediately after a secret rotation.
3. Compare the configured secrets in the provider and Cloud Run environment.

Mitigation:
1. Reconcile webhook secrets in GitHub App settings or Stripe dashboard.
2. Replay missed provider events after the secret mismatch is fixed.
3. If Stripe delivery failed, verify billing entitlements for recent workspaces.

## Correlation Fields

All Disco runtime logs and metrics should include the fields below when
available:

- `request_id`
- `delivery_id`
- `job_id`
- `job_kind`
- `workspace_slug`
- `project_slug`

Use those fields to move between Cloud Run logs, Sentry, Convex job state, and
operator support messages quickly.

# Disco Production Deployment Runbook

This runbook covers the hosted Disco deployment path for staging and production.

## Preconditions

Required GitHub environment configuration:

- `DISCO_BASE_URL`
- `DISCO_CONVEX_URL`
- `DISCO_SESSION_SECRET`
- `GITHUB_OAUTH_CLIENT_ID`
- `GITHUB_OAUTH_CLIENT_SECRET`
- `GITHUB_OAUTH_CALLBACK_URL`
- `DISCO_GITHUB_APP_ID`
- `DISCO_GITHUB_APP_PRIVATE_KEY`
- `DISCO_GITHUB_WEBHOOK_SECRET`
- `CONVEX_DEPLOY_KEY`
- `GOOGLE_CLOUD_PROJECT`
- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_SERVICE_ACCOUNT`

Recommended additional configuration:

- `DISCO_HOSTED_DOMAIN_TARGET`
- `SENTRY_DSN`
- `OTEL_EXPORTER_OTLP_ENDPOINT`
- `GCP_MONITORING_NOTIFICATION_CHANNELS`
- `DISCO_RUNBOOK_BASE_URL`

## Staging Deploy

Trigger:
- push to `main`, or
- manual `Deploy` workflow with `environment=staging`

Expected outcome:
- Convex codegen and deployment succeed
- API and worker Cloud Run services deploy
- alert policies sync when monitoring channels are configured

Smoke checks after deploy:
1. `GET /api/health` returns `200`.
2. GitHub sign-in start route redirects correctly.
3. Hosted feed route returns JSON for a published project.
4. Worker logs show healthy startup and no immediate job failures.

Automated workflow support:
- `bun run smoke:hosted` now runs after deploy in GitHub Actions
- set `DISCO_SMOKE_WORKSPACE_SLUG` and `DISCO_SMOKE_PROJECT_SLUG` in the GitHub
  Environment to include hosted changelog and public feed validation

## Production Deploy

Trigger:
- manual `Deploy` workflow with `environment=production`

Expected outcome:
- same as staging, but against production services
- deployment fails fast when required environment config is missing

Post-deploy verification:
1. Open the GitHub Actions summary and confirm API, worker, Convex, and alert
   sync all completed.
2. Check Cloud Run revisions for both services.
3. Verify the hosted changelog and feed routes for at least one production
   project, or confirm the automated smoke step covered that sample route.
4. Confirm no burst of `API errors`, `worker job failures`, or `webhook
   signature failures` alerts immediately after deploy.

## Rollback

Use when:
- API errors spike after deploy
- worker jobs fail broadly across workspaces
- hosted auth or billing endpoints regress

Rollback steps:
1. Identify the last known good Cloud Run revisions for API and worker.
2. Shift traffic back to those revisions.
3. If Convex schema/code deploy is implicated, restore the last known good app
   version and pause further deploys until state compatibility is confirmed.
4. Re-run staging smoke flows before attempting a fresh production deploy.

## Incident Notes Template

Capture the following for every production incident:

- timestamp and environment
- triggering workflow run / commit SHA
- affected route, job kind, or webhook provider
- `request_id`, `delivery_id`, and `job_id` where available
- mitigation applied
- follow-up action item

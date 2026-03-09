# ADR 0022: Sentry and OpenTelemetry Observability Layer

## Context

Disco's Bun API and worker already emit structured JSON logs, but logs alone are
not enough for a production SaaS that handles GitHub webhooks, background jobs,
writeback, and billing flows. The product needs a lightweight way to capture:

- request and worker failures
- webhook signature failures and job failure spikes
- traceable request/job execution spans
- metric-style operational events without building a full metrics backend first

The repo already advertises `SENTRY_DSN` and `OTEL_EXPORTER_OTLP_ENDPOINT`, but
those environment hooks were not wired into runtime behavior.

## Decision

Disco now includes a shared server observability layer:

- `@sentry/bun` for optional API/worker exception capture
- OpenTelemetry tracer setup with OTLP HTTP export
- a shared wrapper for observed API requests and worker jobs
- structured metric-style event emission layered on top of the existing JSON log
  pipeline

The Bun API initializes this layer once at startup and records request spans,
request metrics, and webhook signature failure metrics. The Bun worker uses the
same layer for job spans, job completion/failure metrics, and worker exception
capture.

## Alternatives

### Keep console logging only

This would avoid new dependencies, but it would leave Disco without production
grade failure visibility or trace correlation.

### Add full observability infrastructure later

That would postpone important safety work too long, especially now that Disco
has webhook ingress, billing, and hosted publish flows.

### Use a single vendor-only approach without OTEL hooks

This would simplify setup, but it would reduce Disco's portability and make the
declared OTLP environment contract misleading.

## Consequences

### Positive

- API and worker failures can now be captured centrally when Sentry is
  configured.
- Disco has a real tracing hook for hosted requests and background jobs.
- Operational counters now emit in a consistent structured form, which helps
  with hosted debugging even before a full metrics backend is layered in.

### Negative

- The repo now depends on Sentry and OpenTelemetry packages, which increases
  install size and runtime complexity slightly.
- The current metrics layer is still log-derived rather than a dedicated metrics
  backend.

## Rollback

If this observability approach proves too heavy or too noisy, Disco can roll
back by:

1. removing the shared observability module
2. removing Sentry and OpenTelemetry dependencies
3. falling back to structured logs only

The API and worker runtime boundaries remain intact if that rollback is needed.

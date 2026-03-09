import { context, SpanStatusCode, trace } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import * as Sentry from '@sentry/bun';

type Primitive = string | number | boolean | undefined;

interface ObservabilityInit {
  serviceName: string;
  environment: string;
  sentryDsn?: string;
  otlpEndpoint?: string;
}

interface ObservabilityContext {
  request_id?: string;
  delivery_id?: string;
  job_id?: string;
  workspace_slug?: string;
  project_slug?: string;
  [key: string]: Primitive;
}

let sentryInitialized = false;
let otelInitialized = false;
let currentServiceName = 'disco';

export function initializeObservability(input: ObservabilityInit) {
  currentServiceName = input.serviceName;

  if (!sentryInitialized && input.sentryDsn) {
    Sentry.init({
      dsn: input.sentryDsn,
      environment: input.environment,
      tracesSampleRate: 0,
    });
    sentryInitialized = true;
  }

  if (!otelInitialized && input.otlpEndpoint) {
    const provider = new NodeTracerProvider({
      resource: resourceFromAttributes({
        'service.name': input.serviceName,
        'deployment.environment': input.environment,
      }),
      spanProcessors: [
        new BatchSpanProcessor(
          new OTLPTraceExporter({
            url: input.otlpEndpoint,
          }),
        ),
      ],
    });
    provider.register();
    otelInitialized = true;
  }
}

export async function withObservedOperation<T>(
  name: string,
  attributes: ObservabilityContext,
  operation: () => Promise<T>,
) {
  const tracer = trace.getTracer(currentServiceName);
  const span = tracer.startSpan(name, {
    attributes: sanitizeAttributes(attributes),
  });

  try {
    return await context.with(trace.setSpan(context.active(), span), operation);
  } catch (error) {
    if (error instanceof Error) {
      span.recordException(error);
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error.message,
      });
    } else {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: 'Unknown error',
      });
    }
    throw error;
  } finally {
    span.end();
  }
}

export function captureServerError(
  error: unknown,
  context: ObservabilityContext = {},
) {
  if (sentryInitialized) {
    Sentry.captureException(error, {
      tags: {
        service: currentServiceName,
      },
      extra: context,
    });
  }

  emitMetric('error', 1, {
    ...context,
    service: currentServiceName,
  });
}

export function emitMetric(
  name: string,
  value: number,
  context: ObservabilityContext = {},
) {
  console.info(
    JSON.stringify({
      level: 'info',
      type: 'metric',
      metric_name: name,
      metric_value: value,
      service: currentServiceName,
      timestamp: new Date().toISOString(),
      ...context,
    }),
  );
}

function sanitizeAttributes(attributes: ObservabilityContext) {
  return Object.fromEntries(
    Object.entries(attributes).filter((entry) => entry[1] !== undefined),
  );
}

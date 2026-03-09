export interface DiscoAlertPolicyInput {
  environment: string;
  apiServiceName: string;
  workerServiceName: string;
  notificationChannels: string[];
  runbookBaseUrl?: string;
}

export interface GcpAlertPolicy {
  name?: string;
  displayName: string;
  combiner: 'OR';
  enabled: boolean;
  documentation: {
    content: string;
    mimeType: 'text/markdown';
    subject?: string;
  };
  conditions: Array<{
    displayName: string;
    conditionMatchedLog: {
      filter: string;
      labelExtractors?: Record<string, string>;
    };
  }>;
  notificationChannels: string[];
  alertStrategy: {
    notificationRateLimit: {
      period: string;
    };
    autoClose: string;
  };
  userLabels: Record<string, string>;
}

export function buildDiscoAlertPolicies(
  input: DiscoAlertPolicyInput,
): GcpAlertPolicy[] {
  const environment = normalizeLabel(input.environment);
  const apiServiceName = input.apiServiceName.trim();
  const workerServiceName = input.workerServiceName.trim();
  const notificationChannels = input.notificationChannels.filter(Boolean);

  return [
    createPolicy({
      environment,
      component: 'api',
      suffix: 'api-errors',
      displayName: `Disco ${titleize(environment)} API errors`,
      notificationChannels,
      runbookUrl: buildRunbookUrl(input.runbookBaseUrl, 'alerts.md#api-errors'),
      summary:
        'The Disco Bun API is logging unhandled runtime errors in Cloud Run.',
      filter: [
        'resource.type="cloud_run_revision"',
        `resource.labels.service_name="${apiServiceName}"`,
        'severity="ERROR"',
      ].join(' AND '),
    }),
    createPolicy({
      environment,
      component: 'worker',
      suffix: 'worker-job-failures',
      displayName: `Disco ${titleize(environment)} worker job failures`,
      notificationChannels,
      runbookUrl: buildRunbookUrl(
        input.runbookBaseUrl,
        'alerts.md#worker-job-failures',
      ),
      summary:
        'The Disco worker is failing durable background jobs and may be falling behind.',
      filter: [
        'resource.type="cloud_run_revision"',
        `resource.labels.service_name="${workerServiceName}"`,
        'jsonPayload.type="metric"',
        'jsonPayload.metric_name="worker.job.failed"',
      ].join(' AND '),
    }),
    createPolicy({
      environment,
      component: 'publish',
      suffix: 'publish-failures',
      displayName: `Disco ${titleize(environment)} publish pipeline failures`,
      notificationChannels,
      runbookUrl: buildRunbookUrl(
        input.runbookBaseUrl,
        'alerts.md#publish-pipeline-failures',
      ),
      summary:
        'Draft publish or channel delivery jobs are failing and customer-facing updates may not be going live.',
      filter: [
        'resource.type="cloud_run_revision"',
        `resource.labels.service_name="${workerServiceName}"`,
        'jsonPayload.type="metric"',
        'jsonPayload.metric_name="worker.job.failed"',
        '(jsonPayload.job_kind="publish-draft" OR jsonPayload.job_kind="deliver-channel")',
      ].join(' AND '),
    }),
    createPolicy({
      environment,
      component: 'webhooks',
      suffix: 'webhook-signature-failures',
      displayName: `Disco ${titleize(environment)} webhook signature failures`,
      notificationChannels,
      runbookUrl: buildRunbookUrl(
        input.runbookBaseUrl,
        'alerts.md#webhook-signature-failures',
      ),
      summary:
        'GitHub or Stripe webhook signatures are failing verification. Automation or billing state may drift if this persists.',
      filter: [
        'resource.type="cloud_run_revision"',
        `resource.labels.service_name="${apiServiceName}"`,
        'jsonPayload.type="metric"',
        '(jsonPayload.metric_name="webhook.github.invalid_signature" OR jsonPayload.metric_name="webhook.stripe.invalid_signature")',
      ].join(' AND '),
    }),
  ];
}

function createPolicy(input: {
  environment: string;
  component: string;
  suffix: string;
  displayName: string;
  notificationChannels: string[];
  runbookUrl?: string;
  summary: string;
  filter: string;
}): GcpAlertPolicy {
  return {
    displayName: input.displayName,
    combiner: 'OR',
    enabled: true,
    documentation: {
      mimeType: 'text/markdown',
      subject: input.displayName,
      content: input.runbookUrl
        ? `${input.summary}\n\nRunbook: ${input.runbookUrl}`
        : input.summary,
    },
    conditions: [
      {
        displayName: input.displayName,
        conditionMatchedLog: {
          filter: input.filter,
        },
      },
    ],
    notificationChannels: input.notificationChannels,
    alertStrategy: {
      notificationRateLimit: {
        period: '300s',
      },
      autoClose: '1800s',
    },
    userLabels: {
      service: 'disco',
      environment: input.environment,
      component: input.component,
      policy: input.suffix,
    },
  };
}

function buildRunbookUrl(baseUrl: string | undefined, anchor: string) {
  if (!baseUrl) {
    return undefined;
  }

  return `${baseUrl.replace(/\/$/u, '')}/${anchor}`;
}

function titleize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizeLabel(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, '-');
}

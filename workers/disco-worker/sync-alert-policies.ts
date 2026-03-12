import { buildDiscoAlertPolicies } from '../../src/server/monitoring/alert-policies';

const projectId = requiredEnv('GOOGLE_CLOUD_PROJECT');
const environment = process.env.DISCO_ALERT_ENVIRONMENT ?? 'production';
const apiServiceName = requiredEnv('CLOUD_RUN_API_SERVICE');
const workerServiceName = requiredEnv('CLOUD_RUN_WORKER_SERVICE');
const notificationChannels = splitCsv(
  process.env.GCP_MONITORING_NOTIFICATION_CHANNELS,
);
const runbookBaseUrl = optionalEnv('DISCO_RUNBOOK_BASE_URL');

if (notificationChannels.length === 0) {
  console.log(
    'Skipping alert policy sync because GCP_MONITORING_NOTIFICATION_CHANNELS is not configured.',
  );
  process.exit(0);
}

export async function main() {
  const accessToken = readGcloudAccessToken();
  const policies = buildDiscoAlertPolicies({
    environment,
    apiServiceName,
    workerServiceName,
    notificationChannels,
    runbookBaseUrl,
  });
  const existingPolicies = await listAlertPolicies(accessToken, projectId);

  for (const policy of policies) {
    const existing = existingPolicies.find(
      (candidate) => candidate.displayName === policy.displayName,
    );
    if (existing?.name) {
      await updateAlertPolicy(accessToken, existing.name, policy);
      console.log(`Updated alert policy: ${policy.displayName}`);
      continue;
    }

    await createAlertPolicy(accessToken, projectId, policy);
    console.log(`Created alert policy: ${policy.displayName}`);
  }
}

await main();

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required to sync Disco alert policies.`);
  }

  return value;
}

function optionalEnv(name: string) {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : undefined;
}

function splitCsv(value: string | undefined) {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function readGcloudAccessToken() {
  const result = Bun.spawnSync(['gcloud', 'auth', 'print-access-token'], {
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0) {
    const stderr = new TextDecoder().decode(result.stderr).trim();
    throw new Error(
      stderr || 'Unable to read a Google Cloud access token from gcloud.',
    );
  }

  return new TextDecoder().decode(result.stdout).trim();
}

async function listAlertPolicies(accessToken: string, projectId: string) {
  const response = await fetch(
    `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/alertPolicies`,
    {
      headers: {
        authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(
      `Unable to list alert policies (${response.status}): ${await response.text()}`,
    );
  }

  const payload = (await response.json()) as {
    alertPolicies?: Array<{ name?: string; displayName?: string }>;
  };
  return payload.alertPolicies ?? [];
}

async function createAlertPolicy(
  accessToken: string,
  projectId: string,
  policy: ReturnType<typeof buildDiscoAlertPolicies>[number],
) {
  const response = await fetch(
    `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/alertPolicies`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(policy),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Unable to create alert policy ${policy.displayName} (${response.status}): ${await response.text()}`,
    );
  }
}

async function updateAlertPolicy(
  accessToken: string,
  policyName: string,
  policy: ReturnType<typeof buildDiscoAlertPolicies>[number],
) {
  const updateMask = [
    'display_name',
    'documentation',
    'conditions',
    'combiner',
    'enabled',
    'notification_channels',
    'alert_strategy',
    'user_labels',
  ].join(',');
  const response = await fetch(
    `https://monitoring.googleapis.com/v3/${policyName}?updateMask=${encodeURIComponent(updateMask)}`,
    {
      method: 'PATCH',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(policy),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Unable to update alert policy ${policy.displayName} (${response.status}): ${await response.text()}`,
    );
  }
}

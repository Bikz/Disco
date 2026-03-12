import { runHostedSmokeChecks } from '../../src/server/monitoring/smoke';

const baseUrl = requiredEnv('DISCO_SMOKE_BASE_URL');
const workspaceSlug = optionalEnv('DISCO_SMOKE_WORKSPACE_SLUG');
const projectSlug = optionalEnv('DISCO_SMOKE_PROJECT_SLUG');

export async function main() {
  const result = await runHostedSmokeChecks({
    baseUrl,
    workspaceSlug,
    projectSlug,
  });

  let hasFailure = false;
  for (const check of result.checks) {
    const status = check.ok ? 'PASS' : 'FAIL';
    console.log(`${status}: ${check.name} — ${check.detail}`);
    if (!check.ok) {
      hasFailure = true;
    }
  }

  if (hasFailure) {
    throw new Error('Disco hosted smoke checks failed.');
  }
}

await main();

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required for hosted smoke validation.`);
  }

  return value;
}

function optionalEnv(name: string) {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : undefined;
}

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { DiscoConfig } from './types';

export interface ValidateDiscoConfigOptions {
  cwd?: string;
  checkFilesystem?: boolean;
}

export const DEFAULT_CONFIG: DiscoConfig = {
  version: 1,
  productName: 'Disco Demo',
  repoPath: '../target-repo',
  includeSources: true,
  webhookFormat: 'slack',
  bundling: {
    mode: 'deploy',
    days: 150,
    maxEntries: 36,
  },
  filters: {
    customerPathHints: [
      'app/',
      'src/app',
      'src/components',
      'src/features',
      'src/pages',
      'src/routes',
      'src/services',
      'src/ui',
    ],
    nonCustomerPathHints: [
      '__tests__',
      '.github/',
      '.storybook/',
      '.vscode/',
      'cypress/',
      'e2e/',
      'examples/',
      'fixtures/',
      'mocks/',
      'scripts/',
      'storybook/',
      'playwright',
      'vitest',
      'migrations/',
      'docs/',
    ],
    internalPathHints: ['infra/', 'db/migrations', 'generated/contracts'],
    excludedSubjectHints: [
      '\\bdebug(?:ging)?\\b',
      '\\blogging\\b',
      '\\bcleanup\\b',
      '\\binitialize\\b',
      '\\bimport .+ history\\b',
      '\\bworker build\\b',
      '\\btypescript errors?\\b',
      '\\buuid generation\\b',
      '\\bduplicate files\\b',
      '\\bopenapi\\b',
      '\\bcors\\b',
      '\\bhelmet\\b',
      '\\blocalhost\\b',
      '\\btypescript\\b',
      '\\bapi endpoints?\\b',
    ],
    internalSubjectHints: [
      '\\b(telemetry|metrics?|monitoring|health checks?|schema|metadata|resolver|verifier|migration|playbook|tracker|infrastructure|observability|database)\\b',
    ],
    userFacingRefactorHints: [
      '(dashboard|layout|navigation|header|footer|summary|tab|landing|onboarding|upload|chat|auth|status bar|banner|empty state|workflow|checkout|settings|profile|search)',
    ],
    visibleExceptions: [
      '(dashboard|upload|document|summary|auth|sign-?in|chat|export|report|redirect|empty state|tab|header|footer|onboarding|checkout|settings|search|profile|status bar)',
      'public status',
    ],
  },
  repo: {
    provider: 'local',
    defaultBranch: 'main',
  },
  deploy: {
    mode: 'git-only',
    provider: 'none',
    environment: 'production',
  },
  outputs: {
    feedPath: 'src/data/generated-updates.json',
    entriesPath: 'disco.entries.json',
    entriesYamlPath: 'disco.entries.yaml',
    projectSettingsPath: 'disco.project.json',
    hostedPage: {
      enabled: true,
      subdomain: 'disco-demo',
      hero: {
        eyebrow: 'Hosted changelog',
      },
      branding: {
        nameTreatment: 'product-name',
      },
    },
    embed: {
      enabled: true,
      json: true,
      widget: true,
    },
    notifications: {
      slack: false,
      discord: false,
      emailDigest: false,
    },
  },
  review: {
    mode: 'app-writeback',
    writebackBranch: 'disco/published-changelog',
    writebackStrategy: 'commit',
    autoPublishOnApproval: true,
    reviewers: [],
  },
  enrichment: {
    enabled: true,
    maxConcurrency: 5,
    timeoutMs: 30_000,
  },
};

export function mergeConfig(config: Partial<DiscoConfig>): DiscoConfig {
  return {
    ...DEFAULT_CONFIG,
    ...config,
    bundling: {
      ...DEFAULT_CONFIG.bundling,
      ...(config.bundling ?? {}),
    },
    filters: {
      ...DEFAULT_CONFIG.filters,
      ...(config.filters ?? {}),
    },
    repo: {
      ...DEFAULT_CONFIG.repo,
      ...(config.repo ?? {}),
    },
    deploy: {
      ...DEFAULT_CONFIG.deploy,
      ...(config.deploy ?? {}),
    },
    outputs: {
      ...DEFAULT_CONFIG.outputs,
      ...(config.outputs ?? {}),
      hostedPage: {
        ...DEFAULT_CONFIG.outputs?.hostedPage,
        ...(config.outputs?.hostedPage ?? {}),
        hero: {
          ...DEFAULT_CONFIG.outputs?.hostedPage?.hero,
          ...(config.outputs?.hostedPage?.hero ?? {}),
        },
        branding: {
          ...DEFAULT_CONFIG.outputs?.hostedPage?.branding,
          ...(config.outputs?.hostedPage?.branding ?? {}),
        },
      },
      embed: {
        ...DEFAULT_CONFIG.outputs?.embed,
        ...(config.outputs?.embed ?? {}),
      },
      notifications: {
        ...DEFAULT_CONFIG.outputs?.notifications,
        ...(config.outputs?.notifications ?? {}),
      },
    },
    review: {
      ...DEFAULT_CONFIG.review,
      ...(config.review ?? {}),
    },
    enrichment: {
      ...DEFAULT_CONFIG.enrichment,
      ...(config.enrichment ?? {}),
    },
  };
}

export async function loadDiscoConfig(cwd = process.cwd()) {
  const explicitConfigPath = path.join(cwd, 'disco.config.json');
  const exampleConfigPath = path.join(cwd, 'disco.config.example.json');

  for (const candidate of [explicitConfigPath, exampleConfigPath]) {
    try {
      const json = JSON.parse(
        await readFile(candidate, 'utf8'),
      ) as Partial<DiscoConfig>;
      return mergeConfig(json);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        continue;
      }

      throw error;
    }
  }

  return mergeConfig({});
}

export function resolveConfiguredOutputPath(
  config: DiscoConfig,
  cwd = process.cwd(),
) {
  return path.resolve(
    cwd,
    config.outputs?.feedPath ??
      DEFAULT_CONFIG.outputs?.feedPath ??
      'src/data/generated-updates.json',
  );
}

export function resolveApprovedEntriesPath(
  config: DiscoConfig,
  cwd = process.cwd(),
) {
  return path.resolve(
    cwd,
    config.outputs?.entriesPath ??
      DEFAULT_CONFIG.outputs?.entriesPath ??
      'disco.entries.json',
  );
}

export function resolveApprovedEntriesYamlPath(
  config: DiscoConfig,
  cwd = process.cwd(),
) {
  return path.resolve(
    cwd,
    config.outputs?.entriesYamlPath ??
      DEFAULT_CONFIG.outputs?.entriesYamlPath ??
      'disco.entries.yaml',
  );
}

export function resolveProjectSettingsPath(
  config: DiscoConfig,
  cwd = process.cwd(),
) {
  return path.resolve(
    cwd,
    config.outputs?.projectSettingsPath ??
      DEFAULT_CONFIG.outputs?.projectSettingsPath ??
      'disco.project.json',
  );
}

export function validateDiscoConfig(
  config: DiscoConfig,
  options: ValidateDiscoConfigOptions = {},
) {
  const errors: string[] = [];

  if (!isNonEmptyString(config.productName)) {
    errors.push('`productName` is required.');
  }

  if (!isNonEmptyString(config.repoPath)) {
    errors.push('`repoPath` is required.');
  } else if (options.checkFilesystem) {
    const repoPath = path.resolve(
      options.cwd ?? process.cwd(),
      config.repoPath,
    );
    if (!existsSync(repoPath)) {
      errors.push(`\`repoPath\` does not exist: ${repoPath}`);
    }
  }

  if (
    config.webhookFormat &&
    !isOneOf(config.webhookFormat, ['slack', 'discord'])
  ) {
    errors.push('`webhookFormat` must be `slack` or `discord`.');
  }

  if (config.webhookUrl && !config.webhookFormat) {
    errors.push(
      '`webhookFormat` should be set when `webhookUrl` is configured.',
    );
  }

  if (config.webhookUrl && !isHttpUrl(config.webhookUrl)) {
    errors.push('`webhookUrl` must be a valid HTTP or HTTPS URL.');
  }

  if (config.siteUrl && !isHttpUrl(config.siteUrl)) {
    errors.push('`siteUrl` must be a valid HTTP or HTTPS URL.');
  }

  if (
    config.bundling?.mode &&
    !isOneOf(config.bundling.mode, ['deploy', 'weekly'])
  ) {
    errors.push('`bundling.mode` must be `deploy` or `weekly`.');
  }

  if (
    config.bundling?.days !== undefined &&
    !isPositiveInteger(config.bundling.days)
  ) {
    errors.push('`bundling.days` must be a positive integer.');
  }

  if (
    config.bundling?.maxEntries !== undefined &&
    !isPositiveInteger(config.bundling.maxEntries)
  ) {
    errors.push('`bundling.maxEntries` must be a positive integer.');
  }

  if (
    config.outputs?.feedPath &&
    !config.outputs.feedPath.toLowerCase().endsWith('.json')
  ) {
    errors.push('`outputs.feedPath` should point to a JSON file.');
  }

  validateRegexHints(
    errors,
    '`filters.excludedSubjectHints`',
    config.filters?.excludedSubjectHints,
  );
  validateRegexHints(
    errors,
    '`filters.internalSubjectHints`',
    config.filters?.internalSubjectHints,
  );
  validateRegexHints(
    errors,
    '`filters.userFacingRefactorHints`',
    config.filters?.userFacingRefactorHints,
  );
  validateRegexHints(
    errors,
    '`filters.visibleExceptions`',
    config.filters?.visibleExceptions,
  );

  if (
    config.repo?.provider &&
    !isOneOf(config.repo.provider, ['github', 'gitlab', 'bitbucket', 'local'])
  ) {
    errors.push(
      '`repo.provider` must be `github`, `gitlab`, `bitbucket`, or `local`.',
    );
  }

  if (
    config.deploy?.provider &&
    !isOneOf(config.deploy.provider, ['vercel', 'render', 'generic', 'none'])
  ) {
    errors.push(
      '`deploy.provider` must be `vercel`, `render`, `generic`, or `none`.',
    );
  }

  if (
    (config.deploy?.provider === 'vercel' ||
      config.deploy?.provider === 'render') &&
    config.deploy.mode === 'manual'
  ) {
    errors.push(
      'Managed deploy providers should use `webhook` or `git-only` deploy mode.',
    );
  }

  if (
    config.review?.writebackStrategy === 'pull-request' &&
    config.review.mode === 'dashboard-canonical'
  ) {
    errors.push(
      '`dashboard-canonical` review mode cannot use Git pull-request writeback.',
    );
  }

  if (
    config.enrichment?.provider === 'vertex' &&
    (!process.env.GOOGLE_CLOUD_PROJECT || !process.env.GOOGLE_CLOUD_LOCATION)
  ) {
    errors.push(
      '`GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION` should be set when `enrichment.provider` is `vertex`.',
    );
  }

  if (
    config.enrichment?.maxConcurrency !== undefined &&
    !isPositiveInteger(config.enrichment.maxConcurrency)
  ) {
    errors.push('`enrichment.maxConcurrency` must be a positive integer.');
  }

  if (
    config.enrichment?.timeoutMs !== undefined &&
    !isPositiveInteger(config.enrichment.timeoutMs)
  ) {
    errors.push('`enrichment.timeoutMs` must be a positive integer.');
  }

  return errors;
}

export function buildExampleConfig() {
  return JSON.stringify(DEFAULT_CONFIG, null, 2);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isOneOf<T extends string>(
  value: unknown,
  supportedValues: readonly T[],
): value is T {
  return (
    typeof value === 'string' &&
    supportedValues.includes(value.toLowerCase() as T)
  );
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateRegexHints(
  errors: string[],
  label: string,
  patterns: string[] | undefined,
) {
  if (!patterns) {
    return;
  }

  for (const pattern of patterns) {
    try {
      new RegExp(pattern, 'iu');
    } catch {
      errors.push(`${label} contains an invalid regular expression.`);
      return;
    }
  }
}

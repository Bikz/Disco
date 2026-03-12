import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { DiscoConfig } from './types';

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

export function validateDiscoConfig(config: DiscoConfig) {
  const errors: string[] = [];

  if (!config.productName.trim()) {
    errors.push('`productName` is required.');
  }

  if (!config.repoPath.trim()) {
    errors.push('`repoPath` is required.');
  }

  if (config.webhookUrl && !config.webhookFormat) {
    errors.push(
      '`webhookFormat` should be set when `webhookUrl` is configured.',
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

  return errors;
}

export function buildExampleConfig() {
  return JSON.stringify(DEFAULT_CONFIG, null, 2);
}

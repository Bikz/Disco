import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { DiscoConfig } from './types';

export type StarterTemplateKey =
  | 'local'
  | 'github-actions'
  | 'generic-ci'
  | 'deploy-hook';

export interface StarterTemplateSummary {
  key: StarterTemplateKey;
  title: string;
  description: string;
}

export interface StarterTemplateFile {
  path: string;
  content: string;
  mode?: number;
}

export interface StarterTemplate {
  key: StarterTemplateKey;
  title: string;
  description: string;
  files: StarterTemplateFile[];
}

export interface StarterTemplateOptions {
  productName?: string;
  repoPath?: string;
  feedPath?: string;
  packageManager?: 'bun' | 'npm' | 'pnpm' | 'yarn';
}

export interface CreateStarterProjectOptions extends StarterTemplateOptions {
  cwd?: string;
  template?: StarterTemplateKey;
  force?: boolean;
}

export interface CreateStarterProjectResult {
  template: StarterTemplate;
  writtenFiles: string[];
}

const STARTER_TEMPLATES: StarterTemplateSummary[] = [
  {
    key: 'local',
    title: 'Local development',
    description: 'Create disco.config.json for local and prebuild usage.',
  },
  {
    key: 'github-actions',
    title: 'GitHub Actions',
    description: 'Create config plus a GitHub Actions changelog workflow.',
  },
  {
    key: 'generic-ci',
    title: 'Generic CI',
    description: 'Create config plus a portable shell script for any CI.',
  },
  {
    key: 'deploy-hook',
    title: 'Post-deploy hook',
    description: 'Create config plus a Node script for deploy-hook workflows.',
  },
];

export function listStarterTemplates(): StarterTemplateSummary[] {
  return STARTER_TEMPLATES.map((template) => ({ ...template }));
}

export function getStarterTemplate(
  key: StarterTemplateKey = 'local',
  options: StarterTemplateOptions = {},
): StarterTemplate {
  const summary = STARTER_TEMPLATES.find((template) => template.key === key);
  if (!summary) {
    throw new Error(
      `Unknown Disco starter template "${key}". Use one of: ${STARTER_TEMPLATES.map((template) => template.key).join(', ')}.`,
    );
  }

  const packageManager = options.packageManager ?? 'bun';
  const config = buildStarterConfig(options);
  const files: StarterTemplateFile[] = [
    {
      path: 'disco.config.json',
      content: `${JSON.stringify(config, null, 2)}\n`,
    },
  ];

  if (key === 'github-actions') {
    files.push({
      path: '.github/workflows/disco-changelog.yml',
      content: buildGitHubActionsWorkflow(
        packageManager,
        config.outputs?.feedPath ?? 'src/data/generated-updates.json',
      ),
    });
  }

  if (key === 'generic-ci') {
    files.push({
      path: 'scripts/disco-ci.sh',
      content: buildGenericCiScript(packageManager),
      mode: 0o755,
    });
  }

  if (key === 'deploy-hook') {
    files.push({
      path: 'scripts/disco-post-deploy.mjs',
      content: buildDeployHookScript(packageManager),
    });
  }

  return {
    ...summary,
    files,
  };
}

export async function createStarterProject(
  options: CreateStarterProjectOptions = {},
): Promise<CreateStarterProjectResult> {
  const cwd = options.cwd ?? process.cwd();
  const productName = options.productName ?? (await inferProductName(cwd));
  const template = getStarterTemplate(options.template ?? 'local', {
    ...options,
    productName,
  });
  const writtenFiles: string[] = [];

  for (const file of template.files) {
    const destination = path.join(cwd, file.path);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, file.content, {
      flag: options.force ? 'w' : 'wx',
      mode: file.mode,
    }).catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }

      throw new Error(
        `${file.path} already exists. Re-run with --force to replace it.`,
      );
    });
    writtenFiles.push(file.path);
  }

  return {
    template,
    writtenFiles,
  };
}

function buildStarterConfig(options: StarterTemplateOptions): DiscoConfig {
  return {
    version: 1,
    productName: options.productName ?? 'My Product',
    repoPath: options.repoPath ?? '.',
    includeSources: true,
    bundling: {
      mode: 'deploy',
      days: 90,
      maxEntries: 24,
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
      feedPath: options.feedPath ?? 'src/data/generated-updates.json',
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
    enrichment: {
      enabled: false,
    },
  };
}

async function inferProductName(cwd: string) {
  const packageJsonPath = path.join(cwd, 'package.json');

  try {
    const rawPackageJson = await readFile(packageJsonPath, 'utf8');
    const packageJson = JSON.parse(rawPackageJson) as { name?: unknown };
    if (typeof packageJson.name === 'string' && packageJson.name.trim()) {
      return titleizePackageName(packageJson.name);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }

  return titleizePackageName(path.basename(cwd));
}

function titleizePackageName(value: string) {
  return value
    .replace(/^@[^/]+\//u, '')
    .replace(/[-_]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/\b\w/gu, (letter) => letter.toUpperCase());
}

function buildGitHubActionsWorkflow(packageManager: string, feedPath: string) {
  return `name: Disco changelog

on:
  push:
    branches:
      - main
  workflow_dispatch:

permissions:
  contents: read

jobs:
  changelog:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

${githubActionsSetupStep(packageManager)}

      - name: Install dependencies
        run: ${installCommand(packageManager)}

      - name: Validate Disco config
        run: ${discoCommand(packageManager, 'validate-config')}

      - name: Generate changelog feed
        run: ${discoCommand(packageManager, 'generate')}

      - name: Upload generated feed
        uses: actions/upload-artifact@v4
        with:
          name: disco-generated-feed
          path: ${feedPath}
`;
}

function buildGenericCiScript(packageManager: string) {
  return `#!/usr/bin/env bash
set -euo pipefail

${installCommand(packageManager)}
${discoCommand(packageManager, 'validate-config')}
${discoCommand(packageManager, 'generate')}
`;
}

function buildDeployHookScript(packageManager: string) {
  const [command, ...args] = discoSpawnCommand(packageManager, 'generate');
  return `import { spawnSync } from 'node:child_process';

const result = spawnSync(${JSON.stringify(command)}, ${JSON.stringify(args)}, {
  stdio: 'inherit',
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
`;
}

function githubActionsSetupStep(packageManager: string) {
  if (packageManager === 'bun') {
    return '      - uses: oven-sh/setup-bun@v2';
  }

  if (packageManager === 'pnpm') {
    return `      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - uses: pnpm/action-setup@v4
        with:
          version: latest`;
  }

  return `      - uses: actions/setup-node@v4
        with:
          node-version: 22`;
}

function installCommand(packageManager: string) {
  switch (packageManager) {
    case 'npm':
      return 'npm ci';
    case 'pnpm':
      return 'pnpm install --frozen-lockfile';
    case 'yarn':
      return 'yarn install --frozen-lockfile';
    default:
      return 'bun install --frozen-lockfile';
  }
}

function discoCommand(packageManager: string, command: string) {
  return discoSpawnCommand(packageManager, command).join(' ');
}

function discoSpawnCommand(packageManager: string, command: string) {
  switch (packageManager) {
    case 'npm':
      return ['npx', 'disco', command];
    case 'pnpm':
      return ['pnpm', 'exec', 'disco', command];
    case 'yarn':
      return ['yarn', 'disco', command];
    default:
      return ['bunx', 'disco', command];
  }
}

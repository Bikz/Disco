import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  DEFAULT_CONFIG,
  deliverWebhook,
  generateDiscoFeed,
  mergeConfig,
  resolveConfiguredOutputPath,
  validateDiscoConfig,
} from '@disco/core/node';
import type { DiscoConfig } from '@disco/core/types';

interface GenerateUpdatesOptions {
  config?: DiscoConfig;
  outputPath?: string;
  publishAt?: string;
  skipWebhook?: boolean;
  skipEnrichment?: boolean;
}

export async function generateUpdates(options: GenerateUpdatesOptions = {}) {
  const config = options.config ?? (await loadConfig());
  const validationErrors = validateDiscoConfig(config, {
    cwd: process.cwd(),
    checkFilesystem: true,
  });
  if (validationErrors.length > 0) {
    throw new Error(formatValidationErrors(validationErrors));
  }

  const outputPath = options.outputPath ?? resolveOutputPath(config);
  const result = await generateDiscoFeed(config, {
    cwd: process.cwd(),
    outputPath,
    publishAt: options.publishAt,
    skipEnrichment:
      options.skipEnrichment ?? process.argv.includes('--skip-enrichment'),
    write: true,
  });
  const payload = result.feed;

  if (!options.skipWebhook) {
    await deliverWebhook(payload, config);
  }

  console.log(
    `Generated ${payload.entries.length} Disco update entries from ${result.visibleCommits.length} visible commits in ${path.resolve(process.cwd(), config.repoPath)}`,
  );
  console.log(`Wrote ${result.outputPath}`);

  return payload;
}

async function loadConfig(): Promise<DiscoConfig> {
  const repoArg = parseFlag('--repo');
  const explicitConfigPath = path.join(process.cwd(), 'disco.config.json');
  const exampleConfigPath = path.join(
    process.cwd(),
    'disco.config.example.json',
  );

  for (const candidate of [explicitConfigPath, exampleConfigPath]) {
    try {
      const json = JSON.parse(
        await readFile(candidate, 'utf8'),
      ) as Partial<DiscoConfig>;
      return applyCliOverrides(mergeConfig(json), repoArg);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        continue;
      }

      throw error;
    }
  }

  if (!repoArg) {
    throw new Error(
      'No Disco config found. Run `disco init --repo .` to create disco.config.json.',
    );
  }

  return applyCliOverrides(DEFAULT_CONFIG, repoArg);
}

function resolveOutputPath(config: DiscoConfig) {
  const outArg = parseFlag('--out');
  if (outArg) {
    return path.resolve(process.cwd(), outArg);
  }

  return resolveConfiguredOutputPath(config, process.cwd());
}

function parseFlag(flag: string) {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return null;
  }

  const value = process.argv[index + 1] ?? null;
  if (!value || value.startsWith('--') || !value.trim()) {
    throw new Error(`${flag} requires a value.`);
  }

  return value.trim();
}

function inferProductName(repoPath: string) {
  return path.basename(path.resolve(process.cwd(), repoPath));
}

function parseNumberFlag(flag: string) {
  const value = parseFlag(flag);
  if (!value) {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer.`);
  }

  return parsed;
}

function formatValidationErrors(errors: string[]) {
  return `Disco config is invalid:\n${errors.map((error) => `- ${error}`).join('\n')}`;
}

function applyCliOverrides(
  config: DiscoConfig,
  repoArg: string | null,
): DiscoConfig {
  const repoPath = repoArg ?? config.repoPath;
  const productName =
    parseFlag('--product-name') ??
    (repoArg ? inferProductName(repoArg) : config.productName);
  const days = parseNumberFlag('--days');
  const maxEntries = parseNumberFlag('--max-entries');
  const mode = parseModeFlag(config.bundling?.mode);

  return {
    ...config,
    repoPath,
    productName,
    includeSources: process.argv.includes('--omit-sources')
      ? false
      : config.includeSources,
    bundling: {
      ...config.bundling,
      ...(mode ? { mode } : {}),
      ...(days ? { days } : {}),
      ...(maxEntries ? { maxEntries } : {}),
    },
  };
}

function parseModeFlag(fallback: NonNullable<DiscoConfig['bundling']>['mode']) {
  const modeFlag = parseFlag('--mode');
  if (!modeFlag) {
    return fallback;
  }

  if (modeFlag === 'weekly' || modeFlag === 'deploy') {
    return modeFlag;
  }

  throw new Error('--mode must be `deploy` or `weekly`.');
}

async function main() {
  await generateUpdates();
}

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  attachPullRequestLinks,
  bundleCommits,
  DEFAULT_CONFIG,
  deliverWebhook,
  detectRepoProviderFromUrl,
  enrichWithAI,
  getVisibilityRules,
  inferShippingIntensity,
  isCustomerVisible,
  mergeConfig,
  resolveConfiguredOutputPath,
  resolveServerRepoProvider,
} from '@disco/core/node';
import type { DiscoConfig, DiscoFeed } from '@disco/core/types';

export interface GenerateUpdatesOptions {
  config?: DiscoConfig;
  outputPath?: string;
  publishAt?: string;
  skipWebhook?: boolean;
  skipEnrichment?: boolean;
}

export async function generateUpdates(options: GenerateUpdatesOptions = {}) {
  const config = options.config ?? (await loadConfig());
  const visibilityRules = getVisibilityRules(config);
  const repoPath = resolveRepoPath(config);
  const provider = resolveServerRepoProvider(
    config.repo?.provider ??
      detectRepoProviderFromUrl(config.repo?.repositoryUrl),
  );
  const commits = await provider.listCommits(
    repoPath,
    getCollectionDays(config),
    getCollectionMaxCount(config),
  );
  const visibleCommits = commits.filter((commit) =>
    isCustomerVisible(commit, visibilityRules),
  );
  const pullRequests =
    provider.listPullRequests && visibleCommits.length > 0
      ? await provider.listPullRequests(
          repoPath,
          visibleCommits.map((commit) => commit.hash),
        )
      : [];
  const entries = attachPullRequestLinks(
    bundleCommits(visibleCommits, config),
    pullRequests,
    config,
  );
  const outputPath = options.outputPath ?? resolveOutputPath(config);

  if (!options.skipEnrichment) {
    await enrichWithAI(entries, config, outputPath);
  }

  const generatedAt = new Date().toISOString();
  const payload: DiscoFeed = {
    project: {
      name: config.productName,
      slug: slugify(config.productName),
      targetRepo: path.relative(process.cwd(), repoPath) || '.',
      generatedAt,
      publishedAt: options.publishAt ?? generatedAt,
      siteUrl: config.siteUrl,
      sourceOfTruth: 'git',
      reviewMode: config.review?.mode ?? 'app-writeback',
    },
    overview: {
      entries: entries.length,
      commitsConsidered: commits.length,
      customerVisibleCommits: visibleCommits.length,
      shippingIntensity: inferShippingIntensity(visibleCommits.length),
      mode: config.bundling?.mode ?? 'deploy',
      shippedAccuracy:
        config.deploy?.mode === 'git-only' || config.deploy?.provider === 'none'
          ? 'git-inferred'
          : 'deploy-correlated',
    },
    entries,
  };

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(payload, null, 2));

  if (!options.skipWebhook) {
    await deliverWebhook(payload, config);
  }

  console.log(
    `Generated ${entries.length} Disco update entries from ${visibleCommits.length} visible commits in ${repoPath}`,
  );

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

  return applyCliOverrides(DEFAULT_CONFIG, repoArg);
}

function resolveRepoPath(config: DiscoConfig) {
  return path.resolve(process.cwd(), config.repoPath);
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

  return process.argv[index + 1] ?? null;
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
  return Number.isFinite(parsed) ? parsed : null;
}

function getCollectionDays(config: DiscoConfig) {
  return config.bundling?.days ?? 120;
}

function getCollectionMaxCount(config: DiscoConfig) {
  const maxEntries = config.bundling?.maxEntries ?? 36;
  const mode = config.bundling?.mode ?? 'deploy';
  return maxEntries * (mode === 'deploy' ? 4 : 14);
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
  const modeFlag = parseFlag('--mode');
  const mode =
    modeFlag === 'weekly' || modeFlag === 'deploy'
      ? modeFlag
      : config.bundling?.mode;

  return {
    ...config,
    repoPath,
    productName,
    includeSources: !process.argv.includes('--omit-sources'),
    bundling: {
      ...config.bundling,
      ...(mode ? { mode } : {}),
      ...(days ? { days } : {}),
      ...(maxEntries ? { maxEntries } : {}),
    },
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function main() {
  await generateUpdates();
}

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveConfiguredOutputPath } from './config';
import { enrichWithAI } from './enrichment';
import { bundleEvidence, collectChangelogEvidence } from './evidence';
import { getVisibilityRules, isCustomerVisible } from './filtering';
import { inferShippingIntensity } from './generation';
import { collectCommits } from './ingestion';
import type {
  ChangelogBuildSignal,
  ChangelogReleaseTag,
  ChangelogReleaseWindow,
  DeployEvent,
  DiscoConfig,
  DiscoFeed,
  RepoCommitRecord,
  RepoPullRequestRecord,
} from './types';

export interface GenerateDiscoFeedOptions {
  cwd?: string;
  commits?: RepoCommitRecord[];
  pullRequests?: RepoPullRequestRecord[];
  buildSignals?: ChangelogBuildSignal[];
  deployEvents?: DeployEvent[];
  releaseTags?: ChangelogReleaseTag[];
  releaseWindow?: ChangelogReleaseWindow;
  generatedAt?: string;
  publishAt?: string;
  outputPath?: string;
  write?: boolean;
  skipEnrichment?: boolean;
}

export interface GenerateDiscoFeedResult {
  feed: DiscoFeed;
  commits: RepoCommitRecord[];
  visibleCommits: RepoCommitRecord[];
  outputPath?: string;
}

export async function generateDiscoFeed(
  config: DiscoConfig,
  options: GenerateDiscoFeedOptions = {},
): Promise<GenerateDiscoFeedResult> {
  const cwd = options.cwd ?? process.cwd();
  const repoPath = path.resolve(cwd, config.repoPath);
  const commits = options.commits ?? (await collectCommits(repoPath, config));
  const visibilityRules = getVisibilityRules(config);
  const visibleCommits = commits.filter((commit) =>
    isCustomerVisible(commit, visibilityRules),
  );
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const deployEvents = options.deployEvents ?? [];
  const hasSuccessfulDeployEvidence = deployEvents.some(
    (event) => event.status === 'success',
  );
  const entries = bundleEvidence(
    collectChangelogEvidence({
      commits: visibleCommits,
      pullRequests: options.pullRequests ?? [],
      buildSignals: options.buildSignals ?? [],
      deployEvents,
      releaseTags: options.releaseTags ?? [],
      releaseWindow: options.releaseWindow,
    }),
    config,
    {
      generatedAt,
      safeMode: !config.enrichment?.enabled || options.skipEnrichment,
    },
  );
  const feed: DiscoFeed = {
    project: {
      name: config.productName,
      slug: slugify(config.productName),
      targetRepo: path.relative(cwd, repoPath) || '.',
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
      shippedAccuracy: hasSuccessfulDeployEvidence
        ? 'deploy-correlated'
        : 'git-inferred',
    },
    entries,
  };
  const outputPath = options.outputPath
    ? path.resolve(cwd, options.outputPath)
    : options.write
      ? resolveConfiguredOutputPath(config, cwd)
      : undefined;

  if (!options.skipEnrichment && outputPath) {
    await enrichWithAI(entries, config, outputPath);
  }

  if (options.write) {
    const destination = outputPath ?? resolveConfiguredOutputPath(config, cwd);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, JSON.stringify(feed, null, 2));

    return {
      feed,
      commits,
      visibleCommits,
      outputPath: destination,
    };
  }

  return {
    feed,
    commits,
    visibleCommits,
    outputPath,
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

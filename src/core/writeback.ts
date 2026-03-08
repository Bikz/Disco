import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  resolveApprovedEntriesPath,
  resolveApprovedEntriesYamlPath,
  resolveConfiguredOutputPath,
  resolveProjectSettingsPath,
} from './config';
import { inferShippingIntensity } from './generation';
import { detectRepoProviderFromUrl } from './providers';
import type {
  ApprovedDiscoEntry,
  ApprovedEntriesDocument,
  CloudProject,
  CloudState,
  DiscoConfig,
  DiscoEntry,
  DiscoFeed,
  DiscoProjectSettingsDocument,
  WritebackResult,
} from './types';

export function createApprovedEntriesDocument(
  feed: DiscoFeed,
): ApprovedEntriesDocument {
  return {
    version: 1,
    project: {
      name: feed.project.name,
      slug: feed.project.slug,
      targetRepo: feed.project.targetRepo,
    },
    updatedAt: feed.project.publishedAt ?? feed.project.generatedAt,
    entries: [],
  };
}

export function createCloudState(
  feed: DiscoFeed,
  project: CloudProject,
  approvedEntries = createApprovedEntriesDocument(feed),
): CloudState {
  return {
    feed,
    project,
    approvedEntries,
    analyticsEvents: [],
    metadata: {
      stateVersion: 1,
      lastPublishAt: feed.project.publishedAt,
    },
  };
}

export function createProjectSettingsDocument(
  feed: DiscoFeed,
  project: CloudProject,
  updatedAt = feed.project.publishedAt ?? feed.project.generatedAt,
): DiscoProjectSettingsDocument {
  const hostedChannel = project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );

  return {
    version: 1,
    project: {
      name: feed.project.name,
      slug: feed.project.slug,
      targetRepo: feed.project.targetRepo,
    },
    updatedAt,
    hostedPage: {
      customDomain: hostedChannel?.customDomain,
      subdomain: hostedChannel?.subdomain,
      hero: hostedChannel?.heroOverrides,
      branding: hostedChannel?.brandingOverrides,
      theme: hostedChannel?.themeOverrides,
      content: hostedChannel?.contentOverrides,
    },
  };
}

export function applyProjectSettingsDocument(
  project: CloudProject,
  document: DiscoProjectSettingsDocument | null,
): CloudProject {
  if (!document) {
    return project;
  }

  return {
    ...project,
    channels: project.channels.map((channel) => {
      if (channel.kind !== 'hosted-page') {
        return channel;
      }

      const customDomain = document.hostedPage.customDomain;
      const subdomain = document.hostedPage.subdomain;

      return {
        ...channel,
        customDomain,
        subdomain,
        publishedUrl: customDomain
          ? normalizeUrl(customDomain)
          : subdomain
            ? `https://${subdomain}.disco.page`
            : channel.publishedUrl,
        destinationLabel:
          customDomain ??
          (subdomain ? `${subdomain}.disco.page` : channel.label),
        heroOverrides: document.hostedPage.hero,
        brandingOverrides: document.hostedPage.branding,
        themeOverrides: document.hostedPage.theme,
        contentOverrides: document.hostedPage.content,
      };
    }),
  };
}

export function toApprovedEntry(
  feed: DiscoFeed,
  draftId: string,
  entry: DiscoEntry,
  approvedAt: string,
): ApprovedDiscoEntry {
  return {
    id: entry.id,
    projectSlug: feed.project.slug,
    projectName: feed.project.name,
    approvedAt,
    approvedFromDraftId: draftId,
    title: entry.title,
    summary: entry.summary,
    shippedAt: entry.shippedAt,
    kind: entry.kind,
    themes: entry.themes,
    highlights: entry.highlights,
    dayTitle: entry.dayTitle,
    dayDescription: entry.dayDescription,
    sources: entry.sources,
    deploy: entry.deploy,
    links: entry.links,
  };
}

export function mergeApprovedEntries(
  document: ApprovedEntriesDocument,
  additions: ApprovedDiscoEntry[],
) {
  const byId = new Map(document.entries.map((entry) => [entry.id, entry]));

  for (const entry of additions) {
    byId.set(entry.id, entry);
  }

  return {
    ...document,
    updatedAt: additions[0]?.approvedAt ?? document.updatedAt,
    entries: [...byId.values()].sort((a, b) =>
      a.shippedAt < b.shippedAt ? 1 : -1,
    ),
  };
}

export function buildFeedFromApprovedEntries(
  document: ApprovedEntriesDocument,
  currentFeed: DiscoFeed,
): DiscoFeed {
  const uniqueCommitHashes = new Set(
    document.entries.flatMap((entry) =>
      entry.sources.map((source) => source.hash),
    ),
  );
  const visibleCommitCount = uniqueCommitHashes.size;

  return {
    project: {
      ...currentFeed.project,
      name: document.project.name,
      slug: document.project.slug,
      targetRepo: document.project.targetRepo,
      publishedAt: document.updatedAt,
      generatedAt: new Date().toISOString(),
    },
    overview: {
      ...currentFeed.overview,
      entries: document.entries.length,
      commitsConsidered: visibleCommitCount,
      customerVisibleCommits: visibleCommitCount,
      shippingIntensity: inferShippingIntensity(visibleCommitCount),
    },
    entries: document.entries.map((entry) => ({
      id: entry.id,
      title: entry.title,
      summary: entry.summary,
      shippedAt: entry.shippedAt,
      kind: entry.kind,
      themes: entry.themes,
      highlights: entry.highlights,
      dayTitle: entry.dayTitle,
      dayDescription: entry.dayDescription,
      sources: entry.sources,
      deploy: entry.deploy,
      links: entry.links,
    })),
  };
}

export async function writeApprovedArtifacts(
  config: DiscoConfig,
  document: ApprovedEntriesDocument,
  feed: DiscoFeed,
  cwd = process.cwd(),
) {
  const entriesPath = resolveApprovedEntriesPath(config, cwd);
  const entriesYamlPath = resolveApprovedEntriesYamlPath(config, cwd);
  const feedPath = resolveConfiguredOutputPath(config, cwd);
  const parentDirectories = new Set(
    [entriesPath, entriesYamlPath, feedPath].map((filePath) =>
      path.dirname(filePath),
    ),
  );

  await Promise.all(
    [...parentDirectories].map((directory) =>
      mkdir(directory, { recursive: true }),
    ),
  );

  await Promise.all([
    writeJson(entriesPath, document),
    writeFile(entriesYamlPath, `${toYaml(document)}\n`),
    writeJson(feedPath, feed),
  ]);

  return [entriesPath, entriesYamlPath, feedPath];
}

export async function writeProjectSettingsArtifact(
  config: DiscoConfig,
  document: DiscoProjectSettingsDocument,
  cwd = process.cwd(),
) {
  const settingsPath = resolveProjectSettingsPath(config, cwd);
  await writeJson(settingsPath, document);
  return settingsPath;
}

export function readApprovedEntriesDocument(
  config: DiscoConfig,
  feed: DiscoFeed,
  cwd = process.cwd(),
) {
  const entriesPath = resolveApprovedEntriesPath(config, cwd);

  return readFile(entriesPath, 'utf8')
    .then((raw) => JSON.parse(raw) as ApprovedEntriesDocument)
    .catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }

      return createApprovedEntriesDocument(feed);
    });
}

export function readProjectSettingsDocument(
  config: DiscoConfig,
  cwd = process.cwd(),
) {
  const settingsPath = resolveProjectSettingsPath(config, cwd);

  return readFile(settingsPath, 'utf8')
    .then((raw) => JSON.parse(raw) as DiscoProjectSettingsDocument)
    .catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }

      return null;
    });
}

export function ensureCleanWriteback(repoPath: string, managedPaths: string[]) {
  const result = spawnSync('git', ['status', '--porcelain'], {
    cwd: repoPath,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || 'Unable to inspect git status.');
  }

  const dirty = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.slice(3));

  const managedRelativePaths = managedPaths.map((managedPath) =>
    normalizeGitPath(path.relative(repoPath, managedPath)),
  );
  const unrelated = dirty.filter(
    (entryPath) => !isManagedDirtyPath(entryPath, managedRelativePaths),
  );

  if (unrelated.length > 0) {
    throw new Error(
      `Writeback refused because the working tree has unrelated changes: ${unrelated.join(', ')}`,
    );
  }
}

function isManagedDirtyPath(entryPath: string, managedRelativePaths: string[]) {
  const normalizedEntryPath = normalizeGitPath(entryPath);

  return managedRelativePaths.some((managedRelativePath) => {
    if (normalizedEntryPath === managedRelativePath) {
      return true;
    }

    if (!normalizedEntryPath.endsWith('/')) {
      return false;
    }

    return managedRelativePath.startsWith(normalizedEntryPath);
  });
}

export function commitWriteback(
  config: DiscoConfig,
  repoPath: string,
  writtenPaths: string[],
  publishedAt: string,
  commitMessage = 'Publish Disco changelog updates',
) {
  const branch = config.review?.writebackBranch ?? 'disco/published-changelog';
  const strategy = config.review?.writebackStrategy ?? 'commit';
  const branchUrl = buildBranchUrl(config, branch);
  const relativePaths = writtenPaths.map((entryPath) =>
    path.relative(repoPath, entryPath),
  );
  runGit(repoPath, ['add', ...relativePaths]);

  const diffResult = spawnSync('git', ['diff', '--cached', '--quiet'], {
    cwd: repoPath,
    encoding: 'utf8',
  });

  if (diffResult.status === 0) {
    return {
      strategy,
      branch,
      branchUrl,
      writtenPaths,
      publishedAt,
    } satisfies WritebackResult;
  }

  runGit(repoPath, ['commit', '-m', commitMessage]);
  const sha = runGit(repoPath, ['rev-parse', 'HEAD']).trim();

  return {
    strategy,
    branch,
    branchUrl,
    commitSha: sha,
    commitUrl: buildCommitUrl(config, sha),
    writtenPaths,
    publishedAt,
  } satisfies WritebackResult;
}

export function ensureWritebackBranch(config: DiscoConfig, repoPath: string) {
  const branch = config.review?.writebackBranch ?? 'disco/published-changelog';
  ensureBranch(repoPath, branch);
  return branch;
}

async function writeJson(filePath: string, payload: unknown) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(payload, null, 2));
}

function ensureBranch(repoPath: string, branch: string) {
  const existing = spawnSync('git', ['rev-parse', '--verify', branch], {
    cwd: repoPath,
    encoding: 'utf8',
  });

  if (existing.status === 0) {
    runGit(repoPath, ['switch', branch]);
    return;
  }

  runGit(repoPath, ['switch', '-c', branch]);
}

function runGit(repoPath: string, args: string[]) {
  const result = spawnSync('git', args, {
    cwd: repoPath,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || `git ${args.join(' ')} failed`);
  }

  return result.stdout;
}

function normalizeGitPath(entryPath: string) {
  return entryPath.replace(/\\/g, '/');
}

function buildBranchUrl(config: DiscoConfig, branch: string) {
  const repositoryUrl = normalizeRepositoryUrl(config.repo?.repositoryUrl);
  if (!repositoryUrl) {
    return undefined;
  }

  switch (config.repo?.provider ?? detectRepoProviderFromUrl(repositoryUrl)) {
    case 'github':
      return `${repositoryUrl}/tree/${encodeURIComponent(branch)}`;
    case 'gitlab':
      return `${repositoryUrl}/-/tree/${encodeURIComponent(branch)}`;
    default:
      return undefined;
  }
}

function buildCommitUrl(config: DiscoConfig, sha: string) {
  const repositoryUrl = normalizeRepositoryUrl(config.repo?.repositoryUrl);
  if (!repositoryUrl) {
    return undefined;
  }

  switch (config.repo?.provider ?? detectRepoProviderFromUrl(repositoryUrl)) {
    case 'github':
    case 'gitlab':
      return `${repositoryUrl}/commit/${sha}`;
    default:
      return undefined;
  }
}

function normalizeRepositoryUrl(repositoryUrl?: string) {
  return repositoryUrl?.replace(/\.git$/, '');
}

function normalizeUrl(value: string) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function toYaml(value: unknown, indent = 0): string {
  const spacing = '  '.repeat(indent);

  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (isPrimitive(entry)) {
          return `${spacing}- ${formatPrimitive(entry)}`;
        }

        const nested = toYaml(entry, indent + 1);
        return `${spacing}-\n${nested}`;
      })
      .join('\n');
  }

  if (value && typeof value === 'object') {
    return Object.entries(value)
      .map(([key, entryValue]) => {
        if (entryValue === undefined) {
          return null;
        }

        if (isPrimitive(entryValue)) {
          return `${spacing}${key}: ${formatPrimitive(entryValue)}`;
        }

        const nested = toYaml(entryValue, indent + 1);
        return `${spacing}${key}:\n${nested}`;
      })
      .filter(Boolean)
      .join('\n');
  }

  return `${spacing}${formatPrimitive(value)}`;
}

function isPrimitive(value: unknown) {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function formatPrimitive(value: unknown) {
  if (value === null) {
    return 'null';
  }

  if (typeof value === 'string') {
    return JSON.stringify(value);
  }

  return String(value);
}

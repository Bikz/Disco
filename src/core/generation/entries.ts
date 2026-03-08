import type { DiscoEntry } from '../types';
import { formatThemeTitle } from './grouping';
import { rewriteCommitNarrative } from './narrative';
import { buildWeeklySummary } from './summaries';
import { inferKind, inferThemes } from './themes';
import type { GenerationContext, GitCommit } from './types';

export function buildDeployEntry(
  commit: GitCommit,
  context: GenerationContext,
): DiscoEntry {
  const narrative = rewriteCommitNarrative(commit);
  const themes = inferThemes([commit]);

  return {
    id: commit.hash,
    title: narrative.title,
    summary: narrative.summary,
    shippedAt: commit.committedAt,
    kind: inferKind(commit),
    themes,
    highlights: narrative.highlights,
    deploy: inferDeployMetadata(commit, context),
    links: inferEntryLinks(commit, context),
    sources: context.includeSources ? [buildSourceCommit(commit)] : [],
  };
}

export function buildWeeklyEntry(
  groupKey: string,
  commits: GitCommit[],
  index: number,
  context: GenerationContext,
): DiscoEntry {
  const ordered = [...commits].sort((a, b) =>
    a.committedAt < b.committedAt ? 1 : -1,
  );
  const shippedAt = ordered[0]?.committedAt ?? new Date().toISOString();
  const themes = inferThemes(ordered);
  const leadCommits = ordered.slice(0, 3);
  const featCount = ordered.filter((commit) => commit.type === 'feat').length;
  const fixCount = ordered.filter((commit) => commit.type === 'fix').length;

  return {
    id: `${groupKey}-${slugify(themes.join('-') || `update-${index + 1}`)}`,
    title:
      featCount > fixCount
        ? `${formatThemeTitle(themes)} shipped forward`
        : `${formatThemeTitle(themes)} kept getting sharper`,
    summary: buildWeeklySummary(themes, ordered),
    shippedAt,
    kind: featCount > fixCount ? 'New' : 'Improvement',
    themes,
    highlights: leadCommits.map((commit) => {
      const narrative = rewriteCommitNarrative(commit);
      return {
        headline: narrative.title,
        detail: narrative.summary,
      };
    }),
    sources: context.includeSources ? leadCommits.map(buildSourceCommit) : [],
    deploy: inferDeployMetadata(ordered[0], context),
    links: inferEntryLinks(ordered[0], context),
  };
}

function buildSourceCommit(commit: GitCommit) {
  return {
    hash: commit.hash,
    subject: commit.subject,
    committedAt: commit.committedAt,
    type: commit.type,
    scope: commit.scope,
  };
}

function inferDeployMetadata(
  commit: GitCommit | undefined,
  context: GenerationContext,
) {
  if (!commit) {
    return undefined;
  }

  return {
    provider: context.deployProvider,
    environment: context.deployEnvironment,
    commitHash: commit.hash,
    deployedAt: commit.committedAt,
    inferred: context.deployInferred,
  };
}

function inferEntryLinks(
  commit: GitCommit | undefined,
  context: GenerationContext,
) {
  if (!commit) {
    return undefined;
  }

  return {
    siteUrl: context.siteUrl,
    commitUrl: context.repositoryUrl
      ? `${context.repositoryUrl}/commit/${commit.hash}`
      : undefined,
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

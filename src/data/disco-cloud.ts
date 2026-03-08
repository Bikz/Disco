import { createCloudProject } from '../core/cloud';
import type { CloudProject, DiscoFeed } from '../core/types';
import rawFeed from './generated-updates.json';

export const discoFeed = normalizeFeed(rawFeed);
export const discoCloudProject: CloudProject = createCloudProject(discoFeed);

function normalizeFeed(value: unknown): DiscoFeed {
  const legacy = value as {
    product?: {
      name?: string;
      targetRepo?: string;
      generatedAt?: string;
    };
    overview?: DiscoFeed['overview'];
    entries?: DiscoFeed['entries'];
  };

  if ((value as DiscoFeed).project) {
    return value as DiscoFeed;
  }

  const generatedAt = legacy.product?.generatedAt ?? new Date().toISOString();
  return {
    project: {
      name: legacy.product?.name ?? 'Disco Demo',
      slug: slugify(legacy.product?.name ?? 'Disco Demo'),
      targetRepo: legacy.product?.targetRepo ?? '.',
      generatedAt,
      publishedAt: generatedAt,
      sourceOfTruth: 'git',
      reviewMode: 'app-writeback',
    },
    overview: {
      entries: legacy.overview?.entries ?? legacy.entries?.length ?? 0,
      commitsConsidered:
        legacy.overview?.commitsConsidered ?? legacy.entries?.length ?? 0,
      customerVisibleCommits:
        legacy.overview?.customerVisibleCommits ?? legacy.entries?.length ?? 0,
      shippingIntensity: legacy.overview?.shippingIntensity ?? 'steady',
      mode: legacy.overview?.mode ?? 'deploy',
      shippedAccuracy: 'git-inferred',
    },
    entries: (legacy.entries ?? []).map((entry) => ({
      ...entry,
      links: entry.links ?? {},
    })),
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

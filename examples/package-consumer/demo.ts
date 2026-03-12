import {
  buildWidgetSurfaceModel,
  bundleCommits,
  getVisibilityRules,
  isCustomerVisible,
} from '@disco/core';
import type {
  DiscoConfig,
  DiscoFeed,
  RepoCommitRecord,
} from '@disco/core/types';

const config = {
  productName: 'Example App',
  repoPath: '../example-app',
  siteUrl: 'https://example.app/changelog',
  includeSources: true,
  bundling: {
    mode: 'deploy',
    maxEntries: 8,
  },
  repo: {
    repositoryUrl: 'https://github.com/acme/example-app',
  },
  filters: {
    customerPathHints: ['apps/web', 'packages/ui', 'apps/mobile'],
    internalPathHints: ['infra/', 'scripts/', '.github/'],
    userFacingRefactorHints: ['checkout', 'billing', 'mobile nav'],
  },
} satisfies DiscoConfig;

const commits: RepoCommitRecord[] = [
  {
    hash: 'a1b2c3d4e5f6g7h8',
    subject: 'feat(web): add self-serve billing portal',
    body: '',
    author: 'Avery',
    committedAt: '2026-03-10T14:30:00.000Z',
    files: ['apps/web/app/settings/billing/page.tsx'],
    type: 'feat',
    scope: 'web',
  },
  {
    hash: 'b2c3d4e5f6g7h8i9',
    subject: 'fix(mobile): reduce checkout form errors on saved cards',
    body: '',
    author: 'Jules',
    committedAt: '2026-03-10T13:15:00.000Z',
    files: ['apps/mobile/src/screens/checkout.tsx'],
    type: 'fix',
    scope: 'mobile',
  },
  {
    hash: 'c3d4e5f6g7h8i9j0',
    subject: 'chore(ci): tighten release pipeline',
    body: '',
    author: 'Riley',
    committedAt: '2026-03-10T12:00:00.000Z',
    files: ['.github/workflows/release.yml'],
    type: 'chore',
    scope: 'ci',
  },
  {
    hash: 'd4e5f6g7h8i9j0k1',
    subject: 'refactor(web): simplify checkout totals rendering',
    body: '',
    author: 'Kai',
    committedAt: '2026-03-09T18:00:00.000Z',
    files: ['apps/web/components/checkout/totals.tsx'],
    type: 'refactor',
    scope: 'web',
  },
];

const rules = getVisibilityRules(config);
const visibleCommits = commits.filter((commit) =>
  isCustomerVisible(commit, rules),
);
const entries = bundleCommits(visibleCommits, config);

const feed: DiscoFeed = {
  project: {
    name: config.productName,
    slug: 'example-app',
    targetRepo: config.repoPath,
    generatedAt: '2026-03-12T12:00:00.000Z',
    siteUrl: config.siteUrl,
    sourceOfTruth: 'git',
    reviewMode: 'app-writeback',
  },
  overview: {
    entries: entries.length,
    commitsConsidered: commits.length,
    customerVisibleCommits: visibleCommits.length,
    shippingIntensity: entries.length > 2 ? 'active' : 'steady',
    mode: config.bundling?.mode,
    shippedAccuracy: 'git-inferred',
  },
  entries,
};

const widget = buildWidgetSurfaceModel(feed);

console.log(
  JSON.stringify(
    {
      visibleCommits: visibleCommits.map((commit) => commit.subject),
      firstEntry: entries[0],
      widget,
    },
    null,
    2,
  ),
);

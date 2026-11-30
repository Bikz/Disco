import assert from 'node:assert/strict';
import test from 'node:test';
import * as runtimeApi from './index';
import * as nodeApi from './node';

const STABLE_RUNTIME_EXPORTS = [
  'attachPullRequestLinks',
  'buildDiscordWebhookBody',
  'buildPullRequestUrl',
  'buildSlackWebhookBody',
  'buildWebhookLines',
  'buildWidgetSurfaceModel',
  'bundleCommits',
  'bundleEvidence',
  'collectChangelogEvidence',
  'deployProviderCatalog',
  'detectDeployProviderFromUrl',
  'detectRepoProviderFromUrl',
  'generateChangelogEntriesFromEvidence',
  'getDayKey',
  'getGeneratedChangelogEntryJsonSchema',
  'getVisibilityRules',
  'inferShippingIntensity',
  'isCustomerVisible',
  'mapCategoryToKeepAChangelogSection',
  'mapCommitTypeToChangelogCategory',
  'parseConventionalCommit',
  'repoProviderCatalog',
  'resolveWebhookFormat',
  'rewriteChangelogEntriesWithAI',
  'validateConventionalCommit',
  'validateGeneratedChangelogEntry',
];

const STABLE_NODE_EXPORTS = [
  'DEFAULT_CONFIG',
  'buildExampleConfig',
  'buildFeedFromApprovedEntries',
  'collectCommits',
  'collectCommitsInWindow',
  'createApprovedEntriesDocument',
  'createStarterProject',
  'deliverWebhook',
  'enrichWithAI',
  'generateDiscoFeed',
  'getStarterTemplate',
  'listStarterTemplates',
  'loadDiscoConfig',
  'mergeApprovedEntries',
  'mergeConfig',
  'readApprovedEntriesDocument',
  'resolveApprovedEntriesPath',
  'resolveApprovedEntriesYamlPath',
  'resolveConfiguredOutputPath',
  'resolveProjectSettingsPath',
  'serializeApprovedEntriesYaml',
  'toApprovedEntry',
  'validateDiscoConfig',
  'writeApprovedArtifacts',
];

test('@disco/core exposes only the documented runtime-safe contract', () => {
  assert.deepEqual(Object.keys(runtimeApi).sort(), STABLE_RUNTIME_EXPORTS);
});

test('@disco/core/node exposes only the documented Node/server contract', () => {
  assert.deepEqual(Object.keys(nodeApi).sort(), STABLE_NODE_EXPORTS);
});

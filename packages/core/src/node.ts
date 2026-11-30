export {
  buildExampleConfig,
  DEFAULT_CONFIG,
  loadDiscoConfig,
  mergeConfig,
  resolveApprovedEntriesPath,
  resolveApprovedEntriesYamlPath,
  resolveConfiguredOutputPath,
  resolveProjectSettingsPath,
  validateDiscoConfig,
} from './config';
export { enrichWithAI } from './enrichment';
export { collectCommits, collectCommitsInWindow } from './ingestion';
export { deliverWebhook } from './publish';
export type {
  CreateStarterProjectOptions,
  CreateStarterProjectResult,
  StarterTemplate,
  StarterTemplateFile,
  StarterTemplateKey,
  StarterTemplateOptions,
  StarterTemplateSummary,
} from './scaffold';
export {
  createStarterProject,
  getStarterTemplate,
  listStarterTemplates,
} from './scaffold';
export type { GenerateDiscoFeedOptions, GenerateDiscoFeedResult } from './sdk';
export { generateDiscoFeed } from './sdk';
export {
  buildFeedFromApprovedEntries,
  createApprovedEntriesDocument,
  mergeApprovedEntries,
  readApprovedEntriesDocument,
  serializeApprovedEntriesYaml,
  toApprovedEntry,
  writeApprovedArtifacts,
} from './writeback';

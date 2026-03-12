import type {
  DeployProviderKind,
  DiscoConfig,
  DiscoHighlight,
  RepoCommitRecord,
} from '../types';

export type GitCommit = RepoCommitRecord;

export interface NarrativeDraft {
  title: string;
  changeSentence: string;
  impactSentence?: string;
  highlights?: DiscoHighlight[];
}

export interface BundledCommitGroup {
  key: string;
  commits: GitCommit[];
  index: number;
}

export interface GenerationContext {
  mode: 'deploy' | 'weekly';
  maxEntries: number;
  includeSources: boolean;
  siteUrl?: string;
  repositoryUrl?: string;
  deployProvider: DeployProviderKind;
  deployEnvironment: string;
  deployInferred: boolean;
}

export function createGenerationContext(
  config: DiscoConfig,
): GenerationContext {
  return {
    mode: config.bundling?.mode ?? 'deploy',
    maxEntries: config.bundling?.maxEntries ?? 36,
    includeSources: config.includeSources !== false,
    siteUrl: config.siteUrl,
    repositoryUrl: config.repo?.repositoryUrl?.replace(/\.git$/, ''),
    deployProvider: config.deploy?.provider ?? 'none',
    deployEnvironment: config.deploy?.environment ?? 'production',
    deployInferred:
      config.deploy?.mode === 'git-only' || config.deploy?.provider === 'none',
  };
}

import path from 'node:path';
import {
  approveDraft,
  type CloudSnapshot,
  createCloudSnapshot,
} from './cloud-store';
import {
  resolveApprovedEntriesPath,
  resolveApprovedEntriesYamlPath,
  resolveConfiguredOutputPath,
  resolveProjectSettingsPath,
} from './config';
import { commitGitHubWriteback } from './server-github-writeback';
import type { CloudState, DiscoConfig } from './types';
import {
  buildFeedFromApprovedEntries,
  commitWriteback,
  createProjectSettingsDocument,
  ensureCleanWriteback,
  ensureWritebackBranch,
  mergeApprovedEntries,
  readApprovedEntriesDocument,
  serializeApprovedEntriesYaml,
  toApprovedEntry,
  writeApprovedArtifacts,
  writeProjectSettingsArtifact,
} from './writeback';

export interface PublishApprovedDraftResult {
  state: CloudState;
  snapshot: CloudSnapshot;
}

export async function publishApprovedDraft(
  state: CloudState,
  config: DiscoConfig,
  draftId: string,
  repoRoot = process.cwd(),
  publishedAt = new Date().toISOString(),
  execution: {
    githubToken?: string;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<PublishApprovedDraftResult> {
  const draft = state.project.drafts.find(
    (candidate) => candidate.id === draftId,
  );
  if (!draft) {
    throw new Error(`Draft ${draftId} not found.`);
  }

  const managedPaths = [
    resolveConfiguredOutputPath(config, repoRoot),
    resolveApprovedEntriesPath(config, repoRoot),
    resolveApprovedEntriesYamlPath(config, repoRoot),
    resolveProjectSettingsPath(config, repoRoot),
  ];
  const writebackStrategy = config.review?.writebackStrategy ?? 'commit';
  const useGitHubWriteback =
    state.project.repository.provider === 'github' &&
    Boolean(execution.githubToken);

  if (!useGitHubWriteback) {
    ensureCleanWriteback(repoRoot, managedPaths);
    ensureWritebackBranch(config, repoRoot);
  }

  const approvedEntries = draft.entries.map((entry) =>
    toApprovedEntry(state.feed, draftId, entry, publishedAt),
  );
  const currentDocument = useGitHubWriteback
    ? state.approvedEntries
    : await readApprovedEntriesDocument(config, state.feed, repoRoot);
  const nextDocument = mergeApprovedEntries(currentDocument, approvedEntries);
  const nextFeed = buildFeedFromApprovedEntries(nextDocument, state.feed);
  const settingsDocument = createProjectSettingsDocument(
    nextFeed,
    state.project,
    publishedAt,
  );
  const artifactFiles = [
    {
      path: path.relative(
        repoRoot,
        resolveApprovedEntriesPath(config, repoRoot),
      ),
      content: JSON.stringify(nextDocument, null, 2),
    },
    {
      path: path.relative(
        repoRoot,
        resolveApprovedEntriesYamlPath(config, repoRoot),
      ),
      content: `${serializeApprovedEntriesYaml(nextDocument)}\n`,
    },
    {
      path: path.relative(
        repoRoot,
        resolveConfiguredOutputPath(config, repoRoot),
      ),
      content: JSON.stringify(nextFeed, null, 2),
    },
    {
      path: path.relative(
        repoRoot,
        resolveProjectSettingsPath(config, repoRoot),
      ),
      content: JSON.stringify(settingsDocument, null, 2),
    },
  ];
  const writtenPaths = useGitHubWriteback
    ? artifactFiles.map((file) => file.path)
    : [
        ...(await writeApprovedArtifacts(
          config,
          nextDocument,
          nextFeed,
          repoRoot,
        )),
        await writeProjectSettingsArtifact(config, settingsDocument, repoRoot),
      ];
  const writeback = useGitHubWriteback
    ? await commitGitHubWriteback({
        repository: {
          owner: state.project.repository.owner,
          name: state.project.repository.name,
          baseBranch: state.project.repository.branch,
          branch: config.review?.writebackBranch ?? 'disco/published-changelog',
          repositoryUrl: config.repo?.repositoryUrl,
        },
        files: artifactFiles,
        publishedAt,
        token: execution.githubToken as string,
        fetchImpl: execution.fetchImpl,
        strategy: writebackStrategy,
      })
    : commitWriteback(config, repoRoot, writtenPaths, publishedAt);

  const nextState = {
    ...approveDraft(
      {
        ...state,
        feed: nextFeed,
        approvedEntries: nextDocument,
      },
      draftId,
      state.viewer.user.name,
    ),
    feed: {
      ...nextFeed,
      project: {
        ...nextFeed.project,
        publishedAt,
      },
    },
    approvedEntries: nextDocument,
    lastWriteback: writeback,
    metadata: {
      ...state.metadata,
      lastPublishAt: publishedAt,
    },
  } satisfies CloudState;

  return {
    state: nextState,
    snapshot: createCloudSnapshot(nextState),
  };
}

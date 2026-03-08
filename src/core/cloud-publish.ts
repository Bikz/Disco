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
import type { CloudState, DiscoConfig } from './types';
import {
  buildFeedFromApprovedEntries,
  commitWriteback,
  createProjectSettingsDocument,
  ensureCleanWriteback,
  ensureWritebackBranch,
  mergeApprovedEntries,
  readApprovedEntriesDocument,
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
  ensureCleanWriteback(repoRoot, managedPaths);
  ensureWritebackBranch(config, repoRoot);

  const approvedEntries = draft.entries.map((entry) =>
    toApprovedEntry(state.feed, draftId, entry, publishedAt),
  );
  const currentDocument = await readApprovedEntriesDocument(
    config,
    state.feed,
    repoRoot,
  );
  const nextDocument = mergeApprovedEntries(currentDocument, approvedEntries);
  const nextFeed = buildFeedFromApprovedEntries(nextDocument, state.feed);
  const settingsDocument = createProjectSettingsDocument(
    nextFeed,
    state.project,
    publishedAt,
  );
  const writtenPaths = await writeApprovedArtifacts(
    config,
    nextDocument,
    nextFeed,
    repoRoot,
  );
  writtenPaths.push(
    await writeProjectSettingsArtifact(config, settingsDocument, repoRoot),
  );
  const writeback = commitWriteback(
    config,
    repoRoot,
    writtenPaths,
    publishedAt,
  );

  const nextState = {
    ...approveDraft(
      {
        ...state,
        feed: nextFeed,
        approvedEntries: nextDocument,
      },
      draftId,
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

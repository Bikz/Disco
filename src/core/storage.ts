import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { createCloudProject, createCloudViewerContext } from './cloud';
import { createApprovedEntriesDocument, createCloudState } from './cloud-state';
import type {
  CloudState,
  DiscoConfig,
  DiscoFeed,
  DiscoProjectSettingsDocument,
} from './types';
import {
  applyProjectSettingsDocument,
  readProjectSettingsDocument,
} from './writeback';

const DEFAULT_STATE_PATH = path.join('.disco', 'cloud-state.json');

export async function loadCloudState(
  seedFeed: DiscoFeed,
  cwd = process.cwd(),
  config?: DiscoConfig,
): Promise<CloudState> {
  const statePath = resolveCloudStatePath(cwd);
  const projectSettings = await readProjectSettingsDocument(
    config ?? {
      productName: seedFeed.project.name,
      repoPath: seedFeed.project.targetRepo,
    },
    cwd,
  );

  try {
    const raw = await readFile(statePath, 'utf8');
    return normalizeCloudState(
      JSON.parse(raw) as Partial<CloudState>,
      seedFeed,
      config,
      projectSettings,
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return createCloudState(
        seedFeed,
        applyProjectSettingsDocument(
          createCloudProject(seedFeed, undefined, config),
          projectSettings,
        ),
        createApprovedEntriesDocument(seedFeed),
      );
    }

    if (error instanceof SyntaxError) {
      throw new Error(
        `Failed to parse Disco Cloud state from ${statePath}. Delete the file or repair its JSON.`,
      );
    }

    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new Error(
        `Failed to load Disco Cloud state from ${statePath}: ${(error as Error).message}`,
      );
    }
  }

  return createCloudState(
    seedFeed,
    applyProjectSettingsDocument(
      createCloudProject(seedFeed, undefined, config),
      projectSettings,
    ),
    createApprovedEntriesDocument(seedFeed),
  );
}

export async function persistCloudState(
  state: CloudState,
  cwd = process.cwd(),
) {
  const statePath = resolveCloudStatePath(cwd);
  await mkdir(path.dirname(statePath), { recursive: true });
  await writeFile(statePath, JSON.stringify(state, null, 2));
  return statePath;
}

export function resolveCloudStatePath(cwd = process.cwd()) {
  return path.resolve(cwd, DEFAULT_STATE_PATH);
}

function normalizeCloudState(
  state: Partial<CloudState>,
  seedFeed: DiscoFeed,
  config?: DiscoConfig,
  projectSettings: DiscoProjectSettingsDocument | null = null,
): CloudState {
  return {
    feed: state.feed ?? seedFeed,
    project: applyProjectSettingsDocument(
      createCloudProject(seedFeed, state.project, config),
      projectSettings,
    ),
    viewer: createCloudViewerContext(
      applyProjectSettingsDocument(
        createCloudProject(seedFeed, state.project, config),
        projectSettings,
      ),
      state.viewer,
    ),
    approvedEntries:
      state.approvedEntries ??
      createApprovedEntriesDocument(state.feed ?? seedFeed),
    webhookDeliveries: state.webhookDeliveries ?? [],
    jobs: state.jobs ?? [],
    analyticsEvents: state.analyticsEvents ?? [],
    lastWriteback: state.lastWriteback,
    metadata: {
      stateVersion: 1,
      lastPublishAt:
        state.metadata?.lastPublishAt ??
        state.feed?.project.publishedAt ??
        seedFeed.project.publishedAt,
      lastGitHubSyncAt: state.metadata?.lastGitHubSyncAt,
      lastGitHubSyncHeadSha: state.metadata?.lastGitHubSyncHeadSha,
    },
  };
}

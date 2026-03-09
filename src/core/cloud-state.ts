import {
  createCloudViewerContext,
  syncWorkspaceMembersWithViewer,
} from './cloud';
import type {
  ApprovedEntriesDocument,
  CloudProject,
  CloudState,
  DiscoFeed,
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
  const viewer = createCloudViewerContext(project);
  return {
    feed,
    project: {
      ...project,
      workspaceMembers: syncWorkspaceMembersWithViewer(
        project.workspaceMembers,
        viewer,
      ),
    },
    viewer,
    approvedEntries,
    webhookDeliveries: [],
    jobs: [],
    analyticsEvents: [],
    metadata: {
      stateVersion: 1,
      lastPublishAt: feed.project.publishedAt,
      lastGitHubSyncAt: undefined,
      lastGitHubSyncHeadSha: undefined,
    },
  };
}

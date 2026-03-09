import { createCloudViewerContext } from './cloud';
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
  return {
    feed,
    project,
    viewer: createCloudViewerContext(project),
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

import type { ApprovedEntriesDocument, DiscoFeed } from './types';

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

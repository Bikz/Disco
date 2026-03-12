import type { CloudSnapshot } from '../core/cloud-store';
import { buildFeedFromApprovedEntries } from '../core/writeback';

export function buildPublishedFeed(snapshot: CloudSnapshot) {
  return buildFeedFromApprovedEntries(snapshot.approvedEntries, snapshot.feed);
}

export function resolveScopedProjectAccess(
  session: {
    workspaceSlug: string;
    projectSlug?: string;
  },
  workspaceSlug?: string,
  projectSlug?: string,
) {
  const resolvedWorkspaceSlug = workspaceSlug ?? session.workspaceSlug;
  if (resolvedWorkspaceSlug !== session.workspaceSlug) {
    throw new Error('This Disco session cannot access that workspace.');
  }

  return {
    workspaceSlug: resolvedWorkspaceSlug,
    projectSlug: projectSlug ?? session.projectSlug,
  };
}

export function hasValidInternalWorkerSecret(
  request: Request,
  expectedSecret: string,
) {
  const provided =
    request.headers.get('x-disco-internal-secret') ??
    request.headers.get('authorization')?.replace(/^Bearer\s+/iu, '');
  return Boolean(provided && provided === expectedSecret);
}

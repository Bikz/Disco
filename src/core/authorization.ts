import type { CloudRole } from './types';

const roleRank: Record<CloudRole, number> = {
  viewer: 0,
  editor: 1,
  publisher: 2,
  admin: 3,
};

export type CloudCapability =
  | 'project.identity'
  | 'project.settings'
  | 'project.setup'
  | 'project.sync'
  | 'project.deploy'
  | 'draft.generate'
  | 'draft.edit'
  | 'draft.assign'
  | 'draft.review'
  | 'draft.publish'
  | 'channel.publish'
  | 'subscriber.manage';

const capabilityMinimumRole: Record<CloudCapability, CloudRole> = {
  'project.identity': 'admin',
  'project.settings': 'publisher',
  'project.setup': 'publisher',
  'project.sync': 'editor',
  'project.deploy': 'publisher',
  'draft.generate': 'editor',
  'draft.edit': 'editor',
  'draft.assign': 'publisher',
  'draft.review': 'editor',
  'draft.publish': 'publisher',
  'channel.publish': 'publisher',
  'subscriber.manage': 'publisher',
};

const capabilityLabels: Record<CloudCapability, string> = {
  'project.identity': 'manage project identity',
  'project.settings': 'manage hosted settings',
  'project.setup': 'configure project setup',
  'project.sync': 'sync project state',
  'project.deploy': 'ingest deploy events',
  'draft.generate': 'generate drafts',
  'draft.edit': 'edit drafts',
  'draft.assign': 'assign reviewers',
  'draft.review': 'review drafts',
  'draft.publish': 'publish drafts',
  'channel.publish': 'publish channels',
  'subscriber.manage': 'manage subscribers',
};

export function canPerform(role: CloudRole, capability: CloudCapability) {
  return roleRank[role] >= roleRank[capabilityMinimumRole[capability]];
}

export function assertCanPerform(role: CloudRole, capability: CloudCapability) {
  if (canPerform(role, capability)) {
    return;
  }

  throw new Error(
    `${capitalizeRole(role)}s cannot ${capabilityLabels[capability]}.`,
  );
}

function capitalizeRole(role: CloudRole) {
  return `${role.slice(0, 1).toUpperCase()}${role.slice(1)}`;
}

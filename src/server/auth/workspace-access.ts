import { canClaimWorkspaceOwnership } from '../../core/cloud-auth';

export function canAutoGrantHostedWorkspaceAccess(input: {
  ownerAuthSubject?: string;
  ownerEmail?: string;
  requesterEmail: string;
}) {
  const requesterEmail = normalizeEmail(input.requesterEmail);
  const ownerEmail = normalizeEmail(input.ownerEmail);

  if (!input.ownerAuthSubject && !ownerEmail) {
    return false;
  }

  if (!canClaimWorkspaceOwnership(input.ownerAuthSubject)) {
    return false;
  }

  return !ownerEmail || ownerEmail === requesterEmail;
}

function normalizeEmail(email?: string | null) {
  return typeof email === 'string' ? email.trim().toLowerCase() : undefined;
}

import type {
  CloudAuthMode,
  CloudAuthSnapshot,
  CloudAuthStrategy,
  CloudViewerContext,
  DiscoAuthSession,
} from './types';

const fallbackAuthPrefixes = ['demo:', 'local:'];

export function isFallbackAuthSubject(authSubject?: string) {
  return (
    typeof authSubject !== 'string' ||
    authSubject.length === 0 ||
    fallbackAuthPrefixes.some((prefix) => authSubject.startsWith(prefix))
  );
}

export function canClaimWorkspaceOwnership(ownerAuthSubject?: string) {
  return isFallbackAuthSubject(ownerAuthSubject);
}

export function createCloudAuthSnapshot(
  strategy: CloudAuthStrategy,
  status: CloudAuthSnapshot['status'],
  viewerSource: CloudAuthSnapshot['viewerSource'],
  subject?: string,
): CloudAuthSnapshot {
  return {
    strategy,
    status,
    viewerSource,
    subject,
  };
}

export function buildDiscoAuthSession(
  viewer: CloudViewerContext,
  auth: CloudAuthSnapshot,
  fallbackSession: DiscoAuthSession,
): DiscoAuthSession {
  if (auth.strategy === 'convex' && auth.status === 'authenticated') {
    if (
      auth.viewerSource === 'hosted' &&
      !isFallbackAuthSubject(viewer.user.authSubject)
    ) {
      return {
        status: 'signed-in',
        mode: 'hosted',
        role: viewer.membership.role,
        user: {
          name: viewer.user.name,
          email: viewer.user.email,
          imageUrl: viewer.user.imageUrl,
          authSubject: viewer.user.authSubject,
        },
      };
    }

    return {
      status: 'signed-out',
      mode: 'hosted',
    };
  }

  return fallbackSession;
}

export function describeAuthMode(session: DiscoAuthSession): CloudAuthMode {
  return session.mode === 'hosted' ? 'hosted' : 'demo';
}

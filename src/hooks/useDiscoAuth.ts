import { useEffect, useMemo, useState } from 'react';
import { buildDiscoAuthSession } from '../core/cloud-auth';
import type { DiscoCloudRuntime } from '../core/convex-runtime';
import type {
  CloudAuthSnapshot,
  CloudRole,
  CloudViewerContext,
  CloudViewerSessionUpdate,
  DiscoAuthSession,
} from '../lib/types';

const AUTH_STORAGE_KEY = 'disco-cloud-auth-session';

interface UseDiscoAuthOptions {
  auth: CloudAuthSnapshot;
  runtime: DiscoCloudRuntime;
  viewer: CloudViewerContext;
  updateViewerSession: (payload: CloudViewerSessionUpdate) => Promise<void>;
}

export function useDiscoAuth(options: UseDiscoAuthOptions) {
  const [demoSession, setDemoSession] = useState<DiscoAuthSession>(() =>
    readStoredSession(),
  );
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string>();
  const viewer = options.viewer;
  const updateViewerSession = options.updateViewerSession;
  const session = useMemo(
    () => buildDiscoAuthSession(viewer, options.auth, demoSession),
    [demoSession, options.auth, viewer],
  );
  const hostedAuthRequired = options.runtime.authMode === 'hosted-required';
  const hostedSignInUrl = options.runtime.signInUrl;
  const hostedSignOutUrl = options.runtime.signOutUrl;

  const requiresSignIn = hostedAuthRequired
    ? session.status !== 'signed-in' || session.mode !== 'hosted'
    : session.status !== 'signed-in';
  const runtimeLabel = useMemo(
    () =>
      options.runtime.mode === 'convex-ready'
        ? 'Convex Cloud'
        : 'Local Disco demo',
    [options.runtime.mode],
  );

  useEffect(() => {
    writeStoredSession(demoSession);
  }, [demoSession]);

  useEffect(() => {
    if (session.status !== 'signed-in') {
      return;
    }

    if (!hasViewerSessionMismatch(viewer, session)) {
      return;
    }

    let cancelled = false;
    setSyncing(true);
    setError(undefined);

    void updateViewerSession({
      name: session.user?.name,
      email: session.user?.email,
      imageUrl: session.user?.imageUrl,
      authSubject: session.user?.authSubject,
      role: session.role,
    })
      .catch((syncError: unknown) => {
        if (!cancelled) {
          setError(
            syncError instanceof Error
              ? syncError.message
              : 'Unable to sync your Disco session right now.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSyncing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session, updateViewerSession, viewer]);

  return {
    session,
    syncing,
    error,
    hostedAuthRequired,
    hostedSignInUrl,
    hostedSignOutUrl,
    requiresSignIn,
    runtimeLabel,
    signIn,
    signOut,
  };

  function signIn(input: {
    name: string;
    email: string;
    role: CloudRole;
    imageUrl?: string;
  }) {
    if (hostedAuthRequired) {
      setError(
        hostedSignInUrl
          ? 'Hosted sign-in is required in this environment.'
          : 'Hosted sign-in is required, but no sign-in URL is configured yet.',
      );
      return;
    }

    const trimmedName = input.name.trim();
    const trimmedEmail = input.email.trim();
    if (!trimmedName || !trimmedEmail) {
      return;
    }

    setDemoSession({
      status: 'signed-in',
      mode: 'demo',
      role: input.role,
      user: {
        name: trimmedName,
        email: trimmedEmail,
        imageUrl: input.imageUrl,
        authSubject: `demo:${trimmedEmail.toLowerCase()}`,
      },
    });
    setError(undefined);
  }

  function signOut() {
    if (session.mode === 'hosted') {
      setError('Hosted sign-out is managed by your identity provider.');
      return;
    }

    setDemoSession({
      status: 'signed-out',
      mode: 'demo',
    });
    setError(undefined);
  }
}

function readStoredSession(): DiscoAuthSession {
  if (typeof window === 'undefined') {
    return {
      status: 'signed-out',
      mode: 'demo',
    };
  }

  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return {
        status: 'signed-out',
        mode: 'demo',
      };
    }

    const parsed = JSON.parse(raw) as DiscoAuthSession;
    if (parsed.status !== 'signed-in' && parsed.status !== 'signed-out') {
      return {
        status: 'signed-out',
        mode: 'demo',
      };
    }

    return {
      status: parsed.status,
      mode: parsed.mode === 'hosted' ? 'hosted' : 'demo',
      role: parsed.role,
      user: parsed.user,
    };
  } catch {
    return {
      status: 'signed-out',
      mode: 'demo',
    };
  }
}

function writeStoredSession(session: DiscoAuthSession) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

function hasViewerSessionMismatch(
  viewer: CloudViewerContext,
  session: DiscoAuthSession,
) {
  if (session.status !== 'signed-in') {
    return false;
  }

  return (
    viewer.user.name !== session.user?.name ||
    viewer.user.email !== session.user?.email ||
    viewer.user.imageUrl !== session.user?.imageUrl ||
    viewer.user.authSubject !== session.user?.authSubject ||
    viewer.membership.role !== session.role
  );
}

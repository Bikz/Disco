import { useEffect, useMemo, useState } from 'react';
import { buildDiscoAuthSession } from '../core/cloud-auth';
import {
  buildGitHubSignInUrl,
  fetchCloudSession,
  getCloudSignOutUrl,
  signOutCloudSession,
} from '../core/cloud-client';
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
  workspaceSlug: string;
  projectSlug?: string;
  viewer: CloudViewerContext;
  updateViewerSession: (payload: CloudViewerSessionUpdate) => Promise<void>;
}

export function useDiscoAuth(options: UseDiscoAuthOptions) {
  const [demoSession, setDemoSession] = useState<DiscoAuthSession>(() =>
    readStoredSession(),
  );
  const [hostedSession, setHostedSession] = useState<DiscoAuthSession>();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string>();
  const viewer = options.viewer;
  const updateViewerSession = options.updateViewerSession;
  const session = useMemo(
    () =>
      hostedSession ?? buildDiscoAuthSession(viewer, options.auth, demoSession),
    [demoSession, hostedSession, options.auth, viewer],
  );
  const hostedAuthRequired =
    options.runtime.authMode === 'hosted-required' || import.meta.env.PROD;
  const hostedSignInUrl =
    options.runtime.signInUrl ??
    buildGitHubSignInUrl({
      workspaceSlug: options.workspaceSlug,
      projectSlug: options.projectSlug,
      returnTo:
        typeof window === 'undefined'
          ? undefined
          : window.location.pathname + window.location.search,
    });
  const hostedSignOutUrl =
    options.runtime.signOutUrl ??
    (options.runtime.apiUrl ? getCloudSignOutUrl() : undefined);

  const requiresSignIn = hostedAuthRequired
    ? session.status !== 'signed-in' || session.mode !== 'hosted'
    : session.status !== 'signed-in';
  const runtimeLabel = useMemo(
    () =>
      options.runtime.mode === 'convex-ready'
        ? 'Convex Cloud'
        : options.runtime.mode === 'production-misconfigured'
          ? 'Production config required'
          : options.runtime.mode === 'local-api' && options.runtime.apiUrl
            ? 'Hosted API'
            : 'Local Disco demo',
    [options.runtime.apiUrl, options.runtime.mode],
  );

  useEffect(() => {
    writeStoredSession(demoSession);
  }, [demoSession]);

  useEffect(() => {
    if (!options.runtime.apiUrl && !hostedAuthRequired) {
      return;
    }

    let cancelled = false;
    setSyncing(true);
    setError(undefined);

    void fetchCloudSession()
      .then((payload) => {
        if (cancelled) {
          return;
        }

        if (!payload.authenticated || !payload.session) {
          setHostedSession(undefined);
          return;
        }

        setHostedSession({
          status: 'signed-in',
          mode: 'hosted',
          role: payload.session.role ?? viewer.membership.role,
          user: payload.session.user,
        });
      })
      .catch((sessionError: unknown) => {
        if (!cancelled) {
          setHostedSession(undefined);
          setError(
            sessionError instanceof Error
              ? sessionError.message
              : 'Unable to resolve your Disco Cloud session right now.',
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
  }, [hostedAuthRequired, options.runtime.apiUrl, viewer.membership.role]);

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
    if (hostedAuthRequired || hostedSignInUrl || import.meta.env.PROD) {
      if (hostedSignInUrl && typeof window !== 'undefined') {
        window.location.assign(hostedSignInUrl);
        return;
      }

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
      if (hostedSignOutUrl && typeof window !== 'undefined') {
        window.location.assign(hostedSignOutUrl);
        return;
      }

      if (options.runtime.apiUrl) {
        setSyncing(true);
        void signOutCloudSession()
          .then(() => {
            setHostedSession({
              status: 'signed-out',
              mode: 'hosted',
            });
            setError(undefined);
          })
          .catch((logoutError: unknown) => {
            setError(
              logoutError instanceof Error
                ? logoutError.message
                : 'Unable to sign out of Disco Cloud right now.',
            );
          })
          .finally(() => {
            setSyncing(false);
          });
        return;
      }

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

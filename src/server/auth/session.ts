import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ConvexHttpClient } from 'convex/browser';
import { convexMutation, convexQuery, convexRefs } from '../convex';
import type { DiscoServerEnv } from '../env';
import { isProductionEnvironment } from '../env';
import { clearCookie, createCookie, getCookie } from '../http';

export const DISCO_SESSION_COOKIE = 'disco_session';
const DISCO_SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

export interface GitHubHumanProfile {
  email: string;
  name: string;
  imageUrl?: string;
  authSubject: string;
}

export function createSessionToken(secret: string) {
  const rawToken = randomBytes(32).toString('base64url');
  return {
    rawToken,
    sessionToken: signToken(rawToken, secret),
  };
}

export function createSessionCookie(
  sessionToken: string,
  env: Pick<DiscoServerEnv, 'nodeEnv'>,
) {
  return createCookie(DISCO_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isProductionEnvironment(env),
    path: '/',
    maxAgeSeconds: DISCO_SESSION_TTL_SECONDS,
  });
}

export function createClearedSessionCookie(
  env: Pick<DiscoServerEnv, 'nodeEnv'>,
) {
  return clearCookie(DISCO_SESSION_COOKIE, {
    sameSite: 'Lax',
    secure: isProductionEnvironment(env),
    path: '/',
  });
}

export function readSignedSessionToken(
  request: Request,
  secret: string,
): string | undefined {
  const cookieValue = getCookie(request, DISCO_SESSION_COOKIE);
  if (!cookieValue) {
    return undefined;
  }

  return verifyToken(cookieValue, secret) ? cookieValue : undefined;
}

export async function createHostedSession(input: {
  client: ConvexHttpClient;
  env: DiscoServerEnv;
  workspaceSlug: string;
  projectSlug?: string;
  profile: GitHubHumanProfile;
}) {
  const { sessionToken } = createSessionToken(input.env.sessionSecret);
  const expiresAt = new Date(
    Date.now() + DISCO_SESSION_TTL_SECONDS * 1000,
  ).toISOString();

  const identity = await convexMutation(
    input.client,
    convexRefs.syncServerSession,
    {
      sessionToken,
      workspaceSlug: input.workspaceSlug,
      projectSlug: input.projectSlug,
      expiresAt,
      user: input.profile,
    },
  );

  return {
    sessionToken,
    identity,
  };
}

export async function resolveHostedSession(input: {
  client: ConvexHttpClient;
  request: Request;
  env: DiscoServerEnv;
}) {
  const sessionToken = readSignedSessionToken(
    input.request,
    input.env.sessionSecret,
  );
  if (!sessionToken) {
    return null;
  }

  const session = await convexQuery(
    input.client,
    convexRefs.getSessionByToken,
    {
      sessionToken,
    },
  );
  if (!session) {
    return null;
  }

  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await convexMutation(input.client, convexRefs.invalidateServerSession, {
      sessionToken,
    });
    return null;
  }

  return session;
}

export async function invalidateHostedSession(input: {
  client: ConvexHttpClient;
  request: Request;
  env: DiscoServerEnv;
}) {
  const sessionToken = readSignedSessionToken(
    input.request,
    input.env.sessionSecret,
  );
  if (!sessionToken) {
    return false;
  }

  const result = await convexMutation(
    input.client,
    convexRefs.invalidateServerSession,
    {
      sessionToken,
    },
  );
  return result.invalidated;
}

function signToken(rawToken: string, secret: string) {
  const signature = createHmac('sha256', secret)
    .update(rawToken)
    .digest('base64url');
  return `${rawToken}.${signature}`;
}

function verifyToken(token: string, secret: string) {
  const [rawToken, signature] = token.split('.');
  if (!rawToken || !signature) {
    return false;
  }

  const expected = Buffer.from(signToken(rawToken, secret));
  const actual = Buffer.from(token);
  if (expected.length !== actual.length) {
    return false;
  }

  return timingSafeEqual(expected, actual);
}

import type { ConvexHttpClient } from 'convex/browser';
import type { DiscoServerEnv } from '../env';
import { createCookie, getCookie, redirect } from '../http';
import {
  createClearedSessionCookie,
  createHostedSession,
  createSessionCookie,
  invalidateHostedSession,
} from './session';

const OAUTH_STATE_COOKIE = 'disco_oauth_state';

interface GitHubAccessTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GitHubUserResponse {
  id: number;
  login: string;
  avatar_url?: string;
  name?: string | null;
  email?: string | null;
}

interface GitHubEmailResponse {
  email?: string;
  primary?: boolean;
  verified?: boolean;
}

export function createGitHubOAuthStartResponse(input: {
  env: DiscoServerEnv;
  workspaceSlug: string;
  projectSlug?: string;
  returnTo?: string;
}) {
  const statePayload = {
    nonce: crypto.randomUUID(),
    workspaceSlug: input.workspaceSlug,
    projectSlug: input.projectSlug,
    returnTo: input.returnTo,
  };
  const encodedState = Buffer.from(JSON.stringify(statePayload)).toString(
    'base64url',
  );

  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', input.env.githubOauthClientId);
  authorizeUrl.searchParams.set(
    'redirect_uri',
    input.env.githubOauthCallbackUrl,
  );
  authorizeUrl.searchParams.set('scope', 'read:user user:email');
  authorizeUrl.searchParams.set('state', encodedState);

  return redirect(authorizeUrl.toString(), 302, {
    'set-cookie': createCookie(OAUTH_STATE_COOKIE, encodedState, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: input.env.nodeEnv === 'production',
      path: '/',
      maxAgeSeconds: 60 * 10,
    }),
  });
}

export async function createGitHubOAuthCallbackResponse(input: {
  client: ConvexHttpClient;
  env: DiscoServerEnv;
  request: Request;
  fetchImpl?: typeof fetch;
}) {
  const fetchImpl = input.fetchImpl ?? fetch;
  const callbackUrl = new URL(input.request.url);
  const code = callbackUrl.searchParams.get('code');
  const state = callbackUrl.searchParams.get('state');
  const storedState = getCookie(input.request, OAUTH_STATE_COOKIE);

  if (!code || !state || !storedState || storedState !== state) {
    return redirect('/?auth_error=oauth_state', 302, {
      'set-cookie': createCookie(OAUTH_STATE_COOKIE, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: input.env.nodeEnv === 'production',
        path: '/',
        maxAgeSeconds: 0,
      }),
    });
  }

  const statePayload = parseOAuthState(state);
  const token = await exchangeGitHubCode({
    code,
    env: input.env,
    fetchImpl,
  });
  const profile = await fetchGitHubProfile(token, fetchImpl);
  const session = await createHostedSession({
    client: input.client,
    env: input.env,
    workspaceSlug: statePayload.workspaceSlug,
    projectSlug: statePayload.projectSlug,
    profile,
  });
  const location =
    sanitizeReturnToPath(statePayload.returnTo) ??
    `/${session.identity.workspaceSlug}/${statePayload.projectSlug ?? ''}`.replace(
      /\/$/u,
      '',
    ) ??
    '/';

  const headers = new Headers({ location });
  headers.append(
    'set-cookie',
    createSessionCookie(session.sessionToken, input.env),
  );
  headers.append(
    'set-cookie',
    createCookie(OAUTH_STATE_COOKIE, '', {
      httpOnly: true,
      sameSite: 'Lax',
      secure: input.env.nodeEnv === 'production',
      path: '/',
      maxAgeSeconds: 0,
    }),
  );

  return new Response(null, {
    status: 302,
    headers,
  });
}

export async function createGitHubLogoutResponse(input: {
  client: ConvexHttpClient;
  env: DiscoServerEnv;
  request: Request;
}) {
  await invalidateHostedSession(input);
  return redirect('/', 302, {
    'set-cookie': createClearedSessionCookie(input.env),
  });
}

async function exchangeGitHubCode(input: {
  code: string;
  env: DiscoServerEnv;
  fetchImpl: typeof fetch;
}) {
  const response = await input.fetchImpl(
    'https://github.com/login/oauth/access_token',
    {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        client_id: input.env.githubOauthClientId,
        client_secret: input.env.githubOauthClientSecret,
        code: input.code,
        redirect_uri: input.env.githubOauthCallbackUrl,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`GitHub OAuth exchange failed with ${response.status}.`);
  }

  const payload = (await response.json()) as GitHubAccessTokenResponse;
  if (!payload.access_token) {
    throw new Error(
      payload.error_description ??
        payload.error ??
        'GitHub OAuth did not return an access token.',
    );
  }

  return payload.access_token;
}

async function fetchGitHubProfile(token: string, fetchImpl: typeof fetch) {
  const userResponse = await fetchImpl('https://api.github.com/user', {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'Disco Cloud',
    },
  });
  if (!userResponse.ok) {
    throw new Error(`GitHub user lookup failed with ${userResponse.status}.`);
  }
  const user = (await userResponse.json()) as GitHubUserResponse;

  let email = user.email ?? undefined;
  if (!email) {
    const emailResponse = await fetchImpl(
      'https://api.github.com/user/emails',
      {
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token}`,
          'user-agent': 'Disco Cloud',
        },
      },
    );
    if (!emailResponse.ok) {
      throw new Error(
        `GitHub email lookup failed with ${emailResponse.status}.`,
      );
    }
    const emails = (await emailResponse.json()) as GitHubEmailResponse[];
    email =
      emails.find((entry) => entry.primary && entry.verified)?.email ??
      emails.find((entry) => entry.verified)?.email;
  }

  if (!email) {
    throw new Error('GitHub did not return a verified email address.');
  }

  return {
    email,
    name: user.name?.trim() || user.login,
    imageUrl: user.avatar_url,
    authSubject: `github:${user.id}`,
  };
}

function parseOAuthState(state: string) {
  try {
    const parsed = JSON.parse(
      Buffer.from(state, 'base64url').toString('utf8'),
    ) as {
      nonce: string;
      workspaceSlug: string;
      projectSlug?: string;
      returnTo?: string;
    };
    if (!parsed.nonce || !parsed.workspaceSlug) {
      throw new Error('Invalid OAuth state payload.');
    }
    return parsed;
  } catch {
    throw new Error('Invalid GitHub OAuth state.');
  }
}

export function sanitizeReturnToPath(returnTo: string | undefined) {
  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return undefined;
  }

  return returnTo;
}

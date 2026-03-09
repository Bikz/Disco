export interface JsonResponseInit {
  status?: number;
  headers?: HeadersInit;
}

export function json(data: unknown, init: JsonResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...init.headers,
    },
  });
}

export function html(content: string, init: JsonResponseInit = {}) {
  return new Response(content, {
    status: init.status ?? 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...init.headers,
    },
  });
}

export function redirect(
  location: string,
  status = 302,
  headers?: HeadersInit,
) {
  return new Response(null, {
    status,
    headers: {
      location,
      ...headers,
    },
  });
}

export function badRequest(message: string) {
  return json({ error: message }, { status: 400 });
}

export function unauthorized(message = 'Unauthorized.') {
  return json({ error: message }, { status: 401 });
}

export function forbidden(message = 'Forbidden.') {
  return json({ error: message }, { status: 403 });
}

export function notFound(message = 'Not found.') {
  return json({ error: message }, { status: 404 });
}

export async function readJson<T>(request: Request) {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('A valid JSON request body is required.');
  }
}

export function getCookie(request: Request, name: string) {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) {
    return undefined;
  }

  for (const entry of cookieHeader.split(';')) {
    const [key, ...rest] = entry.trim().split('=');
    if (key === name) {
      return decodeURIComponent(rest.join('='));
    }
  }

  return undefined;
}

export function createCookie(
  name: string,
  value: string,
  options: {
    httpOnly?: boolean;
    maxAgeSeconds?: number;
    path?: string;
    sameSite?: 'Strict' | 'Lax' | 'None';
    secure?: boolean;
  } = {},
) {
  const segments = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? '/'}`,
    `SameSite=${options.sameSite ?? 'Lax'}`,
  ];

  if (options.maxAgeSeconds !== undefined) {
    segments.push(`Max-Age=${options.maxAgeSeconds}`);
  }
  if (options.httpOnly !== false) {
    segments.push('HttpOnly');
  }
  if (options.secure) {
    segments.push('Secure');
  }

  return segments.join('; ');
}

export function clearCookie(
  name: string,
  options: {
    path?: string;
    sameSite?: 'Strict' | 'Lax' | 'None';
    secure?: boolean;
  } = {},
) {
  return createCookie(name, '', {
    ...options,
    maxAgeSeconds: 0,
  });
}

export function withCors(response: Response) {
  const headers = new Headers(response.headers);
  headers.set('access-control-allow-origin', '*');
  headers.set('access-control-allow-methods', 'GET,POST,PATCH,OPTIONS');
  headers.set(
    'access-control-allow-headers',
    'content-type, x-github-delivery, x-github-event, x-hub-signature-256, stripe-signature',
  );
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}

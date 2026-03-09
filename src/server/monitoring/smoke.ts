export interface DiscoSmokeInput {
  baseUrl: string;
  workspaceSlug?: string;
  projectSlug?: string;
  fetchImpl?: typeof fetch;
}

export interface DiscoSmokeResult {
  checks: Array<{
    name: string;
    ok: boolean;
    detail: string;
  }>;
}

export async function runHostedSmokeChecks(
  input: DiscoSmokeInput,
): Promise<DiscoSmokeResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const baseUrl = input.baseUrl.replace(/\/$/u, '');
  const workspaceSlug = input.workspaceSlug?.trim() || 'demo-workspace';
  const projectSlug = input.projectSlug?.trim();

  const checks = [
    await checkJson(fetchImpl, `${baseUrl}/api/health`, 'API health', (body) =>
      typeof body?.ok === 'boolean' && typeof body?.requestId === 'string'
        ? 'Healthy'
        : 'Missing health payload.',
    ),
    await checkStatus(
      fetchImpl,
      `${baseUrl}/api/auth/github/start?workspaceSlug=${encodeURIComponent(workspaceSlug)}`,
      'GitHub sign-in redirect',
      (response) =>
        response.status >= 300 && response.status < 400
          ? (response.headers.get('location') ?? 'Redirected')
          : `Expected redirect, got ${response.status}`,
      { redirect: 'manual' },
    ),
    await checkText(
      fetchImpl,
      `${baseUrl}/widget.js`,
      'Widget loader',
      (body) =>
        body.includes('data-disco-project') ||
        body.includes('dataset.discoProject')
          ? 'Widget loader ready'
          : 'Missing widget loader payload.',
    ),
  ];

  if (projectSlug) {
    checks.push(
      await checkText(
        fetchImpl,
        `${baseUrl}/changelog/${encodeURIComponent(workspaceSlug)}/${encodeURIComponent(projectSlug)}`,
        'Hosted changelog page',
        (body) =>
          body.includes('<!doctype html') || body.includes('<html')
            ? 'Hosted HTML rendered'
            : 'Hosted changelog did not render HTML.',
      ),
    );
    checks.push(
      await checkJson(
        fetchImpl,
        `${baseUrl}/public/${encodeURIComponent(workspaceSlug)}/${encodeURIComponent(projectSlug)}/feed.json`,
        'Public feed',
        (body) => {
          const project =
            typeof body.project === 'object' && body.project
              ? (body.project as Record<string, unknown>)
              : undefined;
          return typeof project?.name === 'string' &&
            Array.isArray(body.entries)
            ? `Feed ready with ${body.entries.length} entries`
            : 'Feed payload missing expected shape.';
        },
      ),
    );
  }

  return { checks };
}

async function checkJson(
  fetchImpl: typeof fetch,
  url: string,
  name: string,
  detail: (body: Record<string, unknown>) => string,
) {
  const response = await fetchImpl(url, {
    headers: {
      accept: 'application/json',
    },
  });
  if (!response.ok) {
    return {
      name,
      ok: false,
      detail: `${response.status} ${response.statusText}`,
    };
  }

  const body = (await response.json()) as Record<string, unknown>;
  const resolvedDetail = detail(body);
  return {
    name,
    ok: !resolvedDetail.toLowerCase().startsWith('missing'),
    detail: resolvedDetail,
  };
}

async function checkText(
  fetchImpl: typeof fetch,
  url: string,
  name: string,
  detail: (body: string) => string,
) {
  const response = await fetchImpl(url);
  if (!response.ok) {
    return {
      name,
      ok: false,
      detail: `${response.status} ${response.statusText}`,
    };
  }

  const body = await response.text();
  const resolvedDetail = detail(body);
  return {
    name,
    ok: !resolvedDetail.toLowerCase().startsWith('missing'),
    detail: resolvedDetail,
  };
}

async function checkStatus(
  fetchImpl: typeof fetch,
  url: string,
  name: string,
  detail: (response: Response) => string,
  init?: RequestInit,
) {
  const response = await fetchImpl(url, init);
  const resolvedDetail = detail(response);
  return {
    name,
    ok: response.status >= 200 && response.status < 400,
    detail: resolvedDetail,
  };
}

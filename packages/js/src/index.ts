import type { DiscoEntry, DiscoFeed } from '@disco/core/types';

export type DiscologsFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface DiscologsClientOptions {
  baseUrl?: string;
  project?: string;
  feedUrl?: string;
  widgetUrl?: string;
  fetchImpl?: DiscologsFetch;
}

export interface DiscologsLatestOptions {
  limit?: number;
}

export interface DiscologsWidgetProject {
  name: string;
  slug: string;
}

export interface DiscologsWidgetEntry {
  id: string;
  title: string;
  summary: string;
  shippedAt: string;
  kind: string;
  url?: string;
}

export interface DiscologsWidgetPayload {
  project: string | DiscologsWidgetProject;
  count: number;
  latest: DiscologsWidgetEntry[];
  entries?: DiscologsWidgetEntry[];
}

export interface DiscologsArtifactUrls {
  feedUrl: string;
  widgetUrl: string;
}

export class DiscologsClientError extends Error {
  readonly status?: number;
  readonly url: string;

  constructor(input: { message: string; status?: number; url: string }) {
    super(input.message);
    this.name = 'DiscologsClientError';
    this.status = input.status;
    this.url = input.url;
  }
}

export function createDiscologsClient(options: DiscologsClientOptions = {}) {
  const urls = buildDiscologsUrls(options);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  if (!fetchImpl) {
    throw new DiscologsClientError({
      message:
        'No fetch implementation is available. Pass fetchImpl when running outside a browser or modern Node runtime.',
      url: urls.feedUrl,
    });
  }

  return {
    urls,
    async getFeed() {
      return fetchJson<DiscoFeed>(urls.feedUrl, fetchImpl);
    },
    async getWidget(widgetOptions: DiscologsLatestOptions = {}) {
      const widget = await fetchJson<DiscologsWidgetPayload>(
        urls.widgetUrl,
        fetchImpl,
      );
      const limit = widgetOptions.limit;
      if (!limit) {
        return normalizeWidgetPayload(widget);
      }
      if (!Number.isInteger(limit) || limit <= 0) {
        throw new DiscologsClientError({
          message: 'widget limit must be a positive integer.',
          url: urls.widgetUrl,
        });
      }
      return {
        ...normalizeWidgetPayload(widget),
        latest: normalizeWidgetPayload(widget).latest.slice(0, limit),
      };
    },
    async getLatestEntries(latestOptions: DiscologsLatestOptions = {}) {
      const limit = latestOptions.limit ?? 5;
      if (!Number.isInteger(limit) || limit <= 0) {
        throw new DiscologsClientError({
          message: 'latest entry limit must be a positive integer.',
          url: urls.feedUrl,
        });
      }

      const feed = await fetchJson<DiscoFeed>(urls.feedUrl, fetchImpl);
      return feed.entries.slice(0, limit) satisfies DiscoEntry[];
    },
  };
}

export function buildDiscologsUrls(
  options: Pick<
    DiscologsClientOptions,
    'baseUrl' | 'project' | 'feedUrl' | 'widgetUrl'
  >,
): DiscologsArtifactUrls {
  if (options.feedUrl && options.widgetUrl) {
    return {
      feedUrl: options.feedUrl,
      widgetUrl: options.widgetUrl,
    };
  }

  if (!options.project) {
    throw new DiscologsClientError({
      message:
        'Discologs client requires either feedUrl and widgetUrl, or baseUrl and project.',
      url: options.feedUrl ?? options.widgetUrl ?? '',
    });
  }

  const project = normalizeProjectRef(options.project);
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? 'https://discologs.com');

  return {
    feedUrl: options.feedUrl ?? `${baseUrl}/public/${project}/feed.json`,
    widgetUrl: options.widgetUrl ?? `${baseUrl}/public/${project}/widget.json`,
  };
}

function normalizeWidgetPayload(
  widget: DiscologsWidgetPayload,
): DiscologsWidgetPayload {
  return {
    ...widget,
    latest: widget.latest ?? widget.entries ?? [],
  };
}

async function fetchJson<T>(
  url: string,
  fetchImpl: DiscologsFetch,
): Promise<T> {
  const response = await fetchImpl(url, {
    headers: {
      accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new DiscologsClientError({
      message: `Unable to load Discologs artifact from ${url}: ${response.status}`,
      status: response.status,
      url,
    });
  }

  return (await response.json()) as T;
}

function normalizeBaseUrl(baseUrl: string) {
  const normalized = baseUrl.trim();
  if (!normalized) {
    throw new DiscologsClientError({
      message: 'Discologs baseUrl must not be empty.',
      url: '',
    });
  }
  return normalized.replace(/\/+$/u, '');
}

function normalizeProjectRef(project: string) {
  const normalized = project.trim().replace(/^\/+|\/+$/gu, '');
  if (!/^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/u.test(normalized)) {
    throw new DiscologsClientError({
      message: 'Discologs project must use the "workspace/project" format.',
      url: '',
    });
  }
  return normalized;
}

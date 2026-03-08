import type {
  DiscoConfig,
  DiscoEntry,
  DiscoFeed,
  ProjectOutputChannel,
  WebhookFormat,
} from './types';

export function resolveWebhookFormat(
  config: DiscoConfig,
): WebhookFormat | null {
  if (config.webhookFormat) {
    return config.webhookFormat;
  }

  if (!config.webhookUrl) {
    return null;
  }

  if (/discord(?:app)?\.com\/api\/webhooks/i.test(config.webhookUrl)) {
    return 'discord';
  }

  if (/hooks\.slack\.com\/services/i.test(config.webhookUrl)) {
    return 'slack';
  }

  return null;
}

export function buildSlackWebhookBody(feed: DiscoFeed, config: DiscoConfig) {
  const lines = buildWebhookLines(feed, config);

  return {
    text: lines.join('\n'),
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `${feed.project.name} changelog update`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: lines.join('\n'),
        },
      },
    ],
  };
}

export function buildDiscordWebhookBody(feed: DiscoFeed, config: DiscoConfig) {
  return {
    content: buildWebhookLines(feed, config).join('\n'),
  };
}

export function buildWebhookLines(feed: DiscoFeed, config: DiscoConfig) {
  const newestEntry = feed.entries[0];
  const groupedEntries = groupEntriesByDay(feed.entries);
  const headline =
    newestEntry?.dayTitle ??
    newestEntry?.title ??
    `${feed.project.name} shipped updates`;
  const lines = [
    `*${feed.project.name} changelog update*`,
    `${headline} (${feed.overview.entries} entries)`,
  ];

  if (newestEntry?.dayDescription) {
    lines.push(newestEntry.dayDescription);
  }

  for (const [dayKey, entries] of groupedEntries.slice(0, 3)) {
    lines.push('');
    lines.push(`*${formatWebhookDay(dayKey)}*`);
    for (const entry of entries.slice(0, 4)) {
      lines.push(`- ${entry.title}: ${entry.summary}`);
    }
  }

  if (config.siteUrl) {
    lines.push('');
    lines.push(`Read more: ${config.siteUrl}`);
  }

  return lines;
}

export function buildHostedSurfaceModel(
  feed: DiscoFeed,
  config?: DiscoConfig,
  channel?: ProjectOutputChannel,
) {
  const hostedPage = config?.outputs?.hostedPage;
  const heroOverrides = channel?.heroOverrides;
  const brandingOverrides = channel?.brandingOverrides;
  const title =
    heroOverrides?.title ??
    hostedPage?.hero?.title ??
    `${feed.project.name} changelog`;
  const eyebrow =
    heroOverrides?.eyebrow ?? hostedPage?.hero?.eyebrow ?? 'Hosted changelog';
  const summary =
    heroOverrides?.summary ??
    hostedPage?.hero?.summary ??
    'A polished, customer-facing changelog powered by Disco Cloud.';
  const customDomain = channel?.customDomain ?? hostedPage?.customDomain;
  const subdomain = channel?.subdomain ?? hostedPage?.subdomain;
  const publishedUrl =
    channel?.publishedUrl ??
    (customDomain
      ? `https://${customDomain}`
      : subdomain
        ? `https://${subdomain}.disco.page`
        : feed.project.siteUrl);

  return {
    hero: {
      title,
      eyebrow,
      summary,
      logoUrl: brandingOverrides?.logoUrl ?? hostedPage?.branding?.logoUrl,
      logoAlt: brandingOverrides?.logoAlt ?? hostedPage?.branding?.logoAlt,
      wordmark: brandingOverrides?.wordmark ?? hostedPage?.branding?.wordmark,
      nameTreatment:
        brandingOverrides?.nameTreatment ??
        hostedPage?.branding?.nameTreatment ??
        'product-name',
      displayName:
        brandingOverrides?.wordmark ??
        hostedPage?.branding?.wordmark ??
        feed.project.name,
    },
    highlights: feed.entries.slice(0, 3),
    latestPublishedAt: feed.project.publishedAt ?? feed.project.generatedAt,
    publishing: {
      status: channel?.publishStatus ?? 'published',
      destinationLabel: channel?.destinationLabel ?? 'Hosted changelog',
      publishedUrl,
      customDomain,
      subdomain,
    },
  };
}

export function buildWidgetSurfaceModel(feed: DiscoFeed) {
  return {
    project: feed.project.name,
    count: feed.entries.length,
    latest: feed.entries.slice(0, 5).map((entry) => ({
      id: entry.id,
      title: entry.title,
      summary: entry.summary,
      shippedAt: entry.shippedAt,
    })),
  };
}

function groupEntriesByDay(entries: DiscoEntry[]) {
  const grouped = new Map<string, DiscoEntry[]>();

  for (const entry of entries) {
    const dayKey = getDayKey(entry.shippedAt);
    const group = grouped.get(dayKey) ?? [];
    group.push(entry);
    grouped.set(dayKey, group);
  }

  return [...grouped.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

function getDayKey(isoDate: string) {
  const d = new Date(isoDate);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatWebhookDay(dayKey: string) {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

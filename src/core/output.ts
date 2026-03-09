import type {
  DiscoConfig,
  DiscoEntry,
  DiscoFeed,
  HostedPageAccentTone,
  HostedPageDensity,
  HostedPageNameTreatment,
  HostedPageSurfaceTone,
  ProjectOutputChannel,
  WebhookFormat,
} from './types';

export interface HostedSurfaceModel {
  branding: {
    mark: string;
    logoUrl?: string;
    logoAlt: string;
    wordmark: string;
    nameTreatment: HostedPageNameTreatment;
  };
  hero: {
    title: string;
    eyebrow: string;
    summary: string;
    logoUrl?: string;
    logoAlt?: string;
    wordmark?: string;
    nameTreatment: HostedPageNameTreatment;
    displayName: string;
  };
  highlights: DiscoEntry[];
  latestPublishedAt: string;
  publishing: {
    status: 'draft' | 'queued' | 'publishing' | 'published' | 'failed';
    destinationLabel: string;
    publishedUrl?: string;
    customDomain?: string;
    domainStatus?: ProjectOutputChannel['domainStatus'];
    subdomain?: string;
  };
  theme: {
    accentTone: HostedPageAccentTone;
    surfaceTone: HostedPageSurfaceTone;
    density: HostedPageDensity;
  };
  content: {
    aboutTitle: string;
    aboutBody: string;
    featuredLinks: Array<{
      label: string;
      url: string;
    }>;
    follow: {
      enabled: boolean;
      label: string;
      url?: string;
      text: string;
      confirmationMode: 'none' | 'email';
      emailDigestDefault: boolean;
      placeholder: string;
      subscriberCount: number;
      subscriberLabel: string;
    };
  };
}

export function resolveWebhookFormat(
  config: DiscoConfig,
): WebhookFormat | null {
  if (config.webhookFormat && config.webhookUrl) {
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
): HostedSurfaceModel {
  const hostedPage = config?.outputs?.hostedPage;
  const heroOverrides = channel?.heroOverrides;
  const brandingOverrides = channel?.brandingOverrides;
  const themeOverrides = channel?.themeOverrides;
  const contentOverrides = channel?.contentOverrides;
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
      ? normalizeUrl(customDomain)
      : subdomain
        ? `https://${subdomain}.disco.page`
        : feed.project.siteUrl);

  return {
    branding: {
      mark: buildBrandMark(
        brandingOverrides?.wordmark ??
          hostedPage?.branding?.wordmark ??
          feed.project.name,
      ),
      logoUrl: brandingOverrides?.logoUrl ?? hostedPage?.branding?.logoUrl,
      logoAlt:
        brandingOverrides?.logoAlt ??
        hostedPage?.branding?.logoAlt ??
        `${feed.project.name} logo`,
      wordmark:
        brandingOverrides?.wordmark ??
        hostedPage?.branding?.wordmark ??
        feed.project.name,
      nameTreatment:
        brandingOverrides?.nameTreatment ??
        hostedPage?.branding?.nameTreatment ??
        'product-name',
    },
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
      domainStatus: channel?.domainStatus,
      subdomain,
    },
    theme: {
      accentTone:
        themeOverrides?.accentTone ?? hostedPage?.theme?.accentTone ?? 'cyan',
      surfaceTone:
        themeOverrides?.surfaceTone ??
        hostedPage?.theme?.surfaceTone ??
        'glass',
      density: themeOverrides?.density ?? hostedPage?.theme?.density ?? 'airy',
    },
    content: {
      aboutTitle:
        contentOverrides?.aboutTitle ??
        hostedPage?.content?.aboutTitle ??
        `About ${feed.project.name}`,
      aboutBody:
        contentOverrides?.aboutBody ??
        hostedPage?.content?.aboutBody ??
        `${feed.project.name} ships customer-facing improvements continuously. This changelog turns shipped work into a clean, reviewable timeline for customers and internal teams.`,
      featuredLinks: (
        contentOverrides?.featuredLinks ??
        hostedPage?.content?.featuredLinks ??
        defaultFeaturedLinks(feed)
      ).slice(0, 3),
      follow: {
        enabled:
          contentOverrides?.follow?.enabled ??
          hostedPage?.content?.follow?.enabled ??
          true,
        label:
          contentOverrides?.follow?.label ??
          hostedPage?.content?.follow?.label ??
          'Follow updates',
        url:
          contentOverrides?.follow?.url ??
          hostedPage?.content?.follow?.url ??
          publishedUrl,
        text:
          contentOverrides?.follow?.text ??
          hostedPage?.content?.follow?.text ??
          'Bookmark this page or share it with your team to keep up with shipped changes.',
        confirmationMode:
          contentOverrides?.follow?.confirmationMode ??
          hostedPage?.content?.follow?.confirmationMode ??
          'none',
        emailDigestDefault:
          contentOverrides?.follow?.emailDigestDefault ??
          hostedPage?.content?.follow?.emailDigestDefault ??
          true,
        placeholder:
          contentOverrides?.follow?.placeholder ??
          hostedPage?.content?.follow?.placeholder ??
          'you@company.com',
        subscriberCount: channel?.subscriberCount ?? 0,
        subscriberLabel: formatSubscriberLabel(channel?.subscriberCount ?? 0),
      },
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

function buildBrandMark(name: string) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return initials || name.slice(0, 2).toUpperCase();
}

function normalizeUrl(value: string) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function defaultFeaturedLinks(feed: DiscoFeed) {
  const links: Array<{ label: string; url: string }> = [];

  if (feed.project.siteUrl) {
    links.push({
      label: `${feed.project.name} site`,
      url: feed.project.siteUrl,
    });
  }

  return links;
}

function formatSubscriberLabel(count: number) {
  if (count === 0) {
    return 'Be the first subscriber';
  }

  if (count === 1) {
    return '1 subscriber';
  }

  return `${count} subscribers`;
}

import type { CloudSnapshot } from './cloud-store';
import {
  buildDiscordWebhookBody,
  buildSlackWebhookBody,
  resolveWebhookFormat,
} from './output';
import type { DiscoConfig, ProjectOutputChannel } from './types';

interface ChannelPublishResult {
  status: 'delivered' | 'failed';
  summary: string;
  error?: string;
}

export interface ChannelPublishCredentials {
  webhookUrl?: string;
  providerToken?: string;
}

type ChannelPublisher = (
  snapshot: CloudSnapshot,
  channel: ProjectOutputChannel,
  config: DiscoConfig,
) => Promise<ChannelPublishResult>;

const publishers: Partial<
  Record<ProjectOutputChannel['kind'], ChannelPublisher>
> = {
  'hosted-page': async (snapshot, channel) => ({
    status: 'delivered',
    summary:
      channel.deliverySummary ??
      `${snapshot.feed.overview.entries} changelog entries are live on the hosted page.`,
  }),
  'embed-feed': async (snapshot) => ({
    status: 'delivered',
    summary: `${snapshot.feed.overview.entries} entries are available in the embed feed.`,
  }),
  widget: async (snapshot) => ({
    status: 'delivered',
    summary: `${snapshot.feed.overview.entries} entries are available in the widget payload.`,
  }),
  slack: async (snapshot, _channel, config) =>
    deliverWebhook(snapshot, config, 'slack'),
  discord: async (snapshot, _channel, config) =>
    deliverWebhook(snapshot, config, 'discord'),
  'email-digest': async (_snapshot, channel) => ({
    status: 'delivered',
    summary:
      channel.subscriberCount && channel.subscriberCount > 0
        ? `Prepared email digest for ${channel.subscriberCount} subscribers.`
        : 'Prepared email digest with no active subscribers.',
  }),
};

export async function publishToChannel(
  snapshot: CloudSnapshot,
  channel: ProjectOutputChannel,
  config: DiscoConfig,
  credentials: ChannelPublishCredentials = {},
): Promise<ChannelPublishResult> {
  const publisher = publishers[channel.kind];
  if (!publisher) {
    return {
      status: 'failed',
      summary: `${channel.label} is not implemented yet.`,
      error: 'No publisher registered for this channel.',
    };
  }

  if (channel.kind === 'email-digest' && !credentials.providerToken) {
    return {
      status: 'failed',
      summary: 'Email digest delivery is not configured.',
      error:
        'Configure an email delivery credential before publishing this channel.',
    };
  }

  return publisher(
    snapshot,
    channel,
    credentials.webhookUrl
      ? {
          ...config,
          webhookUrl: credentials.webhookUrl,
          webhookFormat:
            channel.kind === 'slack'
              ? 'slack'
              : channel.kind === 'discord'
                ? 'discord'
                : config.webhookFormat,
        }
      : config,
  );
}

async function deliverWebhook(
  snapshot: CloudSnapshot,
  config: DiscoConfig,
  expectedFormat: 'slack' | 'discord',
): Promise<ChannelPublishResult> {
  const detectedFormat = resolveWebhookFormat(config);
  if (!config.webhookUrl || detectedFormat !== expectedFormat) {
    return {
      status: 'failed',
      summary: `${expectedFormat} delivery is not configured.`,
      error: `Configure a ${expectedFormat} webhook URL to publish this channel.`,
    };
  }

  const body =
    expectedFormat === 'slack'
      ? buildSlackWebhookBody(snapshot.feed, config)
      : buildDiscordWebhookBody(snapshot.feed, config);

  try {
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return {
        status: 'failed',
        summary: `${expectedFormat} delivery failed.`,
        error: `Webhook returned ${response.status}.`,
      };
    }

    return {
      status: 'delivered',
      summary: `${expectedFormat} delivery succeeded.`,
    };
  } catch (error) {
    return {
      status: 'failed',
      summary: `${expectedFormat} delivery failed.`,
      error: error instanceof Error ? error.message : 'Unknown delivery error.',
    };
  }
}

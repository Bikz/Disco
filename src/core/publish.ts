import {
  buildDiscordWebhookBody,
  buildSlackWebhookBody,
  resolveWebhookFormat,
} from './output';
import type { DiscoConfig, DiscoFeed } from './types';

export async function deliverWebhook(
  payload: DiscoFeed,
  config: DiscoConfig,
): Promise<void> {
  if (!config.webhookUrl) {
    return;
  }

  const format = resolveWebhookFormat(config);
  if (!format) {
    console.warn(
      'Skipping webhook delivery because the webhook format could not be inferred. Set `webhookFormat` to `slack` or `discord`.',
    );
    return;
  }

  const body =
    format === 'discord'
      ? buildDiscordWebhookBody(payload, config)
      : buildSlackWebhookBody(payload, config);

  try {
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.warn(
        `Webhook delivery failed with ${response.status}: ${errorText.slice(0, 300)}`,
      );
      return;
    }

    console.log(`Delivered changelog to ${format} webhook.`);
  } catch (error) {
    console.warn('Webhook delivery failed:', error);
  }
}

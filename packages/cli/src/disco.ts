import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildWidgetSurfaceModel } from '@disco/core';
import {
  buildDiscordWebhookBody,
  buildExampleConfig,
  buildSlackWebhookBody,
  loadDiscoConfig,
  resolveConfiguredOutputPath,
  resolveWebhookFormat,
  validateDiscoConfig,
} from '@disco/core/node';
import type { DiscoFeed } from '@disco/core/types';
import { generateUpdates } from './generate-updates';

export async function main() {
  const helpRequested =
    process.argv.includes('--help') || process.argv.includes('-h');
  const command = process.argv[2] ?? 'help';

  if (helpRequested && (command === 'help' || command.startsWith('-'))) {
    printHelp();
    return;
  }

  switch (command) {
    case 'init':
      await initCommand();
      return;
    case 'generate':
      await generateCommand();
      return;
    case 'preview':
      await previewCommand();
      return;
    case 'publish':
      await publishCommand();
      return;
    case 'backfill':
      await backfillCommand();
      return;
    case 'validate-config':
      await validateConfigCommand();
      return;
    case 'webhook':
      if (process.argv[3] === 'deliver') {
        await deliverWebhookCommand();
        return;
      }
      break;
    case 'help':
      printHelp();
      return;
    default:
      break;
  }

  printHelp();
  process.exitCode = 1;
}

async function initCommand() {
  const configPath = path.join(process.cwd(), 'disco.config.json');

  try {
    await readFile(configPath, 'utf8');
    console.log('disco.config.json already exists.');
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }

  await writeFile(configPath, `${buildExampleConfig()}\n`);
  console.log(`Created ${configPath}`);
}

async function generateCommand() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printGenerateHelp();
    return;
  }

  const feed = await generateUpdates({ skipWebhook: true });
  console.log(
    `Generated ${feed.entries.length} entries for ${feed.project.name} without publishing.`,
  );
}

async function previewCommand() {
  const config = await loadDiscoConfig();
  const feed = await generateUpdates({ skipWebhook: true });
  const widget = buildWidgetSurfaceModel(feed);

  console.log(`Previewing ${feed.project.name}`);
  console.log(`Feed entries: ${feed.entries.length}`);
  console.log(`Widget entries: ${widget.count}`);
  console.log(`Output: ${resolveConfiguredOutputPath(config)}`);
}

async function publishCommand() {
  const feed = await generateUpdates({
    publishAt: new Date().toISOString(),
  });
  console.log(
    `Published ${feed.entries.length} entries for ${feed.project.name}.`,
  );
}

async function backfillCommand() {
  const publishAt = parseOptionalFlag('--publish-at');
  const feed = await generateUpdates({
    skipWebhook: true,
    ...(publishAt ? { publishAt } : {}),
  });
  console.log(
    `Backfilled ${feed.entries.length} entries into ${resolveConfiguredOutputPath(await loadDiscoConfig())}.`,
  );
}

async function validateConfigCommand() {
  const config = await loadDiscoConfig();
  const errors = validateDiscoConfig(config);

  if (errors.length === 0) {
    console.log('Config is valid.');
    return;
  }

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exitCode = 1;
}

async function deliverWebhookCommand() {
  const config = await loadDiscoConfig();
  const format = resolveWebhookFormat(config);
  const feedPath = resolveConfiguredOutputPath(config);

  if (!config.webhookUrl || !format) {
    throw new Error(
      'Webhook delivery requires `webhookUrl` and `webhookFormat`.',
    );
  }

  const rawFeed = await readFile(feedPath, 'utf8');
  const feed = JSON.parse(rawFeed) as DiscoFeed;
  const body =
    format === 'discord'
      ? buildDiscordWebhookBody(feed, config)
      : buildSlackWebhookBody(feed, config);

  const response = await fetch(config.webhookUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Webhook delivery failed with ${response.status}.`);
  }

  console.log(`Delivered ${feed.entries.length} entries to ${format}.`);
}

function printHelp() {
  console.log(`Disco CLI

Commands:
  disco init
  disco generate
  disco preview
  disco publish
  disco backfill [--publish-at 2026-03-08T12:00:00.000Z]
  disco validate-config
  disco webhook deliver
`);
}

function printGenerateHelp() {
  console.log(`Disco generate

Usage:
  disco generate [--repo ../target-repo] [--out ./path/to/feed.json]

Optional flags:
  --repo <path>          Override repoPath from disco.config.json
  --out <path>           Override output path for the generated feed
  --product-name <name>  Override the product name used in feed metadata
  --mode <deploy|weekly> Override bundling mode
  --days <number>        Override the history lookback window
  --max-entries <count>  Override the number of generated changelog entries
  --omit-sources         Remove source commit metadata from the feed
`);
}

function parseOptionalFlag(flag: string) {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return null;
  }

  const value = process.argv[index + 1] ?? null;
  return value?.trim() ? value : null;
}

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

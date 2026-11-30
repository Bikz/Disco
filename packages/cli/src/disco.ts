import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildDiscordWebhookBody,
  buildSlackWebhookBody,
  buildWidgetSurfaceModel,
  resolveWebhookFormat,
} from '@disco/core';
import type { StarterTemplateKey } from '@disco/core/node';
import {
  createStarterProject,
  listStarterTemplates,
  loadDiscoConfig,
  resolveConfiguredOutputPath,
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
    case 'templates':
      templatesCommand();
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
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printInitHelp();
    return;
  }

  const template = parseTemplateFlag();
  const result = await createStarterProject({
    cwd: process.cwd(),
    template,
    productName: parseOptionalFlag('--product-name') ?? undefined,
    repoPath: parseOptionalFlag('--repo') ?? undefined,
    feedPath: parseOptionalFlag('--out') ?? undefined,
    packageManager: parsePackageManagerFlag(),
    force: process.argv.includes('--force'),
  });

  console.log(`Created Disco ${result.template.title} starter.`);
  for (const filePath of result.writtenFiles) {
    console.log(`- ${filePath}`);
  }
  console.log('\nNext: disco validate-config && disco generate');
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
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printPublishHelp();
    return;
  }

  const feed = await generateUpdates({
    publishAt: new Date().toISOString(),
  });
  console.log(
    `Stamped ${feed.entries.length} local changelog entries for ${feed.project.name}.`,
  );
  console.log(
    'This command writes the JSON feed and optional webhook delivery; hosted review/publish is a Disco Cloud workflow.',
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
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printValidateConfigHelp();
    return;
  }

  if (!(await hasConfigFile())) {
    throw new Error(
      'No Disco config found. Run `disco init --repo .` to create disco.config.json.',
    );
  }

  const config = await loadDiscoConfig();
  const errors = validateDiscoConfig(config, {
    cwd: process.cwd(),
    checkFilesystem: true,
  });

  if (errors.length === 0) {
    console.log('Config is valid.');
    console.log(`Feed output: ${resolveConfiguredOutputPath(config)}`);
    return;
  }

  console.error('Disco config is invalid:');
  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exitCode = 1;
}

function templatesCommand() {
  console.log('Disco starter templates\n');
  for (const template of listStarterTemplates()) {
    console.log(`${template.key.padEnd(15)} ${template.title}`);
    console.log(`  ${template.description}`);
  }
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
  disco init [--template local|github-actions|generic-ci|deploy-hook]
  disco templates
  disco generate [--repo .] [--out ./src/data/generated-updates.json]
  disco preview
  disco publish [local artifact stamp, not hosted Cloud publish]
  disco backfill [--publish-at 2026-03-08T12:00:00.000Z]
  disco validate-config
  disco webhook deliver
`);
}

function printPublishHelp() {
  console.log(`Disco publish

Usage:
  disco publish

Writes the configured JSON feed with the current time as project.publishedAt and
delivers Slack/Discord webhooks when configured.

This is a local artifact command. It does not approve drafts, create immutable
hosted versions, update latest aliases, or publish Disco Cloud pages.
`);
}

function printInitHelp() {
  console.log(`Disco init

Usage:
  disco init [--template local] [--repo .] [--product-name "Acme"] [--out src/data/generated-updates.json]

Starter templates:
  local           disco.config.json for local development
  github-actions  config plus .github/workflows/disco-changelog.yml
  generic-ci      config plus scripts/disco-ci.sh
  deploy-hook     config plus scripts/disco-post-deploy.mjs

Optional flags:
  --template <name>          Starter template to create
  --product-name <name>      Product name used in generated feed metadata
  --repo <path>              Repository path Disco should read; use . inside app repos
  --out <path>               JSON feed path your app should consume
  --package-manager <name>   bun, npm, pnpm, or yarn for generated automation
  --force                    Replace existing starter files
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
  --skip-enrichment      Skip optional AI enrichment for this run
`);
}

function printValidateConfigHelp() {
  console.log(`Disco validate-config

Usage:
  disco validate-config

Checks disco.config.json, verifies the configured repo path exists, and prints
the feed artifact path when the config is valid.
`);
}

function parseOptionalFlag(flag: string) {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return null;
  }

  const value = process.argv[index + 1] ?? null;
  if (!value || value.startsWith('--') || !value.trim()) {
    throw new Error(`${flag} requires a value.`);
  }

  return value.trim();
}

function parseTemplateFlag(): StarterTemplateKey {
  const value = parseOptionalFlag('--template');
  if (!value) {
    return 'local';
  }

  const supportedTemplates = listStarterTemplates().map(
    (template) => template.key,
  );
  if (!supportedTemplates.includes(value as StarterTemplateKey)) {
    throw new Error(
      `Unknown starter template "${value}". Use one of: ${supportedTemplates.join(', ')}.`,
    );
  }

  return value as StarterTemplateKey;
}

function parsePackageManagerFlag() {
  const value = parseOptionalFlag('--package-manager');
  if (!value) {
    return undefined;
  }

  if (
    value === 'bun' ||
    value === 'npm' ||
    value === 'pnpm' ||
    value === 'yarn'
  ) {
    return value;
  }

  throw new Error(
    `Unknown package manager "${value}". Use one of: bun, npm, pnpm, yarn.`,
  );
}

async function hasConfigFile() {
  for (const candidate of ['disco.config.json', 'disco.config.example.json']) {
    try {
      await access(path.join(process.cwd(), candidate));
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  return false;
}

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

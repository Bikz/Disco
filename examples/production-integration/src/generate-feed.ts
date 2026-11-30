import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  generateDiscoFeed,
  mergeConfig,
  resolveConfiguredOutputPath,
  validateDiscoConfig,
} from '@disco/core/node';
import type { DiscoConfig, RepoCommitRecord } from '@disco/core/types';
import { buildDiscologsUrls } from '@discologs/js';

const rawConfig = JSON.parse(
  await readFile(new URL('../disco.config.json', import.meta.url), 'utf8'),
) as Partial<DiscoConfig>;
const config = mergeConfig(rawConfig);
const errors = validateDiscoConfig(config);

if (errors.length > 0) {
  throw new Error(errors.join('\n'));
}

const commits: RepoCommitRecord[] = [
  {
    hash: 'a1b2c3d',
    subject: 'feat: add exportable changelog feed',
    body: '',
    author: 'Example Team',
    committedAt: '2026-03-08T12:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
  {
    hash: 'd4e5f6a',
    subject: 'chore: rotate deploy credentials',
    body: '',
    author: 'Example Team',
    committedAt: '2026-03-07T12:00:00.000Z',
    files: ['infra/secrets.ts'],
    type: 'chore',
    scope: null,
  },
];

const result = await generateDiscoFeed(config, {
  commits,
  cwd: path.dirname(fileURLToPath(new URL('../package.json', import.meta.url))),
  generatedAt: '2026-03-09T00:00:00.000Z',
  skipEnrichment: true,
});

console.log(
  JSON.stringify(
    {
      artifact: resolveConfiguredOutputPath(config),
      publicUrls: buildDiscologsUrls({
        baseUrl: 'https://discologs.example',
        project: 'acme/platform',
      }),
      entries: result.feed.entries.map((entry) => ({
        id: entry.id,
        title: entry.title,
        sourceCount: entry.sources.length,
      })),
    },
    null,
    2,
  ),
);

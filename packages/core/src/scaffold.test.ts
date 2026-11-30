import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import {
  createStarterProject,
  getStarterTemplate,
  listStarterTemplates,
} from './scaffold';

describe('starter scaffolds', () => {
  test('lists the public starter templates in adoption order', () => {
    assert.deepEqual(
      listStarterTemplates().map((template) => template.key),
      ['local', 'github-actions', 'generic-ci', 'deploy-hook'],
    );
  });

  test('builds a GitHub Actions starter with config and workflow files', () => {
    const template = getStarterTemplate('github-actions', {
      productName: 'Acme App',
      repoPath: '.',
      feedPath: 'public/changelog/feed.json',
    });

    assert.deepEqual(
      template.files.map((file) => file.path),
      ['disco.config.json', '.github/workflows/disco-changelog.yml'],
    );
    assert.match(template.files[0]?.content ?? '', /"productName": "Acme App"/);
    assert.match(template.files[0]?.content ?? '', /"repoPath": "\."/);
    assert.match(
      template.files[0]?.content ?? '',
      /"feedPath": "public\/changelog\/feed\.json"/,
    );
    assert.match(
      template.files[1]?.content ?? '',
      /bunx disco validate-config/,
    );
    assert.match(template.files[1]?.content ?? '', /bunx disco generate/);
    assert.match(
      template.files[1]?.content ?? '',
      /path: public\/changelog\/feed\.json/,
    );
  });

  test('writes starter files without overwriting existing config by default', async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), 'disco-scaffold-'));

    try {
      await createStarterProject({
        cwd,
        template: 'local',
        productName: 'First App',
      });

      await assert.rejects(
        () =>
          createStarterProject({
            cwd,
            template: 'local',
            productName: 'Second App',
          }),
        /already exists/,
      );

      const config = await readFile(
        path.join(cwd, 'disco.config.json'),
        'utf8',
      );
      assert.match(config, /"productName": "First App"/);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
});

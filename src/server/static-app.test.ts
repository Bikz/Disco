import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import {
  maybeServeStaticAsset,
  serveDashboardShell,
  shouldServeDashboardShell,
} from './static-app';

describe('static-app', () => {
  test('serves built dashboard assets from dist', async () => {
    const distDir = await mkdtemp(path.join(os.tmpdir(), 'disco-static-'));
    await mkdir(path.join(distDir, 'assets'), { recursive: true });
    await writeFile(path.join(distDir, 'assets', 'app.js'), 'console.log(1);');

    const response = await maybeServeStaticAsset('/assets/app.js', distDir);

    assert.ok(response);
    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get('content-type'),
      'application/javascript; charset=utf-8',
    );
    assert.match(await response.text(), /console\.log/u);
  });

  test('serves the Vite dashboard shell when index.html exists', async () => {
    const distDir = await mkdtemp(path.join(os.tmpdir(), 'disco-shell-'));
    await writeFile(path.join(distDir, 'index.html'), '<html>Disco</html>');

    const response = await serveDashboardShell(distDir);

    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get('content-type'),
      'text/html; charset=utf-8',
    );
    assert.match(await response.text(), /Disco/u);
  });

  test('returns a clear 503 shell error when the dashboard bundle is missing', async () => {
    const distDir = await mkdtemp(path.join(os.tmpdir(), 'disco-empty-'));

    const response = await serveDashboardShell(distDir);

    assert.equal(response.status, 503);
    assert.match(await response.text(), /bundle missing/i);
  });

  test('routes only non-public app paths to the dashboard shell', () => {
    assert.equal(shouldServeDashboardShell('/'), true);
    assert.equal(shouldServeDashboardShell('/acme/platform/embed'), true);
    assert.equal(shouldServeDashboardShell('/api/health'), false);
    assert.equal(
      shouldServeDashboardShell('/public/acme/platform/feed.json'),
      false,
    );
    assert.equal(shouldServeDashboardShell('/changelog/acme/platform'), false);
    assert.equal(shouldServeDashboardShell('/widget.js'), false);
    assert.equal(shouldServeDashboardShell('/assets/index.js'), false);
  });
});

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

describe('disco CLI', () => {
  test('prints publish help without generating local artifacts', async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), 'disco-cli-help-'));
    const cliPath = path.resolve('packages/cli/src/disco.ts');

    try {
      const result = await execCommand(
        'bun',
        [cliPath, 'publish', '--help'],
        cwd,
      );

      assert.equal(result.exitCode, 0, result.stderr);
      assert.match(result.stdout, /Disco publish/u);
      assert.match(result.stdout, /local artifact command/u);
      await assert.rejects(
        () => access(path.join(cwd, 'src/data/generated-updates.json')),
        /ENOENT/u,
      );
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
});

function execCommand(command: string, args: string[], cwd: string) {
  const child = spawn(command, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  return Promise.all([
    readStream(child.stdout),
    readStream(child.stderr),
    new Promise<number>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolve(code ?? 1));
    }),
  ]).then(([stdout, stderr, exitCode]) => ({
    stdout,
    stderr,
    exitCode,
  }));
}

function readStream(stream: NodeJS.ReadableStream | null) {
  if (!stream) {
    return Promise.resolve('');
  }

  let output = '';
  return new Promise<string>((resolve, reject) => {
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => {
      output += chunk;
    });
    stream.once('end', () => resolve(output));
    stream.once('error', reject);
  });
}

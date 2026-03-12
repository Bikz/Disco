import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function checkPackage(
  tmpRoot: string,
  packageDir: string,
  requiredFiles: string[],
): Promise<void> {
  const destination = path.join(
    tmpRoot,
    packageDir.replaceAll('/', '-').replaceAll('\\', '-'),
  );
  const absolutePackageDir = path.join(process.cwd(), packageDir);
  await mkdir(destination, { recursive: true });
  const command = ['pack', '--json', '--pack-destination', destination];
  const child = spawn('npm', command, {
    cwd: absolutePackageDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stdout = await readStream(child.stdout);
  const stderr = await readStream(child.stderr);
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });

  assert.equal(exitCode, 0, stderr || stdout);

  const result = JSON.parse(stdout) as Array<{
    files: Array<{ path: string }>;
    filename: string;
  }>;
  assert.ok(result.length > 0, `Expected npm pack output for ${packageDir}`);

  const packedFiles = new Set(result[0].files.map((file) => file.path));
  for (const requiredFile of requiredFiles) {
    assert.ok(
      packedFiles.has(requiredFile),
      `Missing ${requiredFile} in packed output for ${packageDir}`,
    );
  }
}

function readStream(stream: NodeJS.ReadableStream | null): Promise<string> {
  if (!stream) {
    return Promise.resolve('');
  }

  let output = '';
  return new Promise((resolve, reject) => {
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => {
      output += chunk;
    });
    stream.once('end', () => resolve(output));
    stream.once('error', reject);
  });
}

async function main() {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'disco-pack-'));

  try {
    await checkPackage(tmpRoot, 'packages/core', [
      'package/dist/index.js',
      'package/dist/node.js',
      'package/dist/types.js',
      'package/LICENSE',
      'package/package.json',
      'package/README.md',
    ]);
    await checkPackage(tmpRoot, 'packages/cli', [
      'package/dist/disco.js',
      'package/dist/generate-updates.js',
      'package/LICENSE',
      'package/package.json',
      'package/README.md',
    ]);
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

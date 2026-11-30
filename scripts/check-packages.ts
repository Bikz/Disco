import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function checkPackage(
  tmpRoot: string,
  packageDir: string,
  requiredFiles: string[],
): Promise<{ tarballPath: string }> {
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

  const tarballPath = path.join(destination, result[0].filename);
  const packedFiles = new Set(result[0].files.map((file) => file.path));
  for (const requiredFile of requiredFiles) {
    assert.ok(
      packedFiles.has(requiredFile),
      `Missing ${requiredFile} in packed output for ${packageDir}`,
    );
  }

  const unpackedDir = path.join(destination, 'unpacked');
  await mkdir(unpackedDir, { recursive: true });
  await exec('tar', ['-xzf', tarballPath, '-C', unpackedDir], destination);

  const manifest = JSON.parse(
    await readFile(path.join(unpackedDir, 'package', 'package.json'), 'utf8'),
  ) as {
    main?: string;
    types?: string;
    exports?: Record<string, string | Record<string, string>>;
    bin?: Record<string, string>;
  };
  await assertManifestTargetsExist(unpackedDir, manifest);

  return { tarballPath };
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

async function assertManifestTargetsExist(
  unpackedDir: string,
  manifest: {
    main?: string;
    types?: string;
    exports?: Record<string, string | Record<string, string>>;
    bin?: Record<string, string>;
  },
) {
  const targets = new Set<string>();

  if (manifest.main) {
    targets.add(manifest.main);
  }
  if (manifest.types) {
    targets.add(manifest.types);
  }
  for (const value of Object.values(manifest.bin ?? {})) {
    targets.add(value);
  }
  for (const exportValue of Object.values(manifest.exports ?? {})) {
    if (typeof exportValue === 'string') {
      targets.add(exportValue);
      continue;
    }

    for (const conditionTarget of Object.values(exportValue)) {
      targets.add(conditionTarget);
    }
  }

  for (const target of targets) {
    const normalizedTarget = target.replace(/^\.\//, '');
    const packageRelativeTarget = path.join('package', normalizedTarget);
    await access(path.join(unpackedDir, packageRelativeTarget)).catch(() => {
      throw new Error(`Missing manifest target ${packageRelativeTarget}`);
    });
  }
}

async function exec(
  command: string,
  args: string[],
  cwd: string,
): Promise<void> {
  const child = spawn(command, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stdout = await readStream(child.stdout);
  const stderr = await readStream(child.stderr);
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });

  assert.equal(exitCode, 0, stderr || stdout);
}

async function main() {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'disco-pack-'));

  try {
    const corePackage = await checkPackage(tmpRoot, 'packages/core', [
      'package/dist/index.js',
      'package/dist/node.js',
      'package/dist/types.js',
      'package/LICENSE',
      'package/package.json',
      'package/README.md',
    ]);
    const cliPackage = await checkPackage(tmpRoot, 'packages/cli', [
      'package/dist/disco.js',
      'package/LICENSE',
      'package/package.json',
      'package/README.md',
    ]);
    const jsPackage = await checkPackage(tmpRoot, 'packages/js', [
      'package/dist/index.js',
      'package/LICENSE',
      'package/package.json',
      'package/README.md',
    ]);
    await smokeInstallConsumer(tmpRoot, [
      corePackage.tarballPath,
      cliPackage.tarballPath,
      jsPackage.tarballPath,
    ]);
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
}

async function smokeInstallConsumer(
  tmpRoot: string,
  tarballPaths: string[],
): Promise<void> {
  const consumerDir = path.join(tmpRoot, 'consumer');
  await mkdir(consumerDir, { recursive: true });
  await exec('npm', ['init', '-y'], consumerDir);
  await exec('npm', ['install', ...tarballPaths], consumerDir);

  const smokeScriptPath = path.join(consumerDir, 'smoke.mjs');
  const smokeScript = `import { buildWidgetSurfaceModel, inferShippingIntensity } from '@disco/core';
import { DEFAULT_CONFIG, buildExampleConfig } from '@disco/core/node';
import { buildDiscologsUrls } from '@discologs/js';

const widget = buildWidgetSurfaceModel({
  project: {
    name: 'Example Product',
    slug: 'example-product',
    targetRepo: '.',
    generatedAt: new Date('2026-03-12T00:00:00.000Z').toISOString(),
    sourceOfTruth: 'git',
    reviewMode: 'app-writeback',
  },
  overview: {
    entries: 1,
    commitsConsidered: 1,
    customerVisibleCommits: 1,
    shippingIntensity: inferShippingIntensity(1),
    shippedAccuracy: 'git-inferred',
  },
  entries: [],
});

if (widget.project !== 'Example Product') {
  throw new Error('Unexpected widget project name');
}

if (typeof buildExampleConfig() !== 'string') {
  throw new Error('Expected buildExampleConfig to return a string');
}

if (!DEFAULT_CONFIG.productName) {
  throw new Error('Expected DEFAULT_CONFIG to be populated');
}

const urls = buildDiscologsUrls({
  baseUrl: 'https://discologs.example',
  project: 'acme/platform',
});

if (!urls.feedUrl.endsWith('/public/acme/platform/feed.json')) {
  throw new Error('Expected @discologs/js to build hosted feed URLs');
}
`;
  await writeFile(smokeScriptPath, smokeScript);
  await exec('node', ['smoke.mjs'], consumerDir);
  await exec(
    path.join('node_modules', '.bin', 'disco'),
    ['--help'],
    consumerDir,
  );
  await smokeCliFirstRun(consumerDir);
  await assertCliPackageRootIsPrivate(consumerDir);
}

async function smokeCliFirstRun(consumerDir: string) {
  await exec('git', ['init'], consumerDir);
  await exec(
    'git',
    ['config', 'user.email', 'disco@example.test'],
    consumerDir,
  );
  await exec('git', ['config', 'user.name', 'Disco Pack Check'], consumerDir);
  await mkdir(path.join(consumerDir, 'src', 'app'), { recursive: true });
  await writeFile(
    path.join(consumerDir, 'src', 'app', 'page.tsx'),
    'export default function Page() { return "Changelog"; }\n',
  );
  await exec('git', ['add', '.'], consumerDir);
  await exec(
    'git',
    ['commit', '-m', 'feat: add public changelog page'],
    consumerDir,
  );

  const discoBin = path.join('node_modules', '.bin', 'disco');
  await exec(
    discoBin,
    [
      'init',
      '--repo',
      '.',
      '--product-name',
      'Smoke App',
      '--out',
      'generated/disco-feed.json',
      '--force',
    ],
    consumerDir,
  );
  await exec(discoBin, ['validate-config'], consumerDir);
  await exec(discoBin, ['generate', '--skip-enrichment'], consumerDir);

  const feedPath = path.join(consumerDir, 'generated', 'disco-feed.json');
  await stat(feedPath);
  const feed = JSON.parse(await readFile(feedPath, 'utf8')) as {
    project?: { name?: string };
    entries?: unknown[];
  };
  assert.equal(feed.project?.name, 'Smoke App');
  assert.ok((feed.entries?.length ?? 0) > 0, 'Expected generated feed entries');
}

async function assertCliPackageRootIsPrivate(consumerDir: string) {
  const child = spawn(
    process.execPath,
    ['--input-type=module', '--eval', "await import('disco')"],
    {
      cwd: consumerDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const stdout = await readStream(child.stdout);
  const stderr = await readStream(child.stderr);
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });

  assert.notEqual(exitCode, 0, stdout || 'Expected disco root import to fail.');
  assert.match(
    stderr,
    /ERR_PACKAGE_PATH_NOT_EXPORTED/u,
    'Expected disco root import to stay private.',
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

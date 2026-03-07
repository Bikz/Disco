import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

interface DiscoConfig {
  productName: string;
  repoPath: string;
  siteUrl?: string;
  bundling?: {
    mode?: 'weekly';
    days?: number;
    maxEntries?: number;
  };
}

interface GitCommit {
  hash: string;
  subject: string;
  body: string;
  author: string;
  committedAt: string;
  files: string[];
  type: string;
  scope: string | null;
}

interface DiscoEntry {
  id: string;
  title: string;
  summary: string;
  shippedAt: string;
  windowLabel: string;
  momentum: 'quiet' | 'steady' | 'loud';
  themes: string[];
  highlights: Array<{ headline: string; detail: string }>;
  sources: Array<{
    hash: string;
    subject: string;
    committedAt: string;
    type: string;
    scope: string | null;
  }>;
}

const DEFAULT_CONFIG: DiscoConfig = {
  productName: 'Disco Demo',
  repoPath: '../DealScan',
  bundling: {
    mode: 'weekly',
    days: 56,
    maxEntries: 8,
  },
};

const IGNORED_TYPES = new Set(['docs', 'chore', 'build', 'ci', 'test']);
const USER_FACING_TYPES = new Set(['feat', 'fix', 'perf', 'refactor']);
const CUSTOMER_PATH_HINTS = [
  'src/pages',
  'src/features',
  'src/routes',
  'src/services',
];
const NON_CUSTOMER_PATH_HINTS = [
  '__tests__',
  '.github/',
  'playwright',
  'vitest',
  'fixtures/',
  'migrations/',
];

async function main() {
  const config = await loadConfig();
  const repoPath = resolveRepoPath(config);
  const commits = await collectCommits(repoPath, config);
  const visibleCommits = commits.filter(isCustomerVisible);
  const entries = bundleCommits(visibleCommits, config);

  const payload = {
    product: {
      name: config.productName,
      targetRepo: path.relative(process.cwd(), repoPath) || '.',
      generatedAt: new Date().toISOString(),
    },
    overview: {
      entries: entries.length,
      commitsConsidered: commits.length,
      customerVisibleCommits: visibleCommits.length,
      shippingIntensity: inferShippingIntensity(visibleCommits.length),
    },
    entries,
  };

  const outputPath = path.join(
    process.cwd(),
    'src/data/generated-updates.json',
  );
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(payload, null, 2));

  console.log(
    `Generated ${entries.length} Disco update entries from ${visibleCommits.length} visible commits in ${repoPath}`,
  );
}

async function loadConfig(): Promise<DiscoConfig> {
  const repoArg = parseFlag('--repo');
  if (repoArg) {
    return {
      ...DEFAULT_CONFIG,
      repoPath: repoArg,
      productName: inferProductName(repoArg),
    };
  }

  const explicitConfigPath = path.join(process.cwd(), 'disco.config.json');
  const exampleConfigPath = path.join(
    process.cwd(),
    'disco.config.example.json',
  );

  for (const candidate of [explicitConfigPath, exampleConfigPath]) {
    try {
      const json = JSON.parse(await readFile(candidate, 'utf8'));
      return {
        ...DEFAULT_CONFIG,
        ...json,
        bundling: {
          ...DEFAULT_CONFIG.bundling,
          ...(json.bundling ?? {}),
        },
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        continue;
      }

      throw error;
    }
  }

  return DEFAULT_CONFIG;
}

function resolveRepoPath(config: DiscoConfig) {
  return path.resolve(process.cwd(), config.repoPath);
}

async function collectCommits(
  repoPath: string,
  config: DiscoConfig,
): Promise<GitCommit[]> {
  const days = config.bundling?.days ?? 56;
  const maxCount = (config.bundling?.maxEntries ?? 8) * 14;
  const format = '%H%x1f%s%x1f%an%x1f%aI%x1f%b%x1e';

  const result = spawnSync(
    'git',
    [
      '-C',
      repoPath,
      'log',
      `--since=${days}.days`,
      `--max-count=${maxCount}`,
      `--pretty=format:${format}`,
      '--name-only',
      '--no-merges',
    ],
    { encoding: 'utf8' },
  );

  if (result.status !== 0) {
    throw new Error(result.stderr || `git log failed for ${repoPath}`);
  }

  return result.stdout
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(parseCommitRecord);
}

function parseCommitRecord(rawRecord: string): GitCommit {
  const [meta, ...fileLines] = rawRecord.split('\n');
  const [hash, subject, author, committedAt, body] = meta.split('\x1f');
  const { type, scope } = parseSubject(subject);

  return {
    hash,
    subject,
    body: body?.trim() ?? '',
    author,
    committedAt,
    files: fileLines.map((line) => line.trim()).filter(Boolean),
    type,
    scope,
  };
}

function parseSubject(subject: string) {
  const match =
    /^(?<type>[a-zA-Z]+)(?:\((?<scope>[^)]+)\))?!?: (?<message>.+)$/.exec(
      subject,
    );
  if (!match?.groups) {
    return { type: 'fix', scope: null };
  }

  return {
    type: match.groups.type.toLowerCase(),
    scope: match.groups.scope ?? null,
  };
}

function isCustomerVisible(commit: GitCommit) {
  if (IGNORED_TYPES.has(commit.type)) {
    return false;
  }

  if (commit.files.length === 0) {
    return USER_FACING_TYPES.has(commit.type);
  }

  const relevantFiles = commit.files.filter(
    (file) => !NON_CUSTOMER_PATH_HINTS.some((hint) => file.includes(hint)),
  );

  if (relevantFiles.length === 0) {
    return false;
  }

  if (USER_FACING_TYPES.has(commit.type)) {
    return true;
  }

  return relevantFiles.some((file) =>
    CUSTOMER_PATH_HINTS.some((hint) => file.includes(hint)),
  );
}

function bundleCommits(
  commits: GitCommit[],
  config: DiscoConfig,
): DiscoEntry[] {
  const groups = new Map<string, GitCommit[]>();
  const maxEntries = config.bundling?.maxEntries ?? 8;

  for (const commit of commits) {
    const groupKey = getWeekKey(commit.committedAt);
    const group = groups.get(groupKey) ?? [];
    group.push(commit);
    groups.set(groupKey, group);
  }

  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, maxEntries)
    .map(([key, group], index) => buildEntry(key, group, index));
}

function buildEntry(
  groupKey: string,
  commits: GitCommit[],
  index: number,
): DiscoEntry {
  const ordered = [...commits].sort((a, b) =>
    a.committedAt < b.committedAt ? 1 : -1,
  );
  const shippedAt = ordered[0]?.committedAt ?? new Date().toISOString();
  const themes = inferThemes(ordered);
  const customerCommits = ordered.slice(0, 4);
  const momentum = inferMomentum(ordered.length);

  return {
    id: `${groupKey}-${slugify(themes.join('-') || `update-${index + 1}`)}`,
    title: buildTitle(themes, momentum),
    summary: buildSummary(themes, ordered),
    shippedAt,
    windowLabel: describeWindow(index),
    momentum,
    themes,
    highlights: customerCommits.map((commit) => ({
      headline: rewriteHeadline(commit),
      detail: rewriteDetail(commit),
    })),
    sources: customerCommits.map((commit) => ({
      hash: commit.hash.slice(0, 7),
      subject: commit.subject,
      committedAt: commit.committedAt,
      type: commit.type,
      scope: commit.scope,
    })),
  };
}

function inferThemes(commits: GitCommit[]) {
  const themeCounts = new Map<string, number>();

  for (const commit of commits) {
    for (const theme of commitThemeHints(commit)) {
      themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1);
    }
  }

  return [...themeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([theme]) => theme);
}

function commitThemeHints(commit: GitCommit) {
  const hints = new Set<string>();
  const searchable =
    `${commit.subject} ${commit.files.join(' ')}`.toLowerCase();

  if (/(dashboard|tile|prompt|report|export)/.test(searchable)) {
    hints.add('Dashboard');
  }
  if (/(pipeline|queue|worker|job|analysis)/.test(searchable)) {
    hints.add('Reliability');
  }
  if (/(upload|document|pdf|file)/.test(searchable)) {
    hints.add('Documents');
  }
  if (/(chat|share|compare|profile|settings)/.test(searchable)) {
    hints.add('Experience');
  }
  if (/(monitoring|health|telemetry|status)/.test(searchable)) {
    hints.add('Monitoring');
  }
  if (/(billing|payment|usage)/.test(searchable)) {
    hints.add('Billing');
  }
  if (commit.scope === 'web') {
    hints.add('Experience');
  }
  if (commit.scope === 'api') {
    hints.add('Data pipeline');
  }

  if (hints.size === 0) {
    hints.add(commit.type === 'feat' ? 'Product' : 'Quality');
  }

  return [...hints];
}

function inferMomentum(size: number): 'quiet' | 'steady' | 'loud' {
  if (size >= 6) {
    return 'loud';
  }
  if (size >= 3) {
    return 'steady';
  }
  return 'quiet';
}

function inferShippingIntensity(size: number) {
  if (size >= 18) {
    return 'loud';
  }
  if (size >= 8) {
    return 'steady';
  }
  return 'quiet';
}

function buildTitle(themes: string[], momentum: 'quiet' | 'steady' | 'loud') {
  const lead = themes[0] ?? 'Product';
  if (momentum === 'loud') {
    return `${lead} moved faster and got sharper`;
  }
  if (momentum === 'quiet') {
    return `${lead} picked up a few careful wins`;
  }
  return `${lead} got steadier this stretch`;
}

function buildSummary(themes: string[], commits: GitCommit[]) {
  const area =
    themes.length > 0 ? themes.join(', ') : 'customer-facing product work';
  const featCount = commits.filter((commit) => commit.type === 'feat').length;
  const fixCount = commits.filter((commit) => commit.type === 'fix').length;

  if (featCount > fixCount) {
    return `This batch leaned into ${area.toLowerCase()}, with more visible product improvements than behind-the-scenes cleanup.`;
  }

  return `This batch focused on ${area.toLowerCase()}, smoothing rough edges and making shipped flows feel more dependable.`;
}

function rewriteHeadline(commit: GitCommit) {
  const subject = cleanupMessage(commit.subject);

  if (commit.type === 'feat') {
    return capitalize(`Added ${subject}`);
  }

  if (commit.type === 'fix') {
    return capitalize(`Improved ${subject}`);
  }

  if (commit.type === 'perf') {
    return capitalize(`Made ${subject} faster`);
  }

  return capitalize(subject);
}

function rewriteDetail(commit: GitCommit) {
  const scope = commit.scope ? `${commit.scope} ` : '';
  const subject = cleanupMessage(commit.subject);

  if (commit.type === 'feat') {
    return `The ${scope}surface picked up a more complete version of ${subject}, making the shipped experience easier to notice and use.`;
  }

  if (commit.type === 'fix') {
    return `We tightened the ${scope}experience around ${subject}, reducing friction in the moments users were most likely to feel it.`;
  }

  if (commit.type === 'perf') {
    return `Performance work landed around ${subject}, keeping the ${scope}experience snappier under real usage.`;
  }

  return `This shipped work touched ${subject} and contributes to the overall polish of the product.`;
}

function cleanupMessage(subject: string) {
  const withoutPrefix = subject.replace(/^[a-zA-Z]+(?:\([^)]+\))?!?: /, '');
  return withoutPrefix
    .replaceAll('-', ' ')
    .replaceAll(/_/g, ' ')
    .replace(/\bapi\b/gi, 'API')
    .replace(/\bui\b/gi, 'UI')
    .trim();
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function describeWindow(index: number) {
  if (index === 0) {
    return 'This week';
  }
  if (index === 1) {
    return 'Last week';
  }
  return `${index + 1} weeks back`;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getWeekKey(isoDate: string) {
  const date = new Date(isoDate);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );

  return `${date.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
}

function parseFlag(flag: string) {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return null;
  }

  return process.argv[index + 1] ?? null;
}

function inferProductName(repoPath: string) {
  return path.basename(path.resolve(process.cwd(), repoPath));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

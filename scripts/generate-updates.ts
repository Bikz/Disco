import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

interface DiscoConfig {
  productName: string;
  repoPath: string;
  siteUrl?: string;
  includeSources?: boolean;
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
  includeSources: true,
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
  const outputPath = resolveOutputPath();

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

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(payload, null, 2));

  console.log(
    `Generated ${entries.length} Disco update entries from ${visibleCommits.length} visible commits in ${repoPath}`,
  );
}

async function loadConfig(): Promise<DiscoConfig> {
  const repoArg = parseFlag('--repo');
  const explicitConfigPath = path.join(process.cwd(), 'disco.config.json');
  const exampleConfigPath = path.join(
    process.cwd(),
    'disco.config.example.json',
  );

  for (const candidate of [explicitConfigPath, exampleConfigPath]) {
    try {
      const json = JSON.parse(await readFile(candidate, 'utf8'));
      const merged = {
        ...DEFAULT_CONFIG,
        ...json,
        bundling: {
          ...DEFAULT_CONFIG.bundling,
          ...(json.bundling ?? {}),
        },
      };
      return applyCliOverrides(merged, repoArg);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        continue;
      }

      throw error;
    }
  }

  return applyCliOverrides(DEFAULT_CONFIG, repoArg);
}

function resolveRepoPath(config: DiscoConfig) {
  return path.resolve(process.cwd(), config.repoPath);
}

function resolveOutputPath() {
  const outArg = parseFlag('--out');
  if (outArg) {
    return path.resolve(process.cwd(), outArg);
  }

  return path.join(process.cwd(), 'src/data/generated-updates.json');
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
      '--no-merges',
    ],
    { encoding: 'utf8' },
  );

  if (result.status !== 0) {
    throw new Error(result.stderr || `git log failed for ${repoPath}`);
  }

  const commits = result.stdout
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(parseCommitRecord);

  return commits.map((commit) => ({
    ...commit,
    files: listCommitFiles(repoPath, commit.hash),
  }));
}

function parseCommitRecord(rawRecord: string): GitCommit {
  const [meta] = rawRecord.split('\n');
  const [hash, subject, author, committedAt, body] = meta.split('\x1f');
  const { type, scope } = parseSubject(subject);

  return {
    hash,
    subject,
    body: body?.trim() ?? '',
    author,
    committedAt,
    files: [],
    type,
    scope,
  };
}

function listCommitFiles(repoPath: string, hash: string) {
  const result = spawnSync(
    'git',
    ['-C', repoPath, 'show', '--pretty=format:', '--name-only', hash],
    { encoding: 'utf8' },
  );

  if (result.status !== 0) {
    return [];
  }

  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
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
    .map(([key, group], index) => buildEntry(key, group, index, config));
}

function buildEntry(
  groupKey: string,
  commits: GitCommit[],
  index: number,
  config: DiscoConfig,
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
    sources:
      config.includeSources === false
        ? []
        : customerCommits.map((commit) => ({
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
  const lead = formatThemeTitle(themes);

  if (momentum === 'steady') {
    return `${lead} improvements`;
  }

  return `${lead} updates`;
}

function buildSummary(themes: string[], commits: GitCommit[]) {
  const area =
    themes.length > 0
      ? `${themes.slice(0, 2).join(' and ').toLowerCase()} work`
      : 'customer-facing product work';
  const featCount = commits.filter((commit) => commit.type === 'feat').length;
  const fixCount = commits.filter((commit) => commit.type === 'fix').length;

  if (featCount > fixCount) {
    return `This period focused on ${area}, with ${commits.length} customer-visible changes landing across the product.`;
  }

  return `This period focused on ${area}, with ${commits.length} customer-visible changes improving quality and day-to-day workflows.`;
}

function rewriteHeadline(commit: GitCommit) {
  return deriveNarrative(commit).headline;
}

function rewriteDetail(commit: GitCommit) {
  const narrative = deriveNarrative(commit);
  const scope = describeScope(commit.scope);

  if (commit.type === 'feat') {
    return `On the ${scope} surface, ${narrative.clause}.`;
  }

  if (commit.type === 'fix') {
    return `On the ${scope} surface, ${narrative.clause}, which makes the shipped flow feel steadier.`;
  }

  if (commit.type === 'perf') {
    return `On the ${scope} surface, ${narrative.clause}, which keeps the experience snappier under real usage.`;
  }

  return `On the ${scope} surface, ${narrative.clause}.`;
}

function cleanupMessage(subject: string) {
  const withoutPrefix = subject.replace(/^[a-zA-Z]+(?:\([^)]+\))?!?: /, '');
  return withoutPrefix
    .replaceAll(/_/g, ' ')
    .replace(/\bdrag-drop\b/gi, 'drag and drop')
    .replace(/\bone-click\b/gi, 'one-click')
    .replace(/\bapi\b/gi, 'API')
    .replace(/\bui\b/gi, 'UI')
    .replace(/\bcim\b/gi, 'CIM')
    .trim();
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function deriveNarrative(commit: GitCommit) {
  const message = cleanupMessage(commit.subject).toLowerCase();
  let headline = message;
  let clause = message;

  const rules: Array<{
    regex: RegExp;
    build: (match: RegExpExecArray) => { headline: string; clause: string };
  }> = [
    {
      regex: /^render (.+) as (.+)$/,
      build: (match) => ({
        headline: `${match[1]} now render as ${match[2]}`,
        clause: `${match[1]} now render as ${match[2]}`,
      }),
    },
    {
      regex: /^streamline (.+)$/,
      build: (match) => ({
        headline: `${match[1]} feels smoother`,
        clause: `${match[1]} feels smoother`,
      }),
    },
    {
      regex: /^clarify (.+)$/,
      build: (match) => ({
        headline: `${match[1]} ${chooseBeVerb(match[1])} clearer`,
        clause: `${match[1]} ${chooseBeVerb(match[1])} clearer`,
      }),
    },
    {
      regex: /^improve (.+) readability$/,
      build: (match) => ({
        headline: `${match[1]} is easier to read`,
        clause: `${match[1]} is easier to read`,
      }),
    },
    {
      regex: /^improve (.+)$/,
      build: (match) => ({
        headline: `${match[1]} feels better`,
        clause: `${match[1]} feels better`,
      }),
    },
    {
      regex: /^auto-?open (.+)$/,
      build: (match) => ({
        headline: `${match[1]} now opens automatically`,
        clause: `${match[1]} now opens automatically`,
      }),
    },
    {
      regex: /^make (.+) configurable$/,
      build: (match) => ({
        headline: `${match[1]} can now be configured`,
        clause: `${match[1]} can now be configured`,
      }),
    },
    {
      regex: /^expose (.+) in (.+)$/,
      build: (match) => ({
        headline: `${match[1]} now show up in ${match[2]}`,
        clause: `${match[1]} now show up in ${match[2]}`,
      }),
    },
    {
      regex: /^add (.+)$/,
      build: (match) => ({
        headline: `added ${match[1]}`,
        clause: `there is now ${match[1]}`,
      }),
    },
    {
      regex: /^launch (.+)$/,
      build: (match) => ({
        headline: `${match[1]} is now live`,
        clause: `${match[1]} is now live`,
      }),
    },
    {
      regex: /^auto-scroll (.+)$/,
      build: (match) => ({
        headline: `${match[1]} now auto-scrolls`,
        clause: `${match[1]} now auto-scrolls`,
      }),
    },
    {
      regex: /^implement (.+)$/,
      build: (match) => ({
        headline: `added ${match[1]}`,
        clause: `there is now ${match[1]}`,
      }),
    },
    {
      regex: /^recover (.+)$/,
      build: (match) => ({
        headline: `${match[1]} recovers more reliably`,
        clause: `${match[1]} recovers more reliably`,
      }),
    },
    {
      regex: /^restore (.+)$/,
      build: (match) => ({
        headline: `${match[1]} is restored`,
        clause: `${match[1]} is restored`,
      }),
    },
    {
      regex: /^increase (.+)$/,
      build: (match) => ({
        headline: `raised ${match[1]}`,
        clause: `${match[1]} is raised`,
      }),
    },
    {
      regex: /^merge (.+)$/,
      build: (match) => ({
        headline: `combined ${match[1]}`,
        clause: `${match[1]} is consolidated`,
      }),
    },
    {
      regex: /^keep (.+)$/,
      build: (match) => ({
        headline: `${match[1]} stays focused`,
        clause: `${match[1]} stays focused`,
      }),
    },
    {
      regex: /^stop (.+)$/,
      build: (match) => ({
        headline: `${match[1]} no longer gets in the way`,
        clause: `${match[1]} no longer gets in the way`,
      }),
    },
  ];

  for (const rule of rules) {
    const match = rule.regex.exec(message);
    if (match) {
      const result = rule.build(match);
      headline = result.headline;
      clause = result.clause;
      break;
    }
  }

  if (headline === message && commit.type === 'feat') {
    headline = `added ${message}`;
    clause = `there is now ${message}`;
  } else if (headline === message && commit.type === 'fix') {
    headline = message;
    clause = `${message} now works more reliably`;
  }

  return {
    headline: restoreProductCasing(capitalize(headline)),
    clause: restoreProductCasing(clause),
  };
}

function describeScope(scope: string | null) {
  if (scope === 'web') {
    return 'web app';
  }
  if (scope === 'api') {
    return 'analysis pipeline';
  }
  if (scope === 'upload') {
    return 'upload flow';
  }
  if (scope === 'companies') {
    return 'company workflow';
  }
  if (scope === 'monitoring') {
    return 'monitoring';
  }
  if (scope === 'auth') {
    return 'sign-in';
  }
  if (scope === 'pipeline') {
    return 'pipeline';
  }
  return 'product';
}

function chooseBeVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers)\b/.test(value)
    ? 'are'
    : 'is';
}

function restoreProductCasing(value: string) {
  return value
    .replace(/\bdealscan\b/gi, 'DealScan')
    .replace(/\bgemini\b/gi, 'Gemini')
    .replace(/\bjson\b/g, 'JSON')
    .replace(/\bcsv\b/g, 'CSV')
    .replace(/\bcim\b/gi, 'CIM');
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

function parseNumberFlag(flag: string) {
  const value = parseFlag(flag);
  if (!value) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function applyCliOverrides(
  config: DiscoConfig,
  repoArg: string | null,
): DiscoConfig {
  const repoPath = repoArg ?? config.repoPath;
  const productName =
    parseFlag('--product-name') ??
    (repoArg ? inferProductName(repoArg) : config.productName);
  const days = parseNumberFlag('--days');
  const maxEntries = parseNumberFlag('--max-entries');

  return {
    ...config,
    repoPath,
    productName,
    includeSources: !hasFlag('--omit-sources'),
    bundling: {
      ...config.bundling,
      ...(days ? { days } : {}),
      ...(maxEntries ? { maxEntries } : {}),
    },
  };
}

function hasFlag(flag: string) {
  return process.argv.includes(flag);
}

function formatThemeTitle(themes: string[]) {
  const visibleThemes = themes.slice(0, 2);

  if (visibleThemes.length === 0) {
    return 'Product';
  }

  if (visibleThemes.length === 1) {
    return visibleThemes[0];
  }

  return `${visibleThemes[0]} and ${visibleThemes[1]}`;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

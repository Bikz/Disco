import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI, type Schema, Type } from '@google/genai';

type BundlingMode = 'deploy' | 'weekly';
type DiscoEntryKind = 'Improvement' | 'New' | 'Performance';

interface DiscoConfig {
  productName: string;
  repoPath: string;
  siteUrl?: string;
  includeSources?: boolean;
  webhookUrl?: string;
  webhookFormat?: 'slack' | 'discord';
  bundling?: {
    mode?: BundlingMode;
    days?: number;
    maxEntries?: number;
  };
  filters?: {
    customerPathHints?: string[];
    nonCustomerPathHints?: string[];
    internalPathHints?: string[];
    excludedSubjectHints?: string[];
    internalSubjectHints?: string[];
    userFacingRefactorHints?: string[];
    visibleExceptions?: string[];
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
  kind: DiscoEntryKind;
  themes: string[];
  highlights: Array<{ headline: string; detail: string }>;
  dayTitle?: string;
  dayDescription?: string;
  sources: Array<{
    hash: string;
    subject: string;
    committedAt: string;
    type: string;
    scope: string | null;
  }>;
}

interface NarrativeDraft {
  title: string;
  changeSentence: string;
  impactSentence?: string;
  highlights?: Array<{ headline: string; detail: string }>;
}

interface DiscoFeed {
  product: {
    name: string;
    targetRepo: string;
    generatedAt: string;
  };
  overview: {
    entries: number;
    commitsConsidered: number;
    customerVisibleCommits: number;
    shippingIntensity: string;
    mode?: BundlingMode;
  };
  entries: DiscoEntry[];
}

interface VisibilityRules {
  customerPathHints: string[];
  nonCustomerPathHints: string[];
  internalPathHints: string[];
  excludedSubjectHints: RegExp[];
  internalSubjectHints: RegExp[];
  userFacingRefactorHints: RegExp[];
  visibleExceptions: RegExp[];
}

const DEFAULT_CONFIG: DiscoConfig = {
  productName: 'Disco Demo',
  repoPath: '../DealScan',
  includeSources: true,
  webhookFormat: 'slack',
  bundling: {
    mode: 'deploy',
    days: 150,
    maxEntries: 36,
  },
  filters: {
    customerPathHints: [
      'apps/web/src',
      'src/pages',
      'src/features',
      'src/routes',
      'src/components',
      'src/services',
    ],
    nonCustomerPathHints: [
      '__tests__',
      '.github/',
      'playwright',
      'vitest',
      'fixtures/',
      'migrations/',
      'docs/',
      'src/pages/admin',
      'apps/web/src/tests',
    ],
    internalPathHints: ['apps/api/prisma', 'packages/contracts'],
    excludedSubjectHints: [
      '\\bdebug(?:ging)?\\b',
      '\\blogging\\b',
      '\\bcleanup\\b',
      '\\binitialize\\b',
      '\\bimport .+ history\\b',
      '\\brequirements\\.txt\\b',
      '\\bworker build\\b',
      '\\btypescript errors?\\b',
      '\\benvschema\\b',
      '\\buuid generation\\b',
      '\\bduplicate files\\b',
      '\\badmin authorization\\b',
      '\\brole verification\\b',
      '\\bstorage bucket\\b',
      '\\bopenapi\\b',
      '\\bcors\\b',
      '\\bhelmet\\b',
      '\\blocalhost\\b',
      '\\btypescript\\b',
      '\\bpython syntax\\b',
      '\\bdirname\\b',
      '\\bdb\\.py\\b',
      '\\bworker bucket\\b',
      '\\bnyc3\\b',
      '\\btoken fetch\\b',
      '\\bprompt crud\\b',
      '\\bapi endpoints?\\b',
    ],
    internalSubjectHints: [
      '\\b(railway|prisma|pgbouncer|telemetry|metrics?|monitoring|journey|health checks?|monitoring config|schema refs?|metadata|resolver|verifier|migration|playbook|tracker)\\b',
    ],
    userFacingRefactorHints: [
      '(dashboard|layout|navigation|section nav|header|footer|summary|tab|compare|landing|onboarding|upload|chat|auth|status bar|banner|empty state|workflow|deal creation)',
    ],
    visibleExceptions: [
      '(dashboard|upload|document|summary|auth|sign-?in|chat|compare|export|report|redirect|empty state|tab|header|footer|onboarding|company|deal|analysis completion|status bar)',
      'public status',
    ],
  },
};

const IGNORED_TYPES = new Set([
  'docs',
  'chore',
  'build',
  'ci',
  'test',
  'style',
]);
const USER_FACING_TYPES = new Set(['feat', 'fix', 'perf']);

async function main() {
  const config = await loadConfig();
  const visibilityRules = getVisibilityRules(config);
  const repoPath = resolveRepoPath(config);
  const commits = await collectCommits(repoPath, config);
  const visibleCommits = commits.filter((commit) =>
    isCustomerVisible(commit, visibilityRules),
  );
  const entries = bundleCommits(visibleCommits, config);
  const outputPath = resolveOutputPath();
  await enrichWithAI(entries, config, outputPath);

  const payload: DiscoFeed = {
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
      mode: config.bundling?.mode ?? 'deploy',
    },
    entries,
  };

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(payload, null, 2));
  await deliverWebhook(payload, config);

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
        filters: {
          ...DEFAULT_CONFIG.filters,
          ...(json.filters ?? {}),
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

function getVisibilityRules(config: DiscoConfig): VisibilityRules {
  const filters = config.filters ?? {};

  return {
    customerPathHints: filters.customerPathHints ?? [],
    nonCustomerPathHints: filters.nonCustomerPathHints ?? [],
    internalPathHints: filters.internalPathHints ?? [],
    excludedSubjectHints: compilePatterns(filters.excludedSubjectHints),
    internalSubjectHints: compilePatterns(filters.internalSubjectHints),
    userFacingRefactorHints: compilePatterns(filters.userFacingRefactorHints),
    visibleExceptions: compilePatterns(filters.visibleExceptions),
  };
}

function compilePatterns(patterns?: string[]): RegExp[] {
  return (patterns ?? []).map((pattern) => new RegExp(pattern, 'i'));
}

async function collectCommits(
  repoPath: string,
  config: DiscoConfig,
): Promise<GitCommit[]> {
  const days = config.bundling?.days ?? 120;
  const maxEntries = config.bundling?.maxEntries ?? 36;
  const mode = config.bundling?.mode ?? 'deploy';
  const maxCount = maxEntries * (mode === 'deploy' ? 4 : 14);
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

function isCustomerVisible(commit: GitCommit, rules: VisibilityRules) {
  if (IGNORED_TYPES.has(commit.type)) {
    return false;
  }

  if (
    commit.subject.length > 160 ||
    (commit.subject.match(/\b(?:feat|fix|refactor|chore|docs|test)\(/g) ?? [])
      .length > 1
  ) {
    return false;
  }

  const searchable = `${commit.subject} ${commit.files.join(' ')}`;

  if (looksInternal(commit, searchable, rules)) {
    return false;
  }

  if (commit.type === 'refactor' && !isUserFacingRefactor(searchable, rules)) {
    return false;
  }

  const relevantFiles = commit.files.filter(
    (file) => !rules.nonCustomerPathHints.some((hint) => file.includes(hint)),
  );

  if (relevantFiles.length === 0) {
    return USER_FACING_TYPES.has(commit.type);
  }

  if (USER_FACING_TYPES.has(commit.type)) {
    return true;
  }

  return relevantFiles.some((file) =>
    rules.customerPathHints.some((hint) => file.includes(hint)),
  );
}

function looksInternal(
  commit: GitCommit,
  searchable: string,
  rules: VisibilityRules,
) {
  if (rules.excludedSubjectHints.some((hint) => hint.test(commit.subject))) {
    return true;
  }

  if (
    rules.internalSubjectHints.some((hint) => hint.test(searchable)) &&
    !hasVisibleException(searchable, rules)
  ) {
    return true;
  }

  if (
    commit.files.length > 0 &&
    commit.files.every((file) =>
      rules.internalPathHints.some((hint) => file.includes(hint)),
    )
  ) {
    return true;
  }

  return false;
}

function hasVisibleException(value: string, rules: VisibilityRules) {
  return rules.visibleExceptions.some((hint) => hint.test(value));
}

function isUserFacingRefactor(value: string, rules: VisibilityRules) {
  return rules.userFacingRefactorHints.some((hint) => hint.test(value));
}

// ---------------------------------------------------------------------------
// AI enrichment
// ---------------------------------------------------------------------------

function getSystemPrompt(productName: string) {
  return `You write the public changelog for ${productName}.

Your job is to read a list of raw git commits and synthesize them into a polished, customer-facing changelog for that day. You are writing for end-users, not developers. 

Changelog Best Practices & Rules:
1. COMBINE REDUNDANT WORK: If there are multiple commits about the same feature, combine them into a SINGLE bullet point. Do not list every commit as a separate feature.
2. WHO DOES WHAT: Be extremely careful not to confuse system changes with user features. Do not tell the user they can do something unless it's an actual button or feature they can click.
3. FOCUS ON USER VALUE: Instead of "Refactored analysis pipeline", say "Analysis runs are now faster and more reliable". 
4. SKIP META-NOISE: If a commit is purely internal (e.g. "update CI workflow", "bump dependencies", "fix linting"), completely ignore it.
5. TONE: Sound like a thoughtful human product person. Concrete, active voice, short sentences. Skip buzzwords like "thrilled" or "delighted".
6. FORMAT: Keep each bullet to 1–2 sentences max. 
7. DAY SUMMARY: The \`dayTitle\` should be ≤8 words, describing the major theme of the day (e.g., "Faster Analysis and Dashboard Upgrades"). The \`dayDescription\` should be 1–2 intro sentences framing what shipped.

EXAMPLES:

BAD:
- New Dashboard Grouping Features. You can now group entries by day, remove timestamps, and merge same-day entries. (User cannot actually do this, it was a system change)
- Added new AI day descriptions.
- Added day group titles to UI.
- Simplified changelog layout.

GOOD:
- Public Changelog Improvements. The changelog is now organized by day for easier reading, and features AI-generated daily summaries so you can catch up on updates faster. (Combined redundant commits, correctly framed system changes)

BAD:
- Fixed an edge case where analysis runs failed on certain empty files.
- Improved Analysis Reliability. We fixed several edge cases ensuring a smoother workflow.

GOOD:
- More reliable analysis. Analyis runs are now more resilient when processing empty or malformed files.`;
}

async function enrichWithAI(
  entries: DiscoEntry[],
  config: DiscoConfig,
  outputPath: string,
): Promise<void> {
  // Load existing feed to use as a cache layer for day groups that haven't changed
  const cachedDays = new Map<string, DiscoEntry[]>();
  try {
    const rawFeed = await readFile(outputPath, 'utf-8');
    const existingData = JSON.parse(rawFeed) as Partial<DiscoFeed>;
    if (existingData && Array.isArray(existingData.entries)) {
      for (const entry of existingData.entries) {
        if (!isCachedEntry(entry)) continue;
        const day = getDayKey(entry.shippedAt);
        const group = cachedDays.get(day) ?? [];
        group.push(entry);
        cachedDays.set(day, group);
      }
    }
  } catch (_err) {
    // File doesn't exist or is invalid JSON; proceed with empty cache
  }

  // Group incoming entries by calendar day
  const dayMap = new Map<string, DiscoEntry[]>();
  for (const entry of entries) {
    const key = getDayKey(entry.shippedAt);
    const group = dayMap.get(key) ?? [];
    group.push(entry);
    dayMap.set(key, group);
  }

  // Skip Gemini generation for day groups whose underlying commits haven't changed
  let matchedCacheCount = 0;
  for (const [dayKey, currentGroup] of dayMap.entries()) {
    const cachedGroup = cachedDays.get(dayKey);
    if (!cachedGroup) continue;

    // A day is "unchanged" if it has exactly the same commit IDs
    const currentIds = currentGroup
      .map((e) => e.id)
      .sort()
      .join(',');
    const cachedIds = cachedGroup
      .map((e) => e.id)
      .sort()
      .join(',');

    if (currentIds === cachedIds) {
      // Delta matches! Copy the AI-generated titles/summaries over and remove from the Gemini queue
      for (const currentEntry of currentGroup) {
        const match = cachedGroup.find(
          (cachedEntry) => cachedEntry.id === currentEntry.id,
        );
        if (match) {
          currentEntry.title = match.title ?? currentEntry.title;
          currentEntry.summary = match.summary ?? currentEntry.summary;
          currentEntry.dayTitle = match.dayTitle;
          currentEntry.dayDescription = match.dayDescription;
        }
      }
      dayMap.delete(dayKey);
      matchedCacheCount++;
    }
  }

  console.log(`Reused ${matchedCacheCount} unmodified day groups from cache.`);

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_KEY;
  if (!apiKey) {
    console.log(
      'No GOOGLE_GENERATIVE_AI_KEY found — skipping AI enrichment for remaining days.',
    );
    return;
  }

  console.log(`Enriching remaining ${dayMap.size} day groups with Gemini...`);

  const ai = new GoogleGenAI({ apiKey });

  // Process days in parallel (up to 5 at a time to avoid rate limits)
  const dayKeys = [...dayMap.keys()];
  const chunkSize = 5;

  for (let i = 0; i < dayKeys.length; i += chunkSize) {
    const chunk = dayKeys.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async (dayKey) => {
        const group = dayMap.get(dayKey);
        if (!group) {
          return;
        }
        try {
          await enrichDayGroup(ai, dayKey, group, config.productName);
        } catch (err) {
          console.warn(`AI enrichment failed for ${dayKey}:`, err);
        }
      }),
    );
  }

  console.log('AI enrichment complete.');
}

function isCachedEntry(
  entry: Partial<DiscoEntry> | undefined,
): entry is DiscoEntry {
  return Boolean(
    entry &&
      typeof entry.id === 'string' &&
      typeof entry.title === 'string' &&
      typeof entry.summary === 'string' &&
      typeof entry.shippedAt === 'string' &&
      Array.isArray(entry.themes) &&
      Array.isArray(entry.highlights) &&
      Array.isArray(entry.sources),
  );
}

interface AIDayResult {
  dayTitle: string;
  dayDescription: string;
  entries: Array<{ id: string; title: string; summary: string }>;
}

async function enrichDayGroup(
  ai: GoogleGenAI,
  dayKey: string,
  entries: DiscoEntry[],
  productName: string,
): Promise<void> {
  // Deduplicate by title to keep the prompt clean
  const seen = new Set<string>();
  const uniqueEntries = entries.filter((e) => {
    const key = e.title.toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const entryLines = uniqueEntries
    .map((e, i) => {
      const rawSubjects = e.sources
        .map((s) => `    git: ${s.subject}`)
        .join('\n');
      return `${i + 1}. [id: ${e.id.slice(0, 7)}] ${e.title} — ${e.summary}${rawSubjects ? `\n${rawSubjects}` : ''}`;
    })
    .join('\n');

  const userMessage = `Date: ${dayKey}\n\nChanges shipped today:\n${entryLines}`;

  const responseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      dayTitle: { type: Type.STRING },
      dayDescription: { type: Type.STRING },
      entries: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['id', 'title', 'summary'],
        },
      },
    },
    required: ['dayTitle', 'dayDescription', 'entries'],
  };

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: userMessage,
    config: {
      systemInstruction: getSystemPrompt(productName),
      responseMimeType: 'application/json',
      responseSchema,
    },
  });

  const raw = response.text;
  if (!raw) return;

  let result: AIDayResult;
  try {
    result = JSON.parse(raw) as AIDayResult;
  } catch {
    console.warn(`Failed to parse AI response for ${dayKey}`);
    return;
  }

  // Apply dayTitle and dayDescription to all entries in the day (including dupes)
  for (const entry of entries) {
    if (result.dayTitle) entry.dayTitle = result.dayTitle;
    if (result.dayDescription) entry.dayDescription = result.dayDescription;
  }

  // Apply rewritten title/summary to matching entries by id prefix
  if (Array.isArray(result.entries)) {
    for (const aiEntry of result.entries) {
      const match = entries.find((e) => e.id.startsWith(aiEntry.id));
      if (match && aiEntry.title) {
        match.title = aiEntry.title;
        match.summary = aiEntry.summary;
      }
    }
  }
}

async function deliverWebhook(
  payload: DiscoFeed,
  config: DiscoConfig,
): Promise<void> {
  if (!config.webhookUrl) {
    return;
  }

  const format = resolveWebhookFormat(config);
  if (!format) {
    console.warn(
      'Skipping webhook delivery because the webhook format could not be inferred. Set `webhookFormat` to `slack` or `discord`.',
    );
    return;
  }

  const body =
    format === 'discord'
      ? buildDiscordWebhookBody(payload, config)
      : buildSlackWebhookBody(payload, config);

  try {
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.warn(
        `Webhook delivery failed with ${response.status}: ${errorText.slice(0, 300)}`,
      );
      return;
    }

    console.log(`Delivered changelog to ${format} webhook.`);
  } catch (error) {
    console.warn('Webhook delivery failed:', error);
  }
}

function resolveWebhookFormat(config: DiscoConfig) {
  if (config.webhookFormat) {
    return config.webhookFormat;
  }

  if (!config.webhookUrl) {
    return null;
  }

  if (/discord(?:app)?\.com\/api\/webhooks/i.test(config.webhookUrl)) {
    return 'discord';
  }

  if (/hooks\.slack\.com\/services/i.test(config.webhookUrl)) {
    return 'slack';
  }

  return null;
}

function buildSlackWebhookBody(payload: DiscoFeed, config: DiscoConfig) {
  const lines = buildWebhookLines(payload, config);

  return {
    text: lines.join('\n'),
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `${payload.product.name} changelog update`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: lines.join('\n'),
        },
      },
    ],
  };
}

function buildDiscordWebhookBody(payload: DiscoFeed, config: DiscoConfig) {
  const lines = buildWebhookLines(payload, config);

  return {
    content: lines.join('\n'),
  };
}

function buildWebhookLines(payload: DiscoFeed, config: DiscoConfig) {
  const newestEntry = payload.entries[0];
  const groupedEntries = groupEntriesByDay(payload.entries);
  const headline =
    newestEntry?.dayTitle ??
    newestEntry?.title ??
    `${payload.product.name} shipped updates`;
  const lines = [
    `*${payload.product.name} changelog update*`,
    `${headline} (${payload.overview.entries} entries)`,
  ];

  if (newestEntry?.dayDescription) {
    lines.push(newestEntry.dayDescription);
  }

  for (const [dayKey, entries] of groupedEntries.slice(0, 3)) {
    lines.push(``);
    lines.push(`*${formatWebhookDay(dayKey)}*`);
    for (const entry of entries.slice(0, 4)) {
      lines.push(`- ${entry.title}: ${entry.summary}`);
    }
  }

  if (config.siteUrl) {
    lines.push('');
    lines.push(`Read more: ${config.siteUrl}`);
  }

  return lines;
}

function groupEntriesByDay(entries: DiscoEntry[]) {
  const grouped = new Map<string, DiscoEntry[]>();

  for (const entry of entries) {
    const dayKey = getDayKey(entry.shippedAt);
    const group = grouped.get(dayKey) ?? [];
    group.push(entry);
    grouped.set(dayKey, group);
  }

  return [...grouped.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

function formatWebhookDay(dayKey: string) {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

// ---------------------------------------------------------------------------
// Bundling
// ---------------------------------------------------------------------------

function bundleCommits(
  commits: GitCommit[],
  config: DiscoConfig,
): DiscoEntry[] {
  const mode = config.bundling?.mode ?? 'deploy';
  const maxEntries = config.bundling?.maxEntries ?? 36;

  if (mode === 'weekly') {
    return bundleWeekly(commits, config, maxEntries);
  }

  const entries = commits
    .slice(0, maxEntries)
    .map((commit) => buildDeployEntry(commit, config));
  stampDayTitles(entries);
  return entries;
}

function bundleWeekly(
  commits: GitCommit[],
  config: DiscoConfig,
  maxEntries: number,
): DiscoEntry[] {
  const groups = new Map<string, GitCommit[]>();

  for (const commit of commits) {
    const groupKey = getWeekKey(commit.committedAt);
    const group = groups.get(groupKey) ?? [];
    group.push(commit);
    groups.set(groupKey, group);
  }

  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, maxEntries)
    .map(([groupKey, group], index) =>
      buildWeeklyEntry(groupKey, group, index, config),
    );
}

function buildDeployEntry(commit: GitCommit, config: DiscoConfig): DiscoEntry {
  const narrative = rewriteCommitNarrative(commit);
  const themes = inferThemes([commit]);

  return {
    id: commit.hash,
    title: narrative.title,
    summary: narrative.summary,
    shippedAt: commit.committedAt,
    kind: inferKind(commit),
    themes,
    highlights: narrative.highlights,
    sources:
      config.includeSources === false
        ? []
        : [
            {
              hash: commit.hash.slice(0, 7),
              subject: commit.subject,
              committedAt: commit.committedAt,
              type: commit.type,
              scope: commit.scope,
            },
          ],
  };
}

function buildWeeklyEntry(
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
  const leadCommits = ordered.slice(0, 3);
  const featCount = ordered.filter((commit) => commit.type === 'feat').length;
  const fixCount = ordered.filter((commit) => commit.type === 'fix').length;

  return {
    id: `${groupKey}-${slugify(themes.join('-') || `update-${index + 1}`)}`,
    title:
      featCount > fixCount
        ? `${formatThemeTitle(themes)} shipped forward`
        : `${formatThemeTitle(themes)} kept getting sharper`,
    summary: buildWeeklySummary(themes, ordered),
    shippedAt,
    kind: featCount > fixCount ? 'New' : 'Improvement',
    themes,
    highlights: leadCommits.map((commit) => {
      const narrative = rewriteCommitNarrative(commit);
      return {
        headline: narrative.title,
        detail: narrative.summary,
      };
    }),
    sources:
      config.includeSources === false
        ? []
        : leadCommits.map((commit) => ({
            hash: commit.hash.slice(0, 7),
            subject: commit.subject,
            committedAt: commit.committedAt,
            type: commit.type,
            scope: commit.scope,
          })),
  };
}

function getDayKey(isoDate: string): string {
  const d = new Date(isoDate);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Build a friendly group title for a day's worth of entries. */
function buildDayTitle(entries: DiscoEntry[]): string {
  // Collect unique themes across all entries (order by frequency)
  const themeCounts = new Map<string, number>();
  for (const e of entries) {
    for (const t of e.themes) {
      themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1);
    }
  }
  const topThemes = [...themeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => t);

  const hasNew = entries.some((e) => e.kind === 'New');
  const hasPerf = entries.some((e) => e.kind === 'Performance');
  const allImprovement = entries.every((e) => e.kind === 'Improvement');

  const areaPhrase =
    topThemes.length === 1
      ? topThemes[0]
      : topThemes.length === 2
        ? `${topThemes[0]} and ${topThemes[1]}`
        : `${topThemes[0]}, ${topThemes[1]}, and ${topThemes[2]}`;

  if (hasNew && entries.length === 1) {
    return entries[0].title;
  }

  if (hasNew) {
    return `New capabilities shipped for ${areaPhrase}`;
  }

  if (hasPerf) {
    return `${areaPhrase} got faster`;
  }

  if (allImprovement) {
    return `${areaPhrase} improved`;
  }

  return `Updates to ${areaPhrase}`;
}

/**
 * For deploy-mode entries, group by calendar day and write a shared
 * `dayTitle` onto each entry so the frontend can display one heading
 * per day group.
 */
function stampDayTitles(entries: DiscoEntry[]): void {
  // Group entries by calendar day (in the entry's local offset)
  const dayMap = new Map<string, DiscoEntry[]>();
  for (const entry of entries) {
    const key = getDayKey(entry.shippedAt);
    const group = dayMap.get(key) ?? [];
    group.push(entry);
    dayMap.set(key, group);
  }

  // Compute and stamp dayTitle onto every entry in each group
  for (const group of dayMap.values()) {
    // Deduplicate by title before generating the group label
    const dedupedTitles = new Set(group.map((e) => e.title.toLowerCase()));
    const isAllSame = dedupedTitles.size === 1 && group.length > 1;

    // If every entry on this day has the same title, the group title
    // IS the entry title — no need for a separate label
    const dayTitle = isAllSame ? group[0].title : buildDayTitle(group);
    for (const entry of group) {
      entry.dayTitle = dayTitle;
    }
  }
}

function buildWeeklySummary(themes: string[], commits: GitCommit[]) {
  const leadArea =
    themes.length > 0 ? formatThemeTitle(themes).toLowerCase() : 'core product';
  const featCount = commits.filter((commit) => commit.type === 'feat').length;

  if (featCount >= Math.max(2, Math.floor(commits.length / 3))) {
    return `This stretch added new surface area across ${leadArea}, while also tightening the product around the edges.`;
  }

  return `This stretch focused on sharpening ${leadArea} so the product feels steadier, clearer, and easier to use day to day.`;
}

function rewriteCommitNarrative(commit: GitCommit) {
  const cleaned = cleanupMessage(commit.subject);
  const normalized = normalizeForMatch(cleaned);
  const area = describeSurface(commit);
  const specific = rewriteSpecificCommit(normalized);
  const draft =
    specific ??
    (isTechnicalMessage(normalized)
      ? rewriteTechnicalCommit(commit, area)
      : rewriteGenericCommit(commit, cleaned, area));
  const impact =
    draft.impactSentence ?? inferImpactSentence(commit, area, normalized);

  return {
    title: finalizeTitle(draft.title),
    summary: [ensureSentence(draft.changeSentence), ensureSentence(impact)]
      .filter(Boolean)
      .join(' '),
    highlights: draft.highlights ?? [],
  };
}

function rewriteSpecificCommit(normalized: string): NarrativeDraft | null {
  const build = (
    regex: RegExp,
    builder: (match: RegExpExecArray) => NarrativeDraft,
  ) => {
    const match = regex.exec(normalized);
    return match ? builder(match) : null;
  };

  return (
    build(/^render (.+) as prose$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} read more naturally`,
        changeSentence: `${target} now render as plain prose instead of nested summary blocks`,
        impactSentence:
          'That makes longer answers easier to scan without feeling like raw structured output.',
      };
    }) ??
    build(/^streamline (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseFeelVerb(target)} smoother`,
        changeSentence: `The ${target} now ${chooseMoveVerb(target)} more cleanly from one step to the next`,
      };
    }) ??
    build(/^expose (.+) in (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const surface = humanizeTarget(match[2]);
      return {
        title: `${target} ${chooseShowVerb(target)} up in ${surface}`,
        changeSentence: `${capitalizeSentence(target)} now ${chooseShowVerb(target)} up in ${surface}`,
      };
    }) ??
    build(/^include (.+) in (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const surface = humanizeTarget(match[2]);
      return {
        title: `${target} ${chooseShowVerb(target)} up in ${surface}`,
        changeSentence: `${capitalizeSentence(target)} now ${chooseShowVerb(target)} up in ${surface}`,
      };
    }) ??
    build(/^show (.+) in (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const surface = humanizeTarget(match[2]);
      return {
        title: `${target} ${chooseShowVerb(target)} up in ${surface}`,
        changeSentence: `${capitalizeSentence(target)} now ${chooseShowVerb(target)} up in ${surface}`,
      };
    }) ??
    build(/^link (.+) to (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const destination = humanizeTarget(match[2]);
      return {
        title: `${target} link more directly`,
        changeSentence: `${capitalizeSentence(target)} now link directly to ${destination}`,
      };
    }) ??
    build(/^deep-link (.+) into (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const destination = humanizeTarget(match[2]);
      return {
        title: `${target} open in context`,
        changeSentence: `${capitalizeSentence(target)} now deep-link into ${destination}`,
      };
    }) ??
    build(/^auto-scroll (.+) to (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const destination = humanizeTarget(match[2]);
      return {
        title: `${target} scroll straight to ${destination}`,
        changeSentence: `${capitalizeSentence(target)} now auto-scroll to ${destination}`,
      };
    }) ??
    build(/^prioritize (.+) by (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const priority = humanizeTarget(match[2]);
      return {
        title: `${target} are ranked more clearly`,
        changeSentence: `${capitalizeSentence(target)} are now prioritized by ${priority}`,
      };
    }) ??
    build(/^clarify (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseBeVerb(target)} clearer`,
        changeSentence: `${capitalizeSentence(target)} ${chooseBeVerb(target)} now clearer when DealScan needs your attention`,
      };
    }) ??
    build(/^improve (.+) readability$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseBeVerb(target)} easier to read`,
        changeSentence: `${capitalizeSentence(target)} now ${chooseHaveVerb(target)} clearer contrast, hierarchy, and copy`,
        impactSentence:
          'That makes important states and next steps easier to understand at a glance.',
      };
    }) ??
    build(/^surface (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseBeVerb(target)} easier to spot`,
        changeSentence: `${capitalizeSentence(target)} ${chooseBeVerb(target)} now surfaced more clearly in the interface`,
      };
    }) ??
    build(/^fix (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} work more reliably`,
        changeSentence: `${capitalizeSentence(target)} now work more reliably across edge cases`,
      };
    }) ??
    build(/^preserve (.+) during (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      const context = humanizeTarget(match[2]);
      return {
        title: `${target} stay intact during recovery`,
        changeSentence: `${capitalizeSentence(target)} ${chooseBeVerb(target)} now preserved during ${context}`,
        impactSentence:
          'That means useful progress is less likely to disappear when DealScan needs to repair work in the background.',
      };
    }) ??
    build(/^auto-repair (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} can recover automatically`,
        changeSentence: `DealScan can now auto-repair ${target} in the background`,
        impactSentence:
          'That reduces the amount of manual cleanup needed when a run hits a recoverable issue.',
      };
    }) ??
    build(/^recover (.+) after deploy$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} recover cleanly after deploys`,
        changeSentence: `${capitalizeSentence(target)} now recover cleanly after a fresh deploy`,
        impactSentence:
          'That makes new builds feel less disruptive if you return to DealScan mid-session.',
      };
    }) ??
    build(/^recover (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} recover more reliably`,
        changeSentence: `${capitalizeSentence(target)} now recover more reliably when a flow needs a retry`,
      };
    }) ??
    (() => {
      const match = /^repair (.+)$/.exec(normalized);
      if (!match || isTechnicalMessage(match[1])) {
        return null;
      }

      const target = humanizeTarget(match[1]);
      return {
        title: `${target} work more reliably`,
        changeSentence: `${capitalizeSentence(target)} now work more reliably across edge cases`,
      };
    })() ??
    build(/^restore (.+) contrast$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseBeVerb(target)} easier to see`,
        changeSentence: `${capitalizeSentence(target)} now ${chooseHaveVerb(target)} stronger contrast in the interface`,
      };
    }) ??
    build(/^restore (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} are back`,
        changeSentence: `${capitalizeSentence(target)} are now restored in the product`,
      };
    }) ??
    (() => {
      const match = /^harden (.+)$/.exec(normalized);
      if (!match || isTechnicalMessage(match[1])) {
        return null;
      }

      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseBeVerb(target)} more resilient`,
        changeSentence: `${capitalizeSentence(target)} ${chooseBeVerb(target)} now more resilient in edge cases`,
      };
    })() ??
    build(/^stabilize (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseBehaveVerb(target)} more consistently`,
        changeSentence: `${capitalizeSentence(target)} ${chooseBehaveVerb(target)} more consistently across refreshes and state changes`,
      };
    }) ??
    build(/^parallelize (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} run faster`,
        changeSentence: `DealScan now runs ${target} in parallel instead of serially`,
        impactSentence:
          'That shortens wait times, especially on larger or more demanding analyses.',
      };
    }) ??
    build(/^run (.+) fully in parallel$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} now run in parallel`,
        changeSentence: `DealScan now runs ${target} fully in parallel`,
        impactSentence:
          'That helps analyses finish faster without asking you to change anything about your workflow.',
      };
    }) ??
    build(/^prewarm and reuse (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseStartVerb(target)} faster`,
        changeSentence: `DealScan now prewarms and reuses ${target} before more work begins`,
        impactSentence:
          'That cuts repeated setup overhead and helps larger documents move through analysis faster.',
      };
    }) ??
    build(/^compact (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} feels tighter`,
        changeSentence: `${capitalizeSentence(target)} now uses a more compact layout`,
        impactSentence:
          'That keeps the interface easier to scan without taking useful controls away.',
      };
    }) ??
    build(/^move section nav to right-side scroll rail$/, () => ({
      title: 'Section navigation is easier to follow',
      changeSentence:
        'Section navigation now lives in a right-side scroll rail that stays close while you read',
      impactSentence:
        'That makes it easier to move across long tabs without losing your place.',
    })) ??
    build(/^make section nav float while scrolling$/, () => ({
      title: 'Section navigation stays visible while you scroll',
      changeSentence:
        'Section navigation now stays visible as you move through longer dashboard tabs',
      impactSentence:
        'That keeps important sections within reach without forcing extra scrolling.',
    })) ??
    build(
      /^add floating section nav for multi-section dashboard tabs$/,
      () => ({
        title: 'Long dashboard tabs are easier to move through',
        changeSentence:
          'DealScan now adds floating section navigation on multi-section dashboard tabs',
        impactSentence:
          'That gives you a faster way to jump between sections in deeper analyses.',
      }),
    ) ??
    build(/^align summary section nav with canonical sections$/, () => ({
      title: 'Section navigation matches the page more closely',
      changeSentence:
        'Section navigation now lines up more closely with the sections you actually see on the page',
      impactSentence:
        'That makes moving around the dashboard feel more predictable.',
    })) ??
    build(/^make section nav visible on multi-section tabs$/, () => ({
      title: 'Section navigation shows up where it matters',
      changeSentence:
        'Section navigation now appears on multi-section tabs where it adds the most value',
    })) ??
    build(
      /^implement rendering and empty states for the new 10 dealscan dashboard tabs$/,
      () => ({
        title: 'New dashboard tabs feel complete from day one',
        changeSentence:
          "DealScan's new dashboard tabs now include both real render states and thoughtful empty states",
        impactSentence:
          'That makes the dashboard easier to explore even before every section has data.',
      }),
    ) ??
    build(/^add direct page drag and drop and one-click picker$/, () => ({
      title: 'Uploading documents is faster',
      changeSentence:
        'The upload flow now supports direct page drag and drop alongside a one-click picker',
      impactSentence:
        'That makes getting a new document into DealScan feel more immediate.',
    })) ??
    build(/^keep company onboarding to single upload surface$/, () => ({
      title: 'Company onboarding stays focused',
      changeSentence:
        'Company onboarding now keeps document upload in one clear surface instead of scattering the flow',
      impactSentence:
        'That makes it easier to understand the next step when you are adding a new deal.',
    })) ??
    build(/^stop selection render loop and harden delete cascade$/, () => ({
      title: 'Company selection feels steadier',
      changeSentence:
        'Company selection and deletion flows now behave more predictably behind the scenes',
      impactSentence:
        'That reduces frustrating edge-case glitches when you are managing a deal list.',
    })) ??
    build(/^auto-open new company upload and add drag and drop cim$/, () => ({
      title: 'New company uploads start more naturally',
      changeSentence:
        'New company uploads now open automatically and support drag-and-drop CIMs',
      impactSentence:
        'That shortens the path from creating a deal to getting a document analyzed.',
    })) ??
    build(
      /^make icp template selection optional in deal creation form$/,
      () => ({
        title: 'Creating a deal is more flexible',
        changeSentence:
          'Deal creation now lets you continue without picking an ICP template upfront',
        impactSentence:
          'That gives you a cleaner path through setup when you want to move quickly.',
      }),
    ) ??
    build(/^add safe redirect url handling for auth flows$/, () => ({
      title: 'Sign-in handoffs are smoother',
      changeSentence:
        'Sign-in and redirect flows now handle return URLs more safely and consistently',
      impactSentence:
        'That reduces friction when getting into DealScan and back to the page you intended to open.',
    })) ??
    build(/^launch public changelog page$/, () => ({
      title: 'DealScan now has a public changelog',
      changeSentence:
        'DealScan now has a public changelog page for following product improvements over time',
      impactSentence:
        'That gives customers a clearer view into how the product keeps evolving.',
    })) ??
    build(/^simplify public changelog timeline$/, () => ({
      title: 'The changelog is easier to browse',
      changeSentence:
        'The public changelog now focuses on a cleaner timeline of product changes',
      impactSentence:
        'That makes it faster to scan what has shipped without wading through extra framing.',
    })) ??
    build(/^simplify footer status bar$/, () => ({
      title: 'The footer feels cleaner',
      changeSentence: 'The footer status bar is now simpler and easier to scan',
      impactSentence:
        'That keeps lightweight status information visible without adding visual clutter.',
    })) ??
    build(/^remove deep research status label from dashboard ui$/, () => ({
      title: 'The dashboard feels less cluttered',
      changeSentence:
        'The dashboard now removes a noisy deep research status label from the main interface',
      impactSentence:
        'That keeps attention on the information that matters most during review.',
    })) ??
    build(/^remove deep research banner from summary tab$/, () => ({
      title: 'The summary view is less cluttered',
      changeSentence:
        'The summary tab now removes an extra deep research banner',
      impactSentence:
        'That makes the top of the dashboard feel cleaner and more focused.',
    })) ??
    build(/^hide idle batch actions and backfill deal status$/, () => ({
      title: 'The pipeline feels less noisy',
      changeSentence:
        'Idle batch actions are now hidden and deal status backfills more cleanly',
      impactSentence:
        'That keeps pipeline workflows focused on the actions that actually matter right now.',
    })) ??
    build(/^replace stale doc jobs references in dashboard state$/, () => ({
      title: 'Dashboard activity stays more in sync',
      changeSentence:
        'The dashboard now keeps document job state fresher after work has moved on',
      impactSentence:
        'That reduces stale activity readouts and makes the dashboard easier to trust.',
    }))
  );
}

function rewriteTechnicalCommit(
  commit: GitCommit,
  area: string,
): NarrativeDraft {
  if (area === 'analysis workflow') {
    if (commit.type === 'perf' || commit.type === 'feat') {
      return {
        title: 'Analyses finish faster behind the scenes',
        changeSentence:
          'DealScan now removes more setup and coordination overhead during analysis runs',
      };
    }

    return {
      title: 'Analysis runs are more reliable',
      changeSentence:
        'DealScan now handles more behind-the-scenes analysis edge cases cleanly',
    };
  }

  if (area === 'exports') {
    return {
      title: 'Exports are more dependable',
      changeSentence:
        'DealScan now handles more export edge cases without breaking the output',
      impactSentence:
        'That makes it easier to trust and share what comes out of DealScan.',
    };
  }

  if (area === 'sign-in experience') {
    return {
      title: 'Signing in feels steadier',
      changeSentence:
        'DealScan now handles more behind-the-scenes sign-in edge cases cleanly',
    };
  }

  if (area === 'chat workspace') {
    return {
      title: 'Chat feels more reliable',
      changeSentence:
        'The chat workspace now handles more edge cases without getting in your way',
    };
  }

  return {
    title: `More reliable ${headlineForArea(area).toLowerCase()}`,
    changeSentence: `DealScan now handles more edge cases cleanly in ${articleForArea(area)}`,
  };
}

function rewriteGenericCommit(
  commit: GitCommit,
  cleaned: string,
  area: string,
): NarrativeDraft {
  const normalized = normalizeForMatch(cleaned);
  const stripped = stripLeadingVerb(normalized);
  const target = humanizeTarget(stripped || normalized);

  if (/^add (.+)$/.test(normalized) || /^implement (.+)$/.test(normalized)) {
    return {
      title: `New: ${target}`,
      changeSentence: `DealScan now adds ${target}`,
    };
  }

  if (/^launch (.+)$/.test(normalized) || /^ship (.+)$/.test(normalized)) {
    return {
      title: `${target} is now live`,
      changeSentence: `${capitalizeSentence(target)} is now live in DealScan`,
    };
  }

  if (/^make (.+) optional$/.test(normalized)) {
    return {
      title: `${target} is now optional`,
      changeSentence: `${capitalizeSentence(target)} is now optional instead of being required upfront`,
    };
  }

  if (/^remove (.+)$/.test(normalized) || /^hide (.+)$/.test(normalized)) {
    return {
      title: `${target} is out of the way`,
      changeSentence: `${capitalizeSentence(target)} is now tucked away when it does not help`,
    };
  }

  if (/^align (.+)$/.test(normalized)) {
    return {
      title: `${target} lines up more cleanly`,
      changeSentence: `${capitalizeSentence(target)} now line up more closely with the rest of the experience`,
    };
  }

  if (/^move (.+) to (.+)$/.test(normalized)) {
    const match = /^move (.+) to (.+)$/.exec(normalized);
    if (match) {
      const subject = humanizeTarget(match[1]);
      const destination = humanizeTarget(match[2]);
      return {
        title: `${subject} moved to a better spot`,
        changeSentence: `${capitalizeSentence(subject)} moved into ${destination}`,
      };
    }
  }

  if (/^redesign (.+)$/.test(normalized) || /^refine (.+)$/.test(normalized)) {
    return {
      title: `${target} feel more polished`,
      changeSentence: `${capitalizeSentence(target)} now ${chooseHaveVerb(target)} a cleaner layout and stronger structure`,
    };
  }

  if (/^support (.+)$/.test(normalized)) {
    return {
      title: `DealScan now supports ${target}`,
      changeSentence: `DealScan now supports ${target}`,
    };
  }

  if (commit.type === 'feat') {
    return {
      title: `New ${headlineForArea(area).toLowerCase()} capability`,
      changeSentence: `DealScan now brings ${target} into ${articleForArea(area)}`,
    };
  }

  if (commit.type === 'perf') {
    return {
      title: `Faster ${headlineForArea(area).toLowerCase()}`,
      changeSentence: `DealScan now spends less time on ${target} in ${articleForArea(area)}`,
    };
  }

  return {
    title: `More reliable ${headlineForArea(area).toLowerCase()}`,
    changeSentence: `DealScan now smooths out ${target} in ${articleForArea(area)}`,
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

  if (
    /(dashboard|tile|summary|section nav|scorecard|header|tab)/.test(searchable)
  ) {
    hints.add('Dashboard');
  }
  if (/(upload|document|pdf|file|cim)/.test(searchable)) {
    hints.add('Uploads');
  }
  if (/(analysis|prompt|pipeline|queue|worker|job|gemini)/.test(searchable)) {
    hints.add('Analysis');
  }
  if (/(export|report|csv|download)/.test(searchable)) {
    hints.add('Exports');
  }
  if (/(chat|conversation)/.test(searchable)) {
    hints.add('Chat');
  }
  if (/(auth|clerk|redirect|sign-?in)/.test(searchable)) {
    hints.add('Sign-in');
  }
  if (/(compare|radar)/.test(searchable)) {
    hints.add('Compare');
  }
  if (
    /(company|companies|deal|template|onboarding|workflow)/.test(searchable)
  ) {
    hints.add('Workflows');
  }
  if (/(status|monitoring|health|journey)/.test(searchable)) {
    hints.add('Status');
  }
  if (
    /(recover|repair|fallback|retry|degraded|stale|reliab)/.test(searchable)
  ) {
    hints.add('Reliability');
  }

  if (hints.size === 0) {
    hints.add(commit.type === 'feat' ? 'Product' : 'Experience');
  }

  return [...hints];
}

function inferKind(commit: GitCommit): DiscoEntryKind {
  if (commit.type === 'feat') {
    return 'New';
  }

  if (commit.type === 'perf') {
    return 'Performance';
  }

  return 'Improvement';
}

function inferShippingIntensity(size: number) {
  if (size >= 50) {
    return 'loud';
  }
  if (size >= 18) {
    return 'steady';
  }
  return 'quiet';
}

function cleanupMessage(subject: string) {
  const withoutPrefix = subject.replace(/^[a-zA-Z]+(?:\([^)]+\))?!?: /, '');
  return withoutPrefix
    .replaceAll('_', ' ')
    .replace(/\bdrag-drop\b/gi, 'drag and drop')
    .replace(/\bone-click\b/gi, 'one-click')
    .replace(/\bdocjobs\b/gi, 'document jobs')
    .replace(/\burls\b/gi, 'URLs')
    .replace(/\burl\b/gi, 'URL')
    .replace(/\bcim\b/gi, 'CIM')
    .replace(/\bui\b/gi, 'UI')
    .trim();
}

function normalizeForMatch(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function humanizeTarget(value: string) {
  return restoreProductCasing(
    value
      .replace(/\bsummary-only\b/gi, 'summary')
      .replace(/\bauth panel\b/gi, 'sign-in panel')
      .replace(/\bauth panels\b/gi, 'sign-in panels')
      .replace(/\bprompt card\b/gi, 'analysis card')
      .replace(/\bprompt outputs?\b/gi, 'analysis outputs')
      .replace(/\bprompt execution\b/gi, 'analysis execution')
      .replace(/\bprompt schema refs?\b/gi, 'analysis instructions')
      .replace(/\bprompt synthesis metadata\b/gi, 'analysis synthesis details')
      .replace(/\bprompt renderer\b/gi, 'content rendering')
      .replace(/\bgemini document context\b/gi, 'document context')
      .replace(/\bgemini upload\b/gi, 'document upload')
      .replace(/\bgemini retries\b/gi, 'analysis retries')
      .replace(/\bchat transport\b/gi, 'chat connection')
      .replace(/\bdoc jobs\b/gi, 'document jobs')
      .replace(/\bsection nav\b/gi, 'section navigation')
      .replace(/\bstatus bar\b/gi, 'status bar')
      .replace(/\bjson\b/g, 'JSON')
      .replace(/\bcsv\b/g, 'CSV')
      .replace(/\bicp\b/gi, 'ICP')
      .trim(),
  );
}

function describeSurface(commit: GitCommit) {
  const searchable =
    `${commit.subject} ${commit.body} ${commit.files.join(' ')}`.toLowerCase();

  if (/(auth|clerk|redirect|sign-?in)/.test(searchable)) {
    return 'sign-in experience';
  }
  if (/(chat|conversation)/.test(searchable)) {
    return 'chat workspace';
  }
  if (/(export|report|csv|download)/.test(searchable)) {
    return 'exports';
  }
  if (/(upload|document|pdf|file|cim)/.test(searchable)) {
    return 'document workflow';
  }
  if (/(status|monitoring|health|journey)/.test(searchable)) {
    return 'status and monitoring';
  }
  if (/(compare|radar)/.test(searchable)) {
    return 'compare workflow';
  }
  if (/(company|companies|deal|template|onboarding)/.test(searchable)) {
    return 'deal workflow';
  }
  if (/(analysis|prompt|pipeline|queue|worker|job|gemini)/.test(searchable)) {
    return 'analysis workflow';
  }
  if (/(landing|hero|site|footer)/.test(searchable)) {
    return 'site experience';
  }

  return 'dashboard';
}

function inferImpactSentence(
  commit: GitCommit,
  area: string,
  normalized: string,
) {
  if (/(export|report|csv|download)/.test(normalized)) {
    return 'That makes it easier to trust and share what comes out of DealScan.';
  }

  if (/(auth|redirect|sign-?in|readability|contrast)/.test(normalized)) {
    return 'That reduces friction when getting into DealScan and understanding what to do next.';
  }

  if (
    /(parallel|prewarm|reuse|speed|faster|performance|reduce db connection spikes)/.test(
      normalized,
    )
  ) {
    return `That helps ${articleForArea(area)} feel faster, especially on larger workflows.`;
  }

  if (
    /(recover|repair|requeue|retry|fallback|harden|stale|degraded|preserve|restore|safe)/.test(
      normalized,
    )
  ) {
    return `That makes ${articleForArea(area)} more dependable when work falls off the happy path.`;
  }

  if (
    /(layout|navigation|visible|scroll|surface|clarify|streamline|summary|header|footer|banner|tab|dashboard|upload|picker|onboarding)/.test(
      normalized,
    )
  ) {
    return `That makes ${articleForArea(area)} easier to scan and move through.`;
  }

  if (/(status|monitoring|health|journey)/.test(normalized)) {
    return 'That gives teams a clearer picture of what is happening across DealScan.';
  }

  if (commit.type === 'feat') {
    return `That expands what you can do inside ${articleForArea(area)}.`;
  }

  return 'That makes DealScan feel smoother in everyday use.';
}

function isTechnicalMessage(value: string) {
  return /\b(gemini|schema|metadata|resolver|cache|batch fallback|invalid argument|null-safe|parser|json|csv|db|database|pgbouncer|migration|contract|queue jobs?|references?|wrapped|classification)\b/i.test(
    value,
  );
}

function stripLeadingVerb(value: string) {
  return value.replace(
    /^(add|implement|launch|ship|make|remove|hide|align|move|refine|redesign|support|improve|streamline|clarify|restore|recover|repair|harden|stabilize)\s+/,
    '',
  );
}

function headlineForArea(area: string) {
  if (area === 'sign-in experience') {
    return 'Sign-in';
  }
  if (area === 'chat workspace') {
    return 'Chat';
  }
  if (area === 'exports') {
    return 'Exports';
  }
  if (area === 'status and monitoring') {
    return 'Status';
  }
  if (area === 'analysis workflow') {
    return 'Analysis';
  }
  if (area === 'document workflow') {
    return 'Uploads';
  }
  if (area === 'compare workflow') {
    return 'Compare';
  }
  if (area === 'deal workflow') {
    return 'Deal workflow';
  }
  if (area === 'site experience') {
    return 'Site';
  }

  return 'Dashboard';
}

function articleForArea(area: string) {
  if (area === 'exports' || area === 'status and monitoring') {
    return area;
  }

  return `the ${area}`;
}

function chooseBeVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks)\b/.test(
    value,
  )
    ? 'are'
    : 'is';
}

function chooseHaveVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks)\b/.test(
    value,
  )
    ? 'have'
    : 'has';
}

function chooseBehaveVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|exports|fallbacks|sorting)\b/.test(
    value,
  )
    ? 'behave'
    : 'behaves';
}

function chooseFeelVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents)\b/.test(
    value,
  )
    ? 'feel'
    : 'feels';
}

function chooseMoveVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents)\b/.test(
    value,
  )
    ? 'move'
    : 'moves';
}

function chooseStartVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents|prompts|categories)\b/.test(
    value,
  )
    ? 'start'
    : 'starts';
}

function chooseShowVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents|prompts|categories|flags)\b/.test(
    value,
  )
    ? 'show'
    : 'shows';
}

function finalizeTitle(value: string) {
  return restoreProductCasing(capitalizeSentence(value));
}

function capitalizeSentence(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function ensureSentence(value?: string) {
  if (!value) {
    return '';
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }

  const withCapital = capitalizeSentence(trimmed);
  return /[.!?]$/.test(withCapital) ? withCapital : `${withCapital}.`;
}

function restoreProductCasing(value: string) {
  return value
    .replace(/\bdealscan\b/gi, 'DealScan')
    .replace(/\bjson\b/g, 'JSON')
    .replace(/\bcsv\b/g, 'CSV')
    .replace(/\bcim\b/gi, 'CIM')
    .replace(/\bicp\b/gi, 'ICP')
    .replace(/\bui\b/g, 'UI')
    .replace(/\burl\b/g, 'URL')
    .replace(/\burls\b/g, 'URLs');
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
  const modeFlag = parseFlag('--mode');
  const mode =
    modeFlag === 'weekly' || modeFlag === 'deploy'
      ? modeFlag
      : config.bundling?.mode;

  return {
    ...config,
    repoPath,
    productName,
    includeSources: !hasFlag('--omit-sources'),
    bundling: {
      ...config.bundling,
      ...(mode ? { mode } : {}),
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

import { getVisibilityRules, isCustomerVisible } from './filtering';
import { stampDayTitles } from './generation/grouping';
import { rewriteCommitNarrative } from './generation/narrative';
import { inferThemes } from './generation/themes';
import { createGenerationContext } from './generation/types';
import type {
  ChangelogBuildSignal,
  ChangelogEntryAudience,
  ChangelogEntryCategory,
  ChangelogEntryFlags,
  ChangelogEvidence,
  ChangelogEvidenceKind,
  ChangelogEvidenceRef,
  ChangelogPublishVisibility,
  ChangelogReleaseTag,
  ChangelogReleaseWindow,
  DeployEvent,
  DeployProviderKind,
  DiscoConfig,
  DiscoEntry,
  DiscoEntryKind,
  GeneratedChangelogEntry,
  RepoCommitRecord,
  RepoPullRequestRecord,
} from './types';

export interface ChangelogEvidenceCollectionInput {
  commits?: RepoCommitRecord[];
  pullRequests?: RepoPullRequestRecord[];
  buildSignals?: ChangelogBuildSignal[];
  deployEvents?: DeployEvent[];
  releaseTags?: ChangelogReleaseTag[];
  releaseWindow?: ChangelogReleaseWindow;
}

export interface GenerateChangelogEntriesOptions {
  generatedAt?: string;
  safeMode?: boolean;
  maxEntries?: number;
}

export interface BundleEvidenceOptions
  extends GenerateChangelogEntriesOptions {}

export interface ChangelogAIRewriteRequest {
  entries: GeneratedChangelogEntry[];
  schema: ReturnType<typeof getGeneratedChangelogEntryJsonSchema>;
}

export interface ChangelogAIRewriteOptions {
  enabled?: boolean;
  generatedAt?: string;
  model?: string;
  adapter?: (request: ChangelogAIRewriteRequest) => Promise<unknown> | unknown;
}

interface EvidenceGroup {
  key: string;
  evidence: ChangelogEvidence[];
  commit?: RepoCommitRecord;
}

const CUSTOMER_LABELS = new Set([
  'customer-facing',
  'customer facing',
  'user-facing',
  'user facing',
  'release-note',
  'release note',
  'changelog',
  'public',
]);

const INTERNAL_LABELS = new Set([
  'internal',
  'internal-only',
  'internal only',
  'no-changelog',
  'skip-changelog',
]);

export function collectChangelogEvidence(
  input: ChangelogEvidenceCollectionInput,
): ChangelogEvidence[] {
  const evidence: ChangelogEvidence[] = [];

  for (const commit of input.commits ?? []) {
    evidence.push(commitToEvidence(commit));
  }

  for (const pullRequest of input.pullRequests ?? []) {
    evidence.push(pullRequestToEvidence(pullRequest));
  }

  for (const buildSignal of input.buildSignals ?? []) {
    evidence.push(buildSignalToEvidence(buildSignal));
  }

  for (const deployEvent of input.deployEvents ?? []) {
    evidence.push(deployEventToEvidence(deployEvent));
  }

  for (const releaseTag of input.releaseTags ?? []) {
    evidence.push(releaseTagToEvidence(releaseTag));
  }

  if (input.releaseWindow) {
    evidence.push(releaseWindowToEvidence(input.releaseWindow));
  }

  return evidence.sort(compareEvidence);
}

export function generateChangelogEntriesFromEvidence(
  evidence: ChangelogEvidence[],
  config: DiscoConfig,
  options: GenerateChangelogEntriesOptions = {},
): GeneratedChangelogEntry[] {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const rules = getVisibilityRules(config);
  const groups = groupEvidence(evidence);
  const maxEntries = options.maxEntries ?? config.bundling?.maxEntries ?? 36;
  const entries: GeneratedChangelogEntry[] = [];

  for (const group of groups) {
    const visibility = classifyGroupVisibility(group, rules);
    if (visibility.visibility === 'hidden') {
      continue;
    }

    const category = inferCategory(group);
    const flags = inferFlags(group, category, visibility.audience);
    const narrative = buildNarrative(group, category);
    const refs = buildEvidenceRefs(group.evidence);
    const confidence = inferConfidence(group);
    const cacheKey = buildCacheKey(group.evidence);

    entries.push({
      id: group.commit?.hash ?? stableGeneratedId(group.key),
      title: narrative.title,
      summary: narrative.summary,
      category,
      audience: visibility.audience,
      confidence: confidence.value,
      evidence: refs,
      flags,
      visibility: visibility.visibility,
      generation: {
        pipelineVersion: 'evidence-v1',
        source: 'deterministic',
        generatedAt,
        groupingKey: group.key,
        rules: [...visibility.rules, ...narrative.rules, ...confidence.rules],
        cacheKey,
      },
    });
  }

  return entries
    .sort((left, right) =>
      latestRefDate(left.evidence) < latestRefDate(right.evidence) ? 1 : -1,
    )
    .slice(0, maxEntries);
}

export function bundleEvidence(
  evidence: ChangelogEvidence[],
  config: DiscoConfig,
  options: BundleEvidenceOptions = {},
): DiscoEntry[] {
  const context = createGenerationContext(config);
  const generatedEntries = generateChangelogEntriesFromEvidence(
    evidence,
    config,
    {
      ...options,
      maxEntries: options.maxEntries ?? context.maxEntries,
    },
  );
  const evidenceById = new Map(evidence.map((item) => [item.id, item]));
  const entries = generatedEntries.map((entry) =>
    generatedEntryToDiscoEntry(entry, evidenceById, config),
  );
  stampDayTitles(entries);
  return entries;
}

export async function rewriteChangelogEntriesWithAI(
  entries: GeneratedChangelogEntry[],
  options: ChangelogAIRewriteOptions = {},
): Promise<GeneratedChangelogEntry[]> {
  if (options.enabled === false || !options.adapter || entries.length === 0) {
    return entries;
  }

  try {
    const result = await options.adapter({
      entries,
      schema: getGeneratedChangelogEntryJsonSchema(),
    });
    const rewritten = normalizeAIRewriteResult(result, entries, options);
    if (!rewritten) {
      return markDeterministicFallback(entries, options, 'ai-output-invalid');
    }
    return rewritten;
  } catch {
    return markDeterministicFallback(entries, options, 'ai-output-failed');
  }
}

export function validateGeneratedChangelogEntry(
  entry: GeneratedChangelogEntry | undefined,
) {
  const errors: string[] = [];

  if (!entry) {
    return ['entry is required.'];
  }
  if (!entry.id.trim()) {
    errors.push('id is required.');
  }
  if (!entry.title.trim()) {
    errors.push('title is required.');
  }
  if (!entry.summary.trim()) {
    errors.push('summary is required.');
  }
  if (!isKnownCategory(entry.category)) {
    errors.push(`category ${entry.category} is not supported.`);
  }
  if (!isKnownAudience(entry.audience)) {
    errors.push(`audience ${entry.audience} is not supported.`);
  }
  if (entry.confidence < 0 || entry.confidence > 1) {
    errors.push('confidence must be between 0 and 1.');
  }
  if (!Array.isArray(entry.evidence) || entry.evidence.length === 0) {
    errors.push('at least one evidence reference is required.');
  }
  if (!isKnownVisibility(entry.visibility)) {
    errors.push(`visibility ${entry.visibility} is not supported.`);
  }
  if (!entry.generation?.pipelineVersion) {
    errors.push('generation metadata is required.');
  }
  if (!Array.isArray(entry.generation?.rules)) {
    errors.push('generation rules are required.');
  }

  return errors;
}

export function getGeneratedChangelogEntryJsonSchema() {
  return {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        summary: { type: 'string' },
        category: {
          type: 'string',
          enum: [
            'new',
            'improved',
            'fixed',
            'performance',
            'security',
            'breaking',
            'internal',
          ],
        },
        audience: {
          type: 'string',
          enum: ['external-users', 'admins', 'developers', 'internal'],
        },
        confidence: { type: 'number', minimum: 0, maximum: 1 },
        evidence: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              id: { type: 'string' },
              kind: { type: 'string' },
              title: { type: 'string' },
              url: { type: 'string' },
              provider: { type: 'string' },
              occurredAt: { type: 'string' },
              commitHash: { type: 'string' },
              sourceId: { type: 'string' },
            },
            required: ['id', 'kind', 'title'],
          },
        },
        flags: {
          type: 'object',
          additionalProperties: false,
          properties: {
            breakingChange: { type: 'boolean' },
            security: { type: 'boolean' },
            internalOnly: { type: 'boolean' },
          },
          required: ['breakingChange', 'security', 'internalOnly'],
        },
        visibility: {
          type: 'string',
          enum: ['public', 'internal', 'hidden'],
        },
        generation: {
          type: 'object',
          additionalProperties: false,
          properties: {
            pipelineVersion: { type: 'string', enum: ['evidence-v1'] },
            source: {
              type: 'string',
              enum: ['deterministic', 'ai-rewrite', 'deterministic-fallback'],
            },
            generatedAt: { type: 'string' },
            groupingKey: { type: 'string' },
            rules: { type: 'array', items: { type: 'string' } },
            cacheKey: { type: 'string' },
            model: { type: 'string' },
          },
          required: [
            'pipelineVersion',
            'source',
            'generatedAt',
            'groupingKey',
            'rules',
          ],
        },
      },
      required: [
        'id',
        'title',
        'summary',
        'category',
        'audience',
        'confidence',
        'evidence',
        'flags',
        'visibility',
        'generation',
      ],
    },
  } as const;
}

function commitToEvidence(commit: RepoCommitRecord): ChangelogEvidence {
  return {
    id: `commit:${commit.hash}`,
    kind: 'commit',
    title: commit.subject,
    body: commit.body,
    occurredAt: commit.committedAt,
    commitHash: commit.hash,
    commitHashes: [commit.hash],
    files: commit.files,
    actor: { name: commit.author },
    metadata: {
      type: commit.type,
      scope: commit.scope,
      commit,
    },
  };
}

function pullRequestToEvidence(
  pullRequest: RepoPullRequestRecord,
): ChangelogEvidence {
  return {
    id: `pull_request:${pullRequest.id}`,
    kind: 'pull_request',
    title: pullRequest.title,
    url: pullRequest.url,
    occurredAt: pullRequest.mergedAt ?? '1970-01-01T00:00:00.000Z',
    commitHashes: pullRequest.commitHashes ?? [],
    labels: pullRequest.labels ?? [],
    metadata: {
      pullRequestId: pullRequest.id,
    },
  };
}

function buildSignalToEvidence(
  signal: ChangelogBuildSignal,
): ChangelogEvidence {
  return {
    id: `build:${signal.id}`,
    kind: 'build',
    title: signal.name,
    url: signal.url,
    provider: signal.provider,
    branch: signal.branch,
    status: signal.status,
    commitHash: signal.commitHash,
    commitHashes: signal.commitHash ? [signal.commitHash] : [],
    occurredAt:
      signal.completedAt ?? signal.startedAt ?? '1970-01-01T00:00:00.000Z',
  };
}

function deployEventToEvidence(event: DeployEvent): ChangelogEvidence {
  return {
    id: `deployment:${event.id}`,
    kind: 'deployment',
    title: `${event.environment} deployment`,
    url: event.url,
    provider: event.provider,
    environment: event.environment,
    status: event.status,
    commitHash: event.commitHash,
    commitHashes: [event.commitHash],
    occurredAt: event.deployedAt,
    metadata: {
      deploymentId: event.id,
    },
  };
}

function releaseTagToEvidence(tag: ChangelogReleaseTag): ChangelogEvidence {
  return {
    id: `release_tag:${tag.name}`,
    kind: 'release_tag',
    title: tag.title ?? tag.name,
    summary: tag.body,
    url: tag.url,
    provider: tag.provider,
    commitHash: tag.targetCommitHash,
    commitHashes: tag.targetCommitHash ? [tag.targetCommitHash] : [],
    occurredAt: tag.publishedAt ?? '1970-01-01T00:00:00.000Z',
    metadata: {
      name: tag.name,
      targetRef: tag.targetRef,
      draft: tag.draft,
      prerelease: tag.prerelease,
    },
  };
}

function releaseWindowToEvidence(
  window: ChangelogReleaseWindow,
): ChangelogEvidence {
  return {
    id: `release_window:${window.id}`,
    kind: 'release_window',
    title: window.title,
    summary: window.description,
    occurredAt: window.endAt,
    metadata: {
      startAt: window.startAt,
      endAt: window.endAt,
    },
  };
}

function groupEvidence(evidence: ChangelogEvidence[]): EvidenceGroup[] {
  const groups = new Map<string, ChangelogEvidence[]>();
  const globalEvidence = evidence.filter(
    (item) => item.kind === 'release_window',
  );

  for (const item of evidence) {
    if (item.kind === 'release_window') {
      continue;
    }

    const keys = evidenceGroupKeys(item);
    const key = keys[0] ?? `${item.kind}:${item.id}`;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .map(([key, items]) => ({
      key,
      evidence: mergeGroupEvidence(items, globalEvidence),
      commit: findGroupCommit(items),
    }))
    .sort((left, right) =>
      latestOccurredAt(left.evidence) < latestOccurredAt(right.evidence)
        ? 1
        : -1,
    );
}

function mergeGroupEvidence(
  items: ChangelogEvidence[],
  globalEvidence: ChangelogEvidence[],
) {
  const byId = new Map<string, ChangelogEvidence>();
  for (const item of [...items, ...globalEvidence]) {
    byId.set(item.id, item);
  }
  return [...byId.values()].sort(compareEvidence);
}

function evidenceGroupKeys(item: ChangelogEvidence) {
  const keys = new Set<string>();
  for (const hash of item.commitHashes ?? []) {
    keys.add(`commit:${hash}`);
  }
  if (item.commitHash) {
    keys.add(`commit:${item.commitHash}`);
  }
  return [...keys];
}

function findGroupCommit(items: ChangelogEvidence[]) {
  const commitEvidence = items.find((item) => item.kind === 'commit');
  if (!commitEvidence) {
    return undefined;
  }

  const commit = commitEvidence.metadata?.commit;
  if (isRepoCommitRecord(commit)) {
    return commit;
  }

  return {
    hash: commitEvidence.commitHash ?? commitEvidence.id,
    subject: commitEvidence.title,
    body: commitEvidence.body ?? '',
    author: commitEvidence.actor?.name ?? 'Disco',
    committedAt: commitEvidence.occurredAt,
    files: commitEvidence.files ?? [],
    type: String(commitEvidence.metadata?.type ?? 'chore'),
    scope:
      typeof commitEvidence.metadata?.scope === 'string'
        ? commitEvidence.metadata.scope
        : null,
  } satisfies RepoCommitRecord;
}

function classifyGroupVisibility(
  group: EvidenceGroup,
  rules: ReturnType<typeof getVisibilityRules>,
): {
  audience: ChangelogEntryAudience;
  visibility: ChangelogPublishVisibility;
  rules: string[];
} {
  const labels = normalizedLabels(group.evidence);
  const searchable = searchableText(group.evidence);
  const matchedRules: string[] = [];

  if (labels.some((label) => INTERNAL_LABELS.has(label))) {
    return {
      audience: 'internal',
      visibility: 'hidden',
      rules: ['label:internal'],
    };
  }

  const commitVisible = group.commit
    ? isCustomerVisible(group.commit, rules)
    : false;
  if (commitVisible) {
    matchedRules.push('commit:customer-visible');
  }
  if (labels.some((label) => CUSTOMER_LABELS.has(label))) {
    matchedRules.push('label:customer-facing');
  }
  if (group.evidence.some((item) => item.kind === 'release_tag')) {
    matchedRules.push('release-tag');
  }
  if (
    group.evidence.some(
      (item) => item.kind === 'deployment' && item.status === 'success',
    )
  ) {
    matchedRules.push('deployment:success');
  }

  const audience = inferAudience(searchable, labels, group.commit);
  const internalOnly = audience === 'internal';

  if (
    !commitVisible &&
    !matchedRules.includes('label:customer-facing') &&
    !matchedRules.includes('release-tag')
  ) {
    return {
      audience,
      visibility: 'hidden',
      rules: matchedRules.length ? matchedRules : ['filtered:noise'],
    };
  }

  return {
    audience,
    visibility: internalOnly ? 'internal' : 'public',
    rules: matchedRules,
  };
}

function inferCategory(group: EvidenceGroup): ChangelogEntryCategory {
  const text = searchableText(group.evidence);
  const type = group.commit?.type;
  const pullRequest = group.evidence.find(
    (item) => item.kind === 'pull_request',
  );

  if (hasBreakingSignal(group.evidence, text)) {
    return 'breaking';
  }
  if (hasSecuritySignal(group.evidence, text)) {
    return 'security';
  }
  if (
    pullRequest &&
    /\b(add|launch|ship|introduce|new|support)\b/i.test(pullRequest.title)
  ) {
    return 'new';
  }
  if (type === 'feat') {
    return 'new';
  }
  if (type === 'fix') {
    return 'fixed';
  }
  if (type === 'perf') {
    return 'performance';
  }
  return 'improved';
}

function inferFlags(
  group: EvidenceGroup,
  category: ChangelogEntryCategory,
  audience: ChangelogEntryAudience,
): ChangelogEntryFlags {
  const text = searchableText(group.evidence);
  return {
    breakingChange:
      category === 'breaking' || hasBreakingSignal(group.evidence, text),
    security:
      category === 'security' || hasSecuritySignal(group.evidence, text),
    internalOnly: audience === 'internal',
  };
}

function buildNarrative(
  group: EvidenceGroup,
  category: ChangelogEntryCategory,
) {
  if (group.commit) {
    const narrative = rewriteCommitNarrative(group.commit);
    const pullRequest = group.evidence.find(
      (item) => item.kind === 'pull_request',
    );
    return {
      title: cleanTitle(
        preferPullRequestTitle(pullRequest?.title, narrative.title, category),
      ),
      summary: narrative.summary,
      rules: pullRequest
        ? ['narrative:commit', 'narrative:pull-request-context']
        : ['narrative:commit'],
    };
  }

  const lead =
    group.evidence.find((item) => item.kind === 'pull_request') ??
    group.evidence[0];
  const title = lead?.title ?? 'Product update';
  return {
    title: cleanTitle(title),
    summary: buildFallbackSummary(title, category),
    rules: ['narrative:evidence-fallback'],
  };
}

function generatedEntryToDiscoEntry(
  generated: GeneratedChangelogEntry,
  evidenceById: Map<string, ChangelogEvidence>,
  config: DiscoConfig,
): DiscoEntry {
  const context = createGenerationContext(config);
  const evidence = generated.evidence
    .map((ref) => evidenceById.get(ref.id))
    .filter((item): item is ChangelogEvidence => Boolean(item));
  const commits = evidence
    .filter((item) => item.kind === 'commit')
    .map((item) => findGroupCommit([item]))
    .filter((commit): commit is RepoCommitRecord => Boolean(commit));
  const themes =
    commits.length > 0
      ? inferThemes(commits)
      : [themeFromCategory(generated.category)];
  const leadCommit = commits[0];
  const shippedAt = latestOccurredAt(evidence);
  const deployment = evidence.find((item) => item.kind === 'deployment');
  const pullRequest = evidence.find((item) => item.kind === 'pull_request');

  return {
    id: generated.id,
    title: generated.title,
    summary: generated.summary,
    shippedAt,
    kind: categoryToEntryKind(generated.category),
    themes,
    highlights:
      commits.length > 1
        ? commits.slice(0, 3).map((commit) => {
            const narrative = rewriteCommitNarrative(commit);
            return {
              headline: narrative.title,
              detail: narrative.summary,
            };
          })
        : [],
    sources:
      context.includeSources && commits.length > 0
        ? commits.map((commit) => ({
            hash: commit.hash,
            subject: commit.subject,
            committedAt: commit.committedAt,
            type: commit.type,
            scope: commit.scope,
          }))
        : [],
    deploy: leadCommit
      ? {
          provider:
            deployment?.provider && isDeployProvider(deployment.provider)
              ? deployment.provider
              : context.deployProvider,
          environment: deployment?.environment ?? context.deployEnvironment,
          commitHash: leadCommit.hash,
          deployedAt: deployment?.occurredAt ?? leadCommit.committedAt,
          deploymentId:
            typeof deployment?.metadata?.deploymentId === 'string'
              ? deployment.metadata.deploymentId
              : undefined,
          deploymentUrl: deployment?.url,
          inferred: deployment ? false : context.deployInferred,
        }
      : undefined,
    links: {
      siteUrl: context.siteUrl,
      commitUrl:
        context.repositoryUrl && leadCommit
          ? `${context.repositoryUrl}/commit/${leadCommit.hash}`
          : undefined,
      pullRequestUrl: pullRequest?.url,
      deploymentUrl: deployment?.url,
    },
    category: generated.category,
    audience: generated.audience,
    confidence: generated.confidence,
    evidence: generated.evidence,
    flags: generated.flags,
    visibility: generated.visibility,
    generation: generated.generation,
  };
}

function normalizeAIRewriteResult(
  result: unknown,
  fallbackEntries: GeneratedChangelogEntry[],
  options: ChangelogAIRewriteOptions,
) {
  if (!Array.isArray(result)) {
    return null;
  }

  const fallbackById = new Map(
    fallbackEntries.map((entry) => [entry.id, entry]),
  );
  const rewritten: GeneratedChangelogEntry[] = [];

  for (const item of result) {
    const candidate = item as Partial<GeneratedChangelogEntry>;
    if (!candidate.id || !fallbackById.has(candidate.id)) {
      return null;
    }
    const fallback = fallbackById.get(candidate.id);
    if (!fallback) {
      return null;
    }
    const merged: GeneratedChangelogEntry = {
      ...fallback,
      ...candidate,
      evidence: fallback.evidence,
      flags: {
        ...fallback.flags,
        ...(candidate.flags ?? {}),
      },
      generation: {
        ...fallback.generation,
        ...(candidate.generation ?? {}),
        source: 'ai-rewrite',
        generatedAt: options.generatedAt ?? fallback.generation.generatedAt,
        model: options.model ?? candidate.generation?.model,
        rules: [
          ...new Set([
            ...fallback.generation.rules,
            ...(candidate.generation?.rules ?? []),
            'ai-rewrite',
          ]),
        ],
      },
    };
    if (validateGeneratedChangelogEntry(merged).length > 0) {
      return null;
    }
    rewritten.push(merged);
  }

  return rewritten.length === fallbackEntries.length ? rewritten : null;
}

function markDeterministicFallback(
  entries: GeneratedChangelogEntry[],
  options: ChangelogAIRewriteOptions,
  reason: string,
) {
  return entries.map((entry) => ({
    ...entry,
    generation: {
      ...entry.generation,
      source: 'deterministic-fallback' as const,
      generatedAt: options.generatedAt ?? entry.generation.generatedAt,
      model: options.model ?? entry.generation.model,
      rules: [...new Set([...entry.generation.rules, reason])],
    },
  }));
}

function inferConfidence(group: EvidenceGroup) {
  let value = group.commit ? 0.62 : 0.48;
  const rules: string[] = [];
  const labels = normalizedLabels(group.evidence);

  if (labels.some((label) => CUSTOMER_LABELS.has(label))) {
    value += 0.14;
    rules.push('confidence:customer-label');
  }
  if (
    group.evidence.some(
      (item) => item.kind === 'build' && item.status === 'success',
    )
  ) {
    value += 0.08;
    rules.push('confidence:build-success');
  }
  if (
    group.evidence.some(
      (item) => item.kind === 'deployment' && item.status === 'success',
    )
  ) {
    value += 0.1;
    rules.push('confidence:deployment-success');
  }
  if (group.evidence.some((item) => item.kind === 'release_tag')) {
    value += 0.06;
    rules.push('confidence:release-tag');
  }

  return {
    value: Math.min(0.95, Number(value.toFixed(2))),
    rules,
  };
}

function buildEvidenceRefs(
  evidence: ChangelogEvidence[],
): ChangelogEvidenceRef[] {
  return evidence
    .filter((item) => item.kind !== 'label' && item.kind !== 'review')
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      url: item.url,
      provider: item.provider,
      occurredAt: item.occurredAt,
      commitHash: item.commitHash,
      sourceId: item.sourceId,
    }))
    .sort((left, right) =>
      evidenceKindRank(left.kind) === evidenceKindRank(right.kind)
        ? left.id.localeCompare(right.id)
        : evidenceKindRank(left.kind) - evidenceKindRank(right.kind),
    );
}

function compareEvidence(left: ChangelogEvidence, right: ChangelogEvidence) {
  if (left.occurredAt !== right.occurredAt) {
    return left.occurredAt < right.occurredAt ? 1 : -1;
  }
  return left.id.localeCompare(right.id);
}

function latestOccurredAt(evidence: ChangelogEvidence[]) {
  return (
    evidence
      .map((item) => item.occurredAt)
      .sort()
      .at(-1) ?? new Date(0).toISOString()
  );
}

function latestRefDate(evidence: ChangelogEvidenceRef[]) {
  return (
    evidence
      .map((item) => item.occurredAt ?? '1970-01-01T00:00:00.000Z')
      .sort()
      .at(-1) ?? '1970-01-01T00:00:00.000Z'
  );
}

function buildCacheKey(evidence: ChangelogEvidence[]) {
  return stableGeneratedId(
    evidence
      .map((item) => `${item.id}:${item.occurredAt}:${item.title}`)
      .sort()
      .join('|'),
  );
}

function stableGeneratedId(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `gen_${(hash >>> 0).toString(36)}`;
}

function searchableText(evidence: ChangelogEvidence[]) {
  return evidence
    .flatMap((item) => [
      item.title,
      item.summary,
      item.body,
      item.labels?.join(' '),
      item.files?.join(' '),
    ])
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function normalizedLabels(evidence: ChangelogEvidence[]) {
  return evidence.flatMap((item) =>
    (item.labels ?? []).map((label) => label.trim().toLowerCase()),
  );
}

function inferAudience(
  text: string,
  labels: string[],
  commit: RepoCommitRecord | undefined,
): ChangelogEntryAudience {
  if (labels.some((label) => INTERNAL_LABELS.has(label))) {
    return 'internal';
  }
  if (/\b(admin|workspace owner|owner dashboard)\b/i.test(text)) {
    return 'admins';
  }
  if (
    /\b(api|sdk|webhook|developer|cli|ci|github actions|integration)\b/i.test(
      text,
    ) ||
    commit?.files.some((file) => /packages\/|sdk|api|cli/.test(file))
  ) {
    return 'developers';
  }
  return 'external-users';
}

function hasBreakingSignal(evidence: ChangelogEvidence[], text: string) {
  return (
    evidence.some(
      (item) =>
        item.kind === 'commit' &&
        (/^[a-z]+(?:\([^)]+\))?!:/.test(item.title) ||
          /\nBREAKING CHANGE:/i.test(item.body ?? '')),
    ) || /\bbreaking\b/.test(text)
  );
}

function hasSecuritySignal(evidence: ChangelogEvidence[], text: string) {
  return (
    normalizedLabels(evidence).some((label) => label.includes('security')) ||
    /\b(security|vulnerability|cve|permission|auth bypass)\b/.test(text)
  );
}

function preferPullRequestTitle(
  pullRequestTitle: string | undefined,
  fallback: string,
  category: ChangelogEntryCategory,
) {
  if (!pullRequestTitle || /^[a-z]+(?:\([^)]+\))?!?:/i.test(pullRequestTitle)) {
    return fallback;
  }
  if (category === 'new' && !/^new\b/i.test(pullRequestTitle)) {
    return pullRequestTitle;
  }
  return pullRequestTitle;
}

function cleanTitle(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function buildFallbackSummary(title: string, category: ChangelogEntryCategory) {
  if (category === 'security') {
    return `${title} improves protection and makes the release safer to operate.`;
  }
  if (category === 'breaking') {
    return `${title} changes behavior that reviewers should verify before publishing.`;
  }
  return `${title} is included in this release and is ready for review.`;
}

function categoryToEntryKind(category: ChangelogEntryCategory): DiscoEntryKind {
  if (category === 'new') {
    return 'New';
  }
  if (category === 'performance') {
    return 'Performance';
  }
  return 'Improvement';
}

function themeFromCategory(category: ChangelogEntryCategory) {
  switch (category) {
    case 'security':
      return 'Security';
    case 'performance':
      return 'Performance';
    case 'breaking':
      return 'Compatibility';
    case 'new':
      return 'Product';
    default:
      return 'Experience';
  }
}

function evidenceKindRank(kind: ChangelogEvidenceKind) {
  return [
    'commit',
    'pull_request',
    'review',
    'label',
    'branch',
    'build',
    'deployment',
    'release_tag',
    'release_window',
  ].indexOf(kind);
}

function isKnownCategory(value: string): value is ChangelogEntryCategory {
  return [
    'new',
    'improved',
    'fixed',
    'performance',
    'security',
    'breaking',
    'internal',
  ].includes(value);
}

function isKnownAudience(value: string): value is ChangelogEntryAudience {
  return ['external-users', 'admins', 'developers', 'internal'].includes(value);
}

function isKnownVisibility(value: string): value is ChangelogPublishVisibility {
  return ['public', 'internal', 'hidden'].includes(value);
}

function isDeployProvider(value: string): value is DeployProviderKind {
  return ['vercel', 'render', 'generic', 'none'].includes(value);
}

function isRepoCommitRecord(value: unknown): value is RepoCommitRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Partial<RepoCommitRecord>;
  return (
    typeof record.hash === 'string' &&
    typeof record.subject === 'string' &&
    typeof record.committedAt === 'string' &&
    Array.isArray(record.files)
  );
}

import type { ChangelogEntryCategory } from './types';

export type ConventionalCommitConfidence = 'high' | 'medium' | 'low';

export interface ConventionalCommitParseResult {
  conventional: boolean;
  type: string;
  scope: string | null;
  description: string;
  breaking: boolean;
  body: string;
  footers: Record<string, string>;
  confidence: ConventionalCommitConfidence;
  source: 'conventional' | 'heuristic';
}

export interface ConventionalCommitValidationResult {
  valid: boolean;
  errors: string[];
  parsed: ConventionalCommitParseResult;
}

const CONVENTIONAL_COMMIT_PATTERN =
  /^(?<type>[a-z][a-z0-9-]*)(?:\((?<scope>[^()\r\n]+)\))?(?<breaking>!)?: (?<description>.+)$/iu;

const DEFAULT_ALLOWED_TYPES = [
  'feat',
  'fix',
  'perf',
  'refactor',
  'docs',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
] as const;

export function parseConventionalCommit(
  subject: string,
  body = '',
): ConventionalCommitParseResult {
  const trimmedSubject = subject.trim();
  const trimmedBody = body.trim();
  const match = CONVENTIONAL_COMMIT_PATTERN.exec(trimmedSubject);

  if (match?.groups) {
    const footers = parseFooters(trimmedBody);
    const breaking =
      Boolean(match.groups.breaking) ||
      Object.keys(footers).some(
        (key) => key.toLowerCase() === 'breaking change',
      );

    return {
      conventional: true,
      type: match.groups.type.toLowerCase(),
      scope: match.groups.scope?.trim() || null,
      description: match.groups.description.trim(),
      breaking,
      body: trimmedBody,
      footers,
      confidence: 'high',
      source: 'conventional',
    };
  }

  return inferNonConventionalCommit(trimmedSubject, trimmedBody);
}

export function validateConventionalCommit(
  subject: string,
  body = '',
  options: {
    allowedTypes?: readonly string[];
    requireDescription?: boolean;
  } = {},
): ConventionalCommitValidationResult {
  const parsed = parseConventionalCommit(subject, body);
  const errors: string[] = [];
  const allowedTypes = options.allowedTypes ?? DEFAULT_ALLOWED_TYPES;

  if (!parsed.conventional) {
    errors.push(
      'Commit subject should follow Conventional Commits: type(scope): description.',
    );
  }

  if (!allowedTypes.includes(parsed.type)) {
    errors.push(
      `Commit type "${parsed.type}" is not one of: ${allowedTypes.join(', ')}.`,
    );
  }

  if (options.requireDescription !== false && !parsed.description.trim()) {
    errors.push('Commit description is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    parsed,
  };
}

export function mapCommitTypeToChangelogCategory(
  type: string,
  breaking = false,
): ChangelogEntryCategory {
  if (breaking) {
    return 'breaking';
  }

  switch (type.toLowerCase()) {
    case 'feat':
      return 'new';
    case 'fix':
    case 'revert':
      return 'fixed';
    case 'perf':
      return 'performance';
    case 'security':
      return 'security';
    case 'chore':
    case 'build':
    case 'ci':
    case 'docs':
    case 'test':
      return 'internal';
    default:
      return 'improved';
  }
}

export function mapCategoryToKeepAChangelogSection(
  category: ChangelogEntryCategory,
) {
  switch (category) {
    case 'new':
      return 'Added';
    case 'fixed':
      return 'Fixed';
    case 'performance':
      return 'Changed';
    case 'security':
      return 'Security';
    case 'breaking':
      return 'Changed';
    case 'internal':
      return 'Internal';
    default:
      return 'Changed';
  }
}

function inferNonConventionalCommit(
  subject: string,
  body: string,
): ConventionalCommitParseResult {
  const lower = subject.toLowerCase();
  const type =
    lower.startsWith('add ') ||
    lower.startsWith('create ') ||
    lower.startsWith('introduce ') ||
    lower.startsWith('ship ')
      ? 'feat'
      : lower.startsWith('fix ') ||
          lower.startsWith('repair ') ||
          lower.startsWith('resolve ')
        ? 'fix'
        : lower.includes('faster') ||
            lower.includes('performance') ||
            lower.includes('speed')
          ? 'perf'
          : 'chore';

  return {
    conventional: false,
    type,
    scope: null,
    description: subject || 'update',
    breaking: /\bbreaking\b/i.test(`${subject}\n${body}`),
    body,
    footers: parseFooters(body),
    confidence: type === 'chore' ? 'low' : 'medium',
    source: 'heuristic',
  };
}

function parseFooters(body: string) {
  const footers: Record<string, string> = {};
  for (const line of body.split(/\r?\n/u)) {
    const match = /^(?<key>[A-Za-z-]+(?: [A-Za-z-]+)*): (?<value>.+)$/u.exec(
      line.trim(),
    );
    if (match?.groups) {
      footers[match.groups.key] = match.groups.value;
    }
  }
  return footers;
}

import type { DiscoConfig, RepoCommitRecord } from './types';

export interface VisibilityRules {
  customerPathHints: string[];
  nonCustomerPathHints: string[];
  internalPathHints: string[];
  excludedSubjectHints: RegExp[];
  internalSubjectHints: RegExp[];
  userFacingRefactorHints: RegExp[];
  visibleExceptions: RegExp[];
}

const IGNORED_TYPES = new Set([
  'docs',
  'chore',
  'build',
  'ci',
  'test',
  'style',
]);
const USER_FACING_TYPES = new Set(['feat', 'fix', 'perf']);

export function getVisibilityRules(config: DiscoConfig): VisibilityRules {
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

export function isCustomerVisible(
  commit: RepoCommitRecord,
  rules: VisibilityRules,
) {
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

function compilePatterns(patterns?: string[]): RegExp[] {
  return (patterns ?? []).map((pattern) => new RegExp(pattern, 'i'));
}

function looksInternal(
  commit: RepoCommitRecord,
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

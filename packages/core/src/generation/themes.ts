import type { DiscoEntryKind } from '../types';
import type { GitCommit } from './types';

export function inferThemes(commits: GitCommit[]) {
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

export function inferKind(commit: GitCommit): DiscoEntryKind {
  if (commit.type === 'feat') {
    return 'New';
  }

  if (commit.type === 'perf') {
    return 'Performance';
  }

  return 'Improvement';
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

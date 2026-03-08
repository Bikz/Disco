import { formatThemeTitle } from './grouping';
import type { GitCommit } from './types';

export function buildWeeklySummary(themes: string[], commits: GitCommit[]) {
  const leadArea =
    themes.length > 0 ? formatThemeTitle(themes).toLowerCase() : 'core product';
  const featCount = commits.filter((commit) => commit.type === 'feat').length;

  if (featCount >= Math.max(2, Math.floor(commits.length / 3))) {
    return `This stretch added new surface area across ${leadArea}, while also tightening the product around the edges.`;
  }

  return `This stretch focused on sharpening ${leadArea} so the product feels steadier, clearer, and easier to use day to day.`;
}

export function describeSurface(commit: GitCommit) {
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

export function inferImpactSentence(
  commit: GitCommit,
  area: string,
  normalized: string,
) {
  if (/(export|report|csv|download)/.test(normalized)) {
    return 'That makes it easier to trust and share what comes out of the product.';
  }

  if (/(auth|redirect|sign-?in|readability|contrast)/.test(normalized)) {
    return 'That reduces friction when getting into the product and understanding what to do next.';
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
    return 'That gives teams a clearer picture of what is happening across the product.';
  }

  if (commit.type === 'feat') {
    return `That expands what you can do inside ${articleForArea(area)}.`;
  }

  return 'That makes the product feel smoother in everyday use.';
}

export function headlineForArea(area: string) {
  if (area === 'sign-in experience') return 'Sign-in';
  if (area === 'chat workspace') return 'Chat';
  if (area === 'exports') return 'Exports';
  if (area === 'status and monitoring') return 'Status';
  if (area === 'analysis workflow') return 'Analysis';
  if (area === 'document workflow') return 'Uploads';
  if (area === 'compare workflow') return 'Compare';
  if (area === 'deal workflow') return 'Deal workflow';
  if (area === 'site experience') return 'Site';
  return 'Dashboard';
}

export function articleForArea(area: string) {
  if (area === 'exports' || area === 'status and monitoring') {
    return area;
  }

  return `the ${area}`;
}

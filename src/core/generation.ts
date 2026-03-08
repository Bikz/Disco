import type {
  DiscoConfig,
  DiscoEntry,
  DiscoEntryKind,
  RepoCommitRecord,
} from './types';

interface NarrativeDraft {
  title: string;
  changeSentence: string;
  impactSentence?: string;
  highlights?: Array<{ headline: string; detail: string }>;
}

type GitCommit = RepoCommitRecord;

export function bundleCommits(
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

export function inferShippingIntensity(size: number) {
  if (size >= 50) {
    return 'loud';
  }
  if (size >= 18) {
    return 'steady';
  }
  return 'quiet';
}

export function getDayKey(isoDate: string): string {
  const d = new Date(isoDate);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
    deploy: inferDeployMetadata(commit, config),
    links: inferEntryLinks(commit, config),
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
    deploy: inferDeployMetadata(ordered[0], config),
    links: inferEntryLinks(ordered[0], config),
  };
}

function inferDeployMetadata(
  commit: GitCommit | undefined,
  config: DiscoConfig,
) {
  if (!commit) {
    return undefined;
  }

  return {
    provider: config.deploy?.provider ?? 'none',
    environment: config.deploy?.environment ?? 'production',
    commitHash: commit.hash.slice(0, 7),
    deployedAt: commit.committedAt,
    inferred:
      config.deploy?.mode === 'git-only' || config.deploy?.provider === 'none',
  };
}

function inferEntryLinks(commit: GitCommit | undefined, config: DiscoConfig) {
  if (!commit) {
    return undefined;
  }

  const repositoryUrl = config.repo?.repositoryUrl?.replace(/\.git$/, '');

  return {
    siteUrl: config.siteUrl,
    commitUrl: repositoryUrl
      ? `${repositoryUrl}/commit/${commit.hash}`
      : undefined,
  };
}

function buildDayTitle(entries: DiscoEntry[]): string {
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

function stampDayTitles(entries: DiscoEntry[]): void {
  const dayMap = new Map<string, DiscoEntry[]>();
  for (const entry of entries) {
    const key = getDayKey(entry.shippedAt);
    const group = dayMap.get(key) ?? [];
    group.push(entry);
    dayMap.set(key, group);
  }

  for (const group of dayMap.values()) {
    const dedupedTitles = new Set(group.map((e) => e.title.toLowerCase()));
    const isAllSame = dedupedTitles.size === 1 && group.length > 1;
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
        changeSentence: `${capitalizeSentence(target)} ${chooseBeVerb(target)} now clearer when the product needs your attention`,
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
          'That means useful progress is less likely to disappear when the product needs to repair work in the background.',
      };
    }) ??
    build(/^auto-repair (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} can recover automatically`,
        changeSentence: `The product can now auto-repair ${target} in the background`,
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
          'That makes new builds feel less disruptive if you return to the product mid-session.',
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
        changeSentence: `The product now runs ${target} in parallel instead of serially`,
        impactSentence:
          'That shortens wait times, especially on larger or more demanding analyses.',
      };
    }) ??
    build(/^run (.+) fully in parallel$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} now run in parallel`,
        changeSentence: `The product now runs ${target} fully in parallel`,
        impactSentence:
          'That helps analyses finish faster without asking you to change anything about your workflow.',
      };
    }) ??
    build(/^prewarm and reuse (.+)$/, (match) => {
      const target = humanizeTarget(match[1]);
      return {
        title: `${target} ${chooseStartVerb(target)} faster`,
        changeSentence: `The product now prewarms and reuses ${target} before more work begins`,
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
          'Floating section navigation now appears on multi-section dashboard tabs',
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
      /^implement rendering and empty states for the new dashboard tabs$/,
      () => ({
        title: 'New dashboard tabs feel complete from day one',
        changeSentence:
          'New dashboard tabs now include both real render states and thoughtful empty states',
        impactSentence:
          'That makes the dashboard easier to explore even before every section has data.',
      }),
    ) ??
    build(/^add direct page drag and drop and one-click picker$/, () => ({
      title: 'Uploading documents is faster',
      changeSentence:
        'The upload flow now supports direct page drag and drop alongside a one-click picker',
      impactSentence:
        'That makes getting a new document into the product feel more immediate.',
    })) ??
    build(/^add safe redirect url handling for auth flows$/, () => ({
      title: 'Sign-in handoffs are smoother',
      changeSentence:
        'Sign-in and redirect flows now handle return URLs more safely and consistently',
      impactSentence:
        'That reduces friction when getting into the product and back to the page you intended to open.',
    })) ??
    build(/^launch public changelog page$/, () => ({
      title: 'The product now has a public changelog',
      changeSentence:
        'The product now has a public changelog page for following improvements over time',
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
          'The product now removes more setup and coordination overhead during analysis runs',
      };
    }

    return {
      title: 'Analysis runs are more reliable',
      changeSentence:
        'The product now handles more behind-the-scenes analysis edge cases cleanly',
    };
  }

  if (area === 'exports') {
    return {
      title: 'Exports are more dependable',
      changeSentence:
        'The product now handles more export edge cases without breaking the output',
      impactSentence:
        'That makes it easier to trust and share what comes out of the product.',
    };
  }

  if (area === 'sign-in experience') {
    return {
      title: 'Signing in feels steadier',
      changeSentence:
        'The product now handles more behind-the-scenes sign-in edge cases cleanly',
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
    changeSentence: `The product now handles more edge cases cleanly in ${articleForArea(area)}`,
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
      changeSentence: `The product now adds ${target}`,
    };
  }

  if (/^launch (.+)$/.test(normalized) || /^ship (.+)$/.test(normalized)) {
    return {
      title: `${target} is now live`,
      changeSentence: `${capitalizeSentence(target)} is now live in the product`,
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
      title: `The product now supports ${target}`,
      changeSentence: `The product now supports ${target}`,
    };
  }

  if (commit.type === 'feat') {
    return {
      title: `New ${headlineForArea(area).toLowerCase()} capability`,
      changeSentence: `The product now brings ${target} into ${articleForArea(area)}`,
    };
  }

  if (commit.type === 'perf') {
    return {
      title: `Faster ${headlineForArea(area).toLowerCase()}`,
      changeSentence: `The product now spends less time on ${target} in ${articleForArea(area)}`,
    };
  }

  return {
    title: `More reliable ${headlineForArea(area).toLowerCase()}`,
    changeSentence: `The product now smooths out ${target} in ${articleForArea(area)}`,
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
  if (!value) return '';

  const trimmed = value.trim();
  if (trimmed.length === 0) return '';

  const withCapital = capitalizeSentence(trimmed);
  return /[.!?]$/.test(withCapital) ? withCapital : `${withCapital}.`;
}

function restoreProductCasing(value: string) {
  return value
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

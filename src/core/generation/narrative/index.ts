import {
  articleForArea,
  describeSurface,
  headlineForArea,
  inferImpactSentence,
} from '../summaries';
import type { GitCommit, NarrativeDraft } from '../types';
import {
  capitalizeSentence,
  chooseHaveVerb,
  cleanupMessage,
  ensureSentence,
  finalizeTitle,
  humanizeTarget,
  isTechnicalMessage,
  normalizeForMatch,
  stripLeadingVerb,
} from './helpers';
import { rewriteSpecificCommit } from './rules';

export function rewriteCommitNarrative(commit: GitCommit) {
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

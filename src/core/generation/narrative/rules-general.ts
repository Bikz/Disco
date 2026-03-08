import type { NarrativeDraft } from '../types';
import type { NarrativeHelpers } from './helpers';

type RuleDefinition = {
  id: string;
  pattern: RegExp;
  build: (match: RegExpExecArray, helpers: NarrativeHelpers) => NarrativeDraft;
};

export const generalNarrativeRules: RuleDefinition[] = [
  {
    id: 'render-as-prose',
    pattern: /^render (.+) as prose$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} read more naturally`,
        changeSentence: `${target} now render as plain prose instead of nested summary blocks`,
        impactSentence:
          'That makes longer answers easier to scan without feeling like raw structured output.',
      };
    },
  },
  {
    id: 'streamline',
    pattern: /^streamline (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseFeelVerb(target)} smoother`,
        changeSentence: `The ${target} now ${helpers.chooseMoveVerb(target)} more cleanly from one step to the next`,
      };
    },
  },
  {
    id: 'expose-in',
    pattern: /^expose (.+) in (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const surface = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} ${helpers.chooseShowVerb(target)} up in ${surface}`,
        changeSentence: `${helpers.capitalizeSentence(target)} now ${helpers.chooseShowVerb(target)} up in ${surface}`,
      };
    },
  },
  {
    id: 'include-in',
    pattern: /^include (.+) in (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const surface = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} ${helpers.chooseShowVerb(target)} up in ${surface}`,
        changeSentence: `${helpers.capitalizeSentence(target)} now ${helpers.chooseShowVerb(target)} up in ${surface}`,
      };
    },
  },
  {
    id: 'show-in',
    pattern: /^show (.+) in (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const surface = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} ${helpers.chooseShowVerb(target)} up in ${surface}`,
        changeSentence: `${helpers.capitalizeSentence(target)} now ${helpers.chooseShowVerb(target)} up in ${surface}`,
      };
    },
  },
  {
    id: 'link-to',
    pattern: /^link (.+) to (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const destination = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} link more directly`,
        changeSentence: `${helpers.capitalizeSentence(target)} now link directly to ${destination}`,
      };
    },
  },
  {
    id: 'deep-link',
    pattern: /^deep-link (.+) into (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const destination = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} open in context`,
        changeSentence: `${helpers.capitalizeSentence(target)} now deep-link into ${destination}`,
      };
    },
  },
  {
    id: 'auto-scroll',
    pattern: /^auto-scroll (.+) to (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const destination = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} scroll straight to ${destination}`,
        changeSentence: `${helpers.capitalizeSentence(target)} now auto-scroll to ${destination}`,
      };
    },
  },
  {
    id: 'prioritize-by',
    pattern: /^prioritize (.+) by (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const priority = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} are ranked more clearly`,
        changeSentence: `${helpers.capitalizeSentence(target)} are now prioritized by ${priority}`,
      };
    },
  },
  {
    id: 'clarify',
    pattern: /^clarify (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseBeVerb(target)} clearer`,
        changeSentence: `${helpers.capitalizeSentence(target)} ${helpers.chooseBeVerb(target)} now clearer when the product needs your attention`,
      };
    },
  },
  {
    id: 'improve-readability',
    pattern: /^improve (.+) readability$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseBeVerb(target)} easier to read`,
        changeSentence: `${helpers.capitalizeSentence(target)} now ${helpers.chooseHaveVerb(target)} clearer contrast, hierarchy, and copy`,
        impactSentence:
          'That makes important states and next steps easier to understand at a glance.',
      };
    },
  },
  {
    id: 'surface',
    pattern: /^surface (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseBeVerb(target)} easier to spot`,
        changeSentence: `${helpers.capitalizeSentence(target)} ${helpers.chooseBeVerb(target)} now surfaced more clearly in the interface`,
      };
    },
  },
  {
    id: 'fix',
    pattern: /^fix (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} work more reliably`,
        changeSentence: `${helpers.capitalizeSentence(target)} now work more reliably across edge cases`,
      };
    },
  },
];

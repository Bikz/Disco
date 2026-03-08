import type { NarrativeDraft } from '../types';
import type { NarrativeHelpers } from './helpers';

type RuleDefinition = {
  id: string;
  pattern: RegExp;
  build: (
    match: RegExpExecArray,
    helpers: NarrativeHelpers,
  ) => NarrativeDraft | null;
};

export const resilienceNarrativeRules: RuleDefinition[] = [
  {
    id: 'preserve-during',
    pattern: /^preserve (.+) during (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      const context = helpers.humanizeTarget(match[2]);
      return {
        title: `${target} stay intact during recovery`,
        changeSentence: `${helpers.capitalizeSentence(target)} ${helpers.chooseBeVerb(target)} now preserved during ${context}`,
        impactSentence:
          'That means useful progress is less likely to disappear when the product needs to repair work in the background.',
      };
    },
  },
  {
    id: 'auto-repair',
    pattern: /^auto-repair (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} can recover automatically`,
        changeSentence: `The product can now auto-repair ${target} in the background`,
        impactSentence:
          'That reduces the amount of manual cleanup needed when a run hits a recoverable issue.',
      };
    },
  },
  {
    id: 'recover-after-deploy',
    pattern: /^recover (.+) after deploy$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} recover cleanly after deploys`,
        changeSentence: `${helpers.capitalizeSentence(target)} now recover cleanly after a fresh deploy`,
        impactSentence:
          'That makes new builds feel less disruptive if you return to the product mid-session.',
      };
    },
  },
  {
    id: 'recover',
    pattern: /^recover (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} recover more reliably`,
        changeSentence: `${helpers.capitalizeSentence(target)} now recover more reliably when a flow needs a retry`,
      };
    },
  },
  {
    id: 'repair',
    pattern: /^repair (.+)$/,
    build: (match, helpers) => {
      if (helpers.isTechnicalMessage(match[1])) {
        return null;
      }

      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} work more reliably`,
        changeSentence: `${helpers.capitalizeSentence(target)} now work more reliably across edge cases`,
      };
    },
  },
  {
    id: 'restore-contrast',
    pattern: /^restore (.+) contrast$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseBeVerb(target)} easier to see`,
        changeSentence: `${helpers.capitalizeSentence(target)} now ${helpers.chooseHaveVerb(target)} stronger contrast in the interface`,
      };
    },
  },
  {
    id: 'restore',
    pattern: /^restore (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} are back`,
        changeSentence: `${helpers.capitalizeSentence(target)} are now restored in the product`,
      };
    },
  },
  {
    id: 'harden',
    pattern: /^harden (.+)$/,
    build: (match, helpers) => {
      if (helpers.isTechnicalMessage(match[1])) {
        return null;
      }

      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseBeVerb(target)} more resilient`,
        changeSentence: `${helpers.capitalizeSentence(target)} ${helpers.chooseBeVerb(target)} now more resilient in edge cases`,
      };
    },
  },
  {
    id: 'stabilize',
    pattern: /^stabilize (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseBehaveVerb(target)} more consistently`,
        changeSentence: `${helpers.capitalizeSentence(target)} ${helpers.chooseBehaveVerb(target)} more consistently across refreshes and state changes`,
      };
    },
  },
  {
    id: 'parallelize',
    pattern: /^parallelize (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} run faster`,
        changeSentence: `The product now runs ${target} in parallel instead of serially`,
        impactSentence:
          'That shortens wait times, especially on larger or more demanding analyses.',
      };
    },
  },
  {
    id: 'run-fully-in-parallel',
    pattern: /^run (.+) fully in parallel$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} now run in parallel`,
        changeSentence: `The product now runs ${target} fully in parallel`,
        impactSentence:
          'That helps analyses finish faster without asking you to change anything about your workflow.',
      };
    },
  },
  {
    id: 'prewarm-and-reuse',
    pattern: /^prewarm and reuse (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} ${helpers.chooseStartVerb(target)} faster`,
        changeSentence: `The product now prewarms and reuses ${target} before more work begins`,
        impactSentence:
          'That cuts repeated setup overhead and helps larger documents move through analysis faster.',
      };
    },
  },
  {
    id: 'compact',
    pattern: /^compact (.+)$/,
    build: (match, helpers) => {
      const target = helpers.humanizeTarget(match[1]);
      return {
        title: `${target} feels tighter`,
        changeSentence: `${helpers.capitalizeSentence(target)} now uses a more compact layout`,
        impactSentence:
          'That keeps the interface easier to scan without taking useful controls away.',
      };
    },
  },
];

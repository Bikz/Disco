import type { NarrativeDraft } from '../types';
import type { NarrativeHelpers } from './helpers';

type RuleDefinition = {
  id: string;
  pattern: RegExp;
  build: (match: RegExpExecArray, helpers: NarrativeHelpers) => NarrativeDraft;
};

export const productNarrativeRules: RuleDefinition[] = [
  {
    id: 'move-section-nav-scroll-rail',
    pattern: /^move section nav to right-side scroll rail$/,
    build: () => ({
      title: 'Section navigation is easier to follow',
      changeSentence:
        'Section navigation now lives in a right-side scroll rail that stays close while you read',
      impactSentence:
        'That makes it easier to move across long tabs without losing your place.',
    }),
  },
  {
    id: 'make-section-nav-float',
    pattern: /^make section nav float while scrolling$/,
    build: () => ({
      title: 'Section navigation stays visible while you scroll',
      changeSentence:
        'Section navigation now stays visible as you move through longer dashboard tabs',
      impactSentence:
        'That keeps important sections within reach without forcing extra scrolling.',
    }),
  },
  {
    id: 'add-floating-section-nav',
    pattern: /^add floating section nav for multi-section dashboard tabs$/,
    build: () => ({
      title: 'Long dashboard tabs are easier to move through',
      changeSentence:
        'Floating section navigation now appears on multi-section dashboard tabs',
      impactSentence:
        'That gives you a faster way to jump between sections in deeper analyses.',
    }),
  },
  {
    id: 'align-summary-section-nav',
    pattern: /^align summary section nav with canonical sections$/,
    build: () => ({
      title: 'Section navigation matches the page more closely',
      changeSentence:
        'Section navigation now lines up more closely with the sections you actually see on the page',
      impactSentence:
        'That makes moving around the dashboard feel more predictable.',
    }),
  },
  {
    id: 'make-section-nav-visible',
    pattern: /^make section nav visible on multi-section tabs$/,
    build: () => ({
      title: 'Section navigation shows up where it matters',
      changeSentence:
        'Section navigation now appears on multi-section tabs where it adds the most value',
    }),
  },
  {
    id: 'rendering-empty-states-dashboard-tabs',
    pattern:
      /^implement rendering and empty states for the new dashboard tabs$/,
    build: () => ({
      title: 'New dashboard tabs feel complete from day one',
      changeSentence:
        'New dashboard tabs now include both real render states and thoughtful empty states',
      impactSentence:
        'That makes the dashboard easier to explore even before every section has data.',
    }),
  },
  {
    id: 'direct-page-drag-drop',
    pattern: /^add direct page drag and drop and one-click picker$/,
    build: () => ({
      title: 'Uploading documents is faster',
      changeSentence:
        'The upload flow now supports direct page drag and drop alongside a one-click picker',
      impactSentence:
        'That makes getting a new document into the product feel more immediate.',
    }),
  },
  {
    id: 'safe-redirect-url-auth',
    pattern: /^add safe redirect url handling for auth flows$/,
    build: () => ({
      title: 'Sign-in handoffs are smoother',
      changeSentence:
        'Sign-in and redirect flows now handle return URLs more safely and consistently',
      impactSentence:
        'That reduces friction when getting into the product and back to the page you intended to open.',
    }),
  },
  {
    id: 'launch-public-changelog',
    pattern: /^launch public changelog page$/,
    build: () => ({
      title: 'The product now has a public changelog',
      changeSentence:
        'The product now has a public changelog page for following improvements over time',
      impactSentence:
        'That gives customers a clearer view into how the product keeps evolving.',
    }),
  },
  {
    id: 'simplify-public-changelog',
    pattern: /^simplify public changelog timeline$/,
    build: () => ({
      title: 'The changelog is easier to browse',
      changeSentence:
        'The public changelog now focuses on a cleaner timeline of product changes',
      impactSentence:
        'That makes it faster to scan what has shipped without wading through extra framing.',
    }),
  },
  {
    id: 'simplify-footer-status-bar',
    pattern: /^simplify footer status bar$/,
    build: () => ({
      title: 'The footer feels cleaner',
      changeSentence: 'The footer status bar is now simpler and easier to scan',
      impactSentence:
        'That keeps lightweight status information visible without adding visual clutter.',
    }),
  },
];

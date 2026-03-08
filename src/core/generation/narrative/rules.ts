import type { NarrativeDraft } from '../types';
import { type NarrativeHelpers, narrativeHelpers } from './helpers';
import { generalNarrativeRules } from './rules-general';
import { productNarrativeRules } from './rules-product';
import { resilienceNarrativeRules } from './rules-resilience';

export interface NarrativeRule {
  id: string;
  pattern: RegExp;
  build: (
    match: RegExpExecArray,
    helpers: NarrativeHelpers,
  ) => NarrativeDraft | null;
}

const narrativeRules: NarrativeRule[] = [
  ...generalNarrativeRules,
  ...resilienceNarrativeRules,
  ...productNarrativeRules,
];

export function rewriteSpecificCommit(
  normalized: string,
): NarrativeDraft | null {
  for (const rule of narrativeRules) {
    const match = rule.pattern.exec(normalized);
    if (!match) {
      continue;
    }

    const draft = rule.build(match, narrativeHelpers);
    if (draft) {
      return draft;
    }
  }

  return null;
}

export function getNarrativeRules() {
  return narrativeRules;
}

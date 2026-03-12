export function cleanupMessage(subject: string) {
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

export function normalizeForMatch(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function humanizeTarget(value: string) {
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

export function isTechnicalMessage(value: string) {
  return /\b(gemini|schema|metadata|resolver|cache|batch fallback|invalid argument|null-safe|parser|json|csv|db|database|pgbouncer|migration|contract|queue jobs?|references?|wrapped|classification)\b/i.test(
    value,
  );
}

export function stripLeadingVerb(value: string) {
  return value.replace(
    /^(add|implement|launch|ship|make|remove|hide|align|move|refine|redesign|support|improve|streamline|clarify|restore|recover|repair|harden|stabilize)\s+/,
    '',
  );
}

export function chooseBeVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks)\b/.test(
    value,
  )
    ? 'are'
    : 'is';
}

export function chooseHaveVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks)\b/.test(
    value,
  )
    ? 'have'
    : 'has';
}

export function chooseBehaveVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|exports|fallbacks|sorting)\b/.test(
    value,
  )
    ? 'behave'
    : 'behaves';
}

export function chooseFeelVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents)\b/.test(
    value,
  )
    ? 'feel'
    : 'feels';
}

export function chooseMoveVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents)\b/.test(
    value,
  )
    ? 'move'
    : 'moves';
}

export function chooseStartVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents|prompts|categories)\b/.test(
    value,
  )
    ? 'start'
    : 'starts';
}

export function chooseShowVerb(value: string) {
  return /\b(actions|states|tabs|thresholds|tiles|blockers|panels|controls|outputs|fallbacks|documents|prompts|categories|flags)\b/.test(
    value,
  )
    ? 'show'
    : 'shows';
}

export function finalizeTitle(value: string) {
  return restoreProductCasing(capitalizeSentence(value));
}

export function capitalizeSentence(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function ensureSentence(value?: string) {
  if (!value) return '';

  const trimmed = value.trim();
  if (trimmed.length === 0) return '';

  const withCapital = capitalizeSentence(trimmed);
  return /[.!?]$/.test(withCapital) ? withCapital : `${withCapital}.`;
}

export function restoreProductCasing(value: string) {
  return value
    .replace(/\bjson\b/g, 'JSON')
    .replace(/\bcsv\b/g, 'CSV')
    .replace(/\bcim\b/gi, 'CIM')
    .replace(/\bicp\b/gi, 'ICP')
    .replace(/\bui\b/g, 'UI')
    .replace(/\burl\b/g, 'URL')
    .replace(/\burls\b/g, 'URLs');
}

export interface NarrativeHelpers {
  capitalizeSentence: typeof capitalizeSentence;
  chooseBeVerb: typeof chooseBeVerb;
  chooseBehaveVerb: typeof chooseBehaveVerb;
  chooseFeelVerb: typeof chooseFeelVerb;
  chooseHaveVerb: typeof chooseHaveVerb;
  chooseMoveVerb: typeof chooseMoveVerb;
  chooseShowVerb: typeof chooseShowVerb;
  chooseStartVerb: typeof chooseStartVerb;
  humanizeTarget: typeof humanizeTarget;
  isTechnicalMessage: typeof isTechnicalMessage;
}

export const narrativeHelpers: NarrativeHelpers = {
  capitalizeSentence,
  chooseBeVerb,
  chooseBehaveVerb,
  chooseFeelVerb,
  chooseHaveVerb,
  chooseMoveVerb,
  chooseShowVerb,
  chooseStartVerb,
  humanizeTarget,
  isTechnicalMessage,
};

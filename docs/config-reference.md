# Config Reference

Disco reads `disco.config.json` from the current working directory.

## Top-Level Fields

- `productName`
- `repoPath`
- `siteUrl`
- `includeSources`
- `webhookUrl`
- `webhookFormat`
- `bundling`
- `filters`
- `repo`
- `deploy`
- `enrichment`
- `outputs`
- `review`

## `bundling`

- `mode`: `deploy` or `weekly`
- `days`: history lookback window
- `maxEntries`: maximum published entries

## `filters`

Key knobs:

- `customerPathHints`
- `nonCustomerPathHints`
- `internalPathHints`
- `excludedSubjectHints`
- `internalSubjectHints`
- `userFacingRefactorHints`
- `visibleExceptions`

These arrays let each repo tune what qualifies as customer-facing work.

## `repo`

- `provider`: `local`, `github`, or `gitlab`
- `repositoryUrl`
- `owner`
- `name`
- `defaultBranch`

## `deploy`

- `mode`: `git-only`, `webhook`, or `manual`
- `provider`: `none`, `generic`, `vercel`, or `render`
- `environment`

## `enrichment`

- `enabled`
- `provider`: `vertex`, `google-genai`, `openai`, or `openrouter`
- `model`
- `baseUrl`
- `maxConcurrency`
- `timeoutMs`

If `provider` is omitted, Disco auto-detects from env vars in this order:

1. `vertex`
2. `google-genai`
3. `openai`
4. `openrouter`

Canonical env vars:

- Vertex: `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, and ADC credentials
- Google GenAI: `GOOGLE_GENERATIVE_AI_KEY`
- OpenAI: `OPENAI_API_KEY`
- OpenRouter: `OPENROUTER_API_KEY`

## `outputs`

- `feedPath`
- `entriesPath`
- `entriesYamlPath`
- `projectSettingsPath`
- `hostedPage`
- `embed`
- `notifications`

Hosted page and notification settings are part of the shared schema so local
users can generate compatible artifacts, but the managed hosted runtime lives in
Disco Cloud.

## `review`

- `mode`
- `writebackBranch`
- `writebackStrategy`
- `autoPublishOnApproval`
- `reviewers`

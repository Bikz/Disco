# Support Matrix

This matrix separates stable OSS capabilities from experimental surfaces and
Cloud-only product features.

## Runtime and Package Support

| Area | Status | Notes |
| --- | --- | --- |
| Node.js `>=20` | Stable | Required for the published packages. |
| Bun `1.3.x` | Stable for repo development | Preferred package manager for this repository. |
| npm, pnpm, yarn consumers | Stable | Starter templates generate package-manager-specific install commands. |
| ESM packages | Stable | Published packages are ESM-only. |
| Browser import of `@disco/core` | Stable | Use runtime-safe helpers only. |
| Browser import of `@disco/core/node` | Unsupported | Node helpers read git, files, or network. |

## Public API Support

| Import | Status | Use For |
| --- | --- | --- |
| `@disco/core` | Stable | Filtering, bundling, webhook body builders, widget/feed shaping. |
| `@disco/core/node` | Stable | Config, git ingestion, high-level SDK generation, scaffolding, webhooks, artifacts. |
| `@disco/core/types` | Stable | Shared TypeScript contracts. |
| `@discologs/js` | Stable | Browser/app consumption of published feed and widget artifacts. |
| `disco` binary | Stable | CLI automation. |
| `disco` package root import | Unsupported | The CLI package is intentionally binary-only. |
| `@disco/core/src/*` | Unsupported | Private implementation. |

## CLI Support

| Command | Status | Network | Output |
| --- | --- | --- | --- |
| `disco init` | Stable | No | Starter files. |
| `disco templates` | Stable | No | Template list. |
| `disco validate-config` | Stable | No | Config diagnostics and feed path. |
| `disco generate` | Stable | Optional AI only | JSON feed. |
| `disco preview` | Stable | Optional AI only | Feed/widget summary. |
| `disco publish` | Experimental | Optional AI plus webhook when configured | Local JSON feed with `publishedAt`; not hosted Cloud publish. |
| `disco backfill` | Experimental | Optional AI only | Historical feed. |
| `disco webhook deliver` | Experimental | Yes | Sends Slack or Discord webhook body. |

## Templates

| Template | Status | Intended Use |
| --- | --- | --- |
| `local` | Stable | Local development and simple prebuild use. |
| `github-actions` | Stable | Generate in GitHub Actions before build/deploy. |
| `generic-ci` | Stable | Portable CI shell script. |
| `deploy-hook` | Experimental | Provider-specific post-deploy hooks. |

## Provider Support

| Provider Area | Stable OSS | Experimental OSS | Cloud Required |
| --- | --- | --- | --- |
| Local git repo ingestion | Yes |  |  |
| GitHub repository metadata | Git URLs and PR links | GitHub API adapters | GitHub App onboarding |
| GitLab repository metadata | Git URLs | GitLab beta adapters | Flagged Cloud beta only |
| Bitbucket repository metadata | Git URLs | Bitbucket beta adapters | Flagged Cloud beta only |
| Deploy provider `none` | Yes |  |  |
| Deploy provider `generic` | Yes |  |  |
| Vercel/Render deploy correlation |  | Config shape and generic hooks | Managed deploy sync |
| Slack/Discord payload delivery | Yes |  | Managed delivery history |
| Email digest |  | Config shape | Yes |

## AI Enrichment

| Provider | Status | Required Env |
| --- | --- | --- |
| No AI / deterministic generation | Stable | None |
| Google GenAI | Experimental | `GOOGLE_GENERATIVE_AI_KEY` |
| Vertex AI | Experimental | `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, ADC/service account |
| OpenAI | Experimental | `OPENAI_API_KEY` |
| OpenRouter | Experimental | `OPENROUTER_API_KEY` |

If no valid provider credentials are present, Disco keeps the deterministic
feed instead of failing generation.

## Cloud-Only Features

These are not part of the OSS package contract:

- hosted review and approval dashboard
- GitHub App installation flow
- team permissions, billing, analytics, and account management
- managed hosted changelog pages and managed custom domains
- managed email digest delivery
- Cloud database schemas, queues, jobs, and web routes

OSS config may include Cloud-compatible fields so teams can migrate later, but
those fields do not imply that the OSS CLI hosts or manages Cloud features.

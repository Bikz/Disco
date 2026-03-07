# Disco Architecture Context for AI Agents

Welcome to Disco. This file serves as context and guidelines for AI agents working in this repository. 

Disco is an AI-powered changelog generator. It is designed to sit alongside a target repository (e.g., `DealScan`), analyze its git history, and generate a polished, customer-facing JSON changelog feed.

## The Architecture

Disco operates primarily through the `scripts/generate-updates.ts` script.

### 1. Configuration (`disco.config.json`)
Disco uses an ignored `disco.config.json` (template in `disco.config.example.json`) to control how far back to read history (`days`), the maximum number of entries to process (`maxEntries`), and the bundled `mode` (usually `"deploy"`).

### 2. Git History Collector
The script runs a hardcoded `git log` command to slice the target repository's history, parsing standard Conventional Commits alongside raw commit subjects and file path hints. 

### 3. Filtering Heuristics
Because not all commits belong in a public changelog, the pipeline strips out internal noise. Functions like `isCustomerVisible()`, `looksInternal()`, and `isUserFacingRefactor()` use regex arrays and path lists to aggressively filter down to features, major fixes, and user-facing improvements.

### 4. Rule-based Processing
Before AI enrichment, the script maps matched commits over a sprawling set of regex heuristics (like `rewriteSpecificCommit()`). This layer converts basic commit narratives to readable sentences, infers `themes`, and extracts `sources` (the underlying commit SHAs and titles).

### 5. AI Enrichment (The Engine)
We use `openai` (`gpt-4o-mini`) to generate the final human-readable narrative. 
- During `bundleCommits`, the script calls `stampDayTitles()` (or `enrichWithAI()` in the async flow) to cluster all shipped updates by calendar day.
- A batch request is sent to the OpenAI Responses API carrying the rule-based processed title and the raw git commit lines.
- The AI rewrites the day with a synthesized `dayTitle`, `dayDescription`, and cleaner, punchier bullet points for individual `entries`.
- These fields are mapped directly to the `DiscoEntry` TypeScript interface.

### 6. Output (`changelog-feed.json`)
The script dumps a perfectly shaped JSON object that the target client application reads. 

## Key Files to Know

- `scripts/generate-updates.ts` - The entry point for the pipeline. Where git logic, formatting rules, and AI calls happen.
- `src/lib/types.ts` - Contains the foundational TypeScript models like `DiscoEntry`, which defines the exact shape of the output payload.
- `package.json` - Notice the `export:dealscan:web` command, which represents the primary user workflow of compiling the feed and pushing it into the neighbor repository's web app source.

## AI Agent Guidelines 

- **Always verify environment variables:** Disco relies on `OPENAI_API_KEY` for its core function. It expects `.envrc` or `.env.local` injection.
- **Do not alter the generated output shape blindly:** Target applications map their React components strictly to `DiscoEntry` boundaries (`id`, `shippedAt`, `dayTitle`, `dayDescription`, `summary`, etc.). Any schema changes MUST be synchronized with the frontend that consumes it.
- **Respect the style guide in `AI_SYSTEM_PROMPT`:** The AI prompt forces a specific voice. No buzzwords, no corporate marketing-speak padding (e.g., "we're thrilled to announce"). 
- **Deterministic fallback:** If `OPENAI_API_KEY` is missing, the code gracefully falls back to the deterministic, rule-based strings generated earlier in the cycle. Do not break this fallback pipeline when editing the AI flow.

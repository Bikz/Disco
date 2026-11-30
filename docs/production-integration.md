# Production Integration

This is the canonical guide for running Disco in real app delivery pipelines.

## Choose an Integration Mode

| Mode | Best For | Starter |
| --- | --- | --- |
| Local dev / prebuild | Small apps and docs sites | `disco init --template local` |
| GitHub Actions | GitHub-hosted CI/deploys | `disco init --template github-actions` |
| Generic CI | Buildkite, CircleCI, GitLab CI, Jenkins, self-hosted CI | `disco init --template generic-ci` |
| Post-deploy hook | Teams that only publish updates after production deploy success | `disco init --template deploy-hook` |

## Local Dev / Prebuild

```bash
bunx disco init --template local --repo .
bunx disco validate-config
bunx disco generate
```

Then wire generation into your app:

```json
{
  "scripts": {
    "prebuild": "disco generate",
    "build": "next build"
  }
}
```

## GitHub Actions

Use the official composite action when you want the smallest workflow:

```yaml
steps:
  - uses: actions/checkout@v4
    with:
      fetch-depth: 0
  - uses: Bikz/Disco/actions/generate@main
    with:
      output: public/changelog/feed.json
```

Use the starter template when you want local files committed into your repo:

```bash
bunx disco init --template github-actions --repo .
```

The generated workflow:

- checks out full git history
- installs dependencies
- validates `disco.config.json`
- generates the feed
- uploads the feed artifact

Add your deploy step after generation if the app build should include the
latest changelog feed.

## Generic CI

```bash
bunx disco init --template generic-ci --repo . --package-manager npm
```

Run the generated script from your CI job:

```bash
bash scripts/disco-ci.sh
```

The script is intentionally portable and can run before a build, before a docs
publish step, or before a static asset upload.

## Post-Deploy Hook

```bash
bunx disco init --template deploy-hook --repo .
```

Run the generated `scripts/disco-post-deploy.mjs` only after your deploy
provider confirms production success. Use this when deployed production is the
source of truth for what shipped.

## Artifact Contract

The JSON feed path is configured at `outputs.feedPath`.

Default:

```text
src/data/generated-updates.json
```

Common production alternatives:

```text
public/changelog/feed.json
apps/web/src/data/generated-updates.json
dist/changelog/generated-updates.json
```

Whatever path you choose, treat that file as the integration artifact. Your app
can render it directly, upload it to object storage, or pass it to a webhook
delivery step.

## Production Guardrails

- Run `disco validate-config` before generation.
- Use full git history in CI (`fetch-depth: 0` in GitHub Actions).
- Set `enrichment.enabled: false` unless AI credentials are intentionally
  configured. The non-LLM evidence path remains deterministic and valid.
- Keep `outputs.feedPath` inside an app-controlled artifact directory.
- Do not import `disco` or `@disco/core/src/*` from app code.
- Pin package versions for production builds.
- If you already use semantic-release, run `disco validate-config` and
  `disco generate` before your semantic-release step. See
  [Release Semantics](./release-semantics.md).
- Preserve pull request, build, deployment, and tag metadata in CI when
  available, then pass it through the evidence SDK APIs instead of flattening
  it into commit messages.

## Example

See [Production Integration Example](../examples/production-integration/README.md)
for a runnable SDK-style integration that imports the package like an external
team would.

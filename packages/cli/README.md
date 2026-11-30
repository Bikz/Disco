# disco

`disco` is the public CLI for generating Disco changelog feeds from git history.

## Install

```bash
npm install --save-dev disco
```

## First run

```bash
disco init --repo .
disco validate-config
disco generate
```

This writes `src/data/generated-updates.json` by default.

## Starter templates

```bash
disco templates
disco init --template github-actions --repo .
disco init --template generic-ci --repo . --package-manager npm
disco init --template deploy-hook --repo .
```

Common commands:

```bash
disco init
disco generate
disco preview
disco publish
disco validate-config
disco webhook deliver
```

`disco publish` is a local artifact command. It stamps the generated feed with
`publishedAt` and can deliver configured webhooks; hosted approval, immutable
versioning, and latest aliases are Disco Cloud features.

`disco generate` supports optional enrichment with Vertex AI, Google GenAI,
OpenAI Responses, and OpenRouter. See the root Getting Started guide for env
setup examples.

See the root repository docs for installation and configuration:

- [Getting Started](https://github.com/Bikz/Disco/blob/main/docs/getting-started.md)
- [Config Reference](https://github.com/Bikz/Disco/blob/main/docs/config-reference.md)
- [Programmatic API](https://github.com/Bikz/Disco/blob/main/docs/programmatic-api.md)
- [Widget & Embed Guide](https://github.com/Bikz/Disco/blob/main/docs/widget-embed-guide.md)

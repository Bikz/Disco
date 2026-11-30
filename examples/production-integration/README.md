# Production Integration Example

This example shows how an external app can use the published Disco packages.
It does not import repository source files or private CLI internals.

## Run

```bash
bun run example:production
```

The demo uses `@disco/core/node` to generate a feed from supplied commit data
and prints the artifact path your app would publish or render.

## Outside This Repository

Install the public packages in your app:

```bash
bun add @disco/core
bun add @discologs/js
bun add -d disco
```

Then choose one integration path:

- CLI: `bunx disco init --repo . && bunx disco generate`
- SDK: call `generateDiscoFeed()` from `@disco/core/node`
- App-side client: use `createDiscologsClient()` from `@discologs/js` after
  the feed is published somewhere your frontend can fetch it

The config in `disco.config.json` is intentionally minimal and OSS-only. Disco
Cloud-only fields such as hosted review dashboards, billing, analytics, and
managed custom domains are not required for this example.

# @discologs/js

`@discologs/js` is the browser and app SDK for consuming Discologs public
artifacts. Use it when you want your own frontend to fetch the hosted
`feed.json` or `widget.json` produced by Disco Cloud or by an OSS pipeline that
publishes the same artifact shape.

```ts
import { createDiscologsClient } from '@discologs/js';

const discologs = createDiscologsClient({
  baseUrl: 'https://discologs.com',
  project: 'acme/platform',
});

const feed = await discologs.getFeed();
const latest = await discologs.getLatestEntries({ limit: 3 });
```

You can also point the client at a static feed:

```ts
const discologs = createDiscologsClient({
  feedUrl: '/changelog/feed.json',
  widgetUrl: '/changelog/widget.json',
});
```

The package does not generate changelogs. Generation belongs to the `disco`
CLI or `@disco/core/node`; this package is only for app-side consumption of
already-published artifacts.

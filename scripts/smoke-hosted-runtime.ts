import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { main } from '../workers/disco-worker/smoke-hosted-runtime';

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  await main();
}

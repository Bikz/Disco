import path from 'node:path';
import { pathToFileURL } from 'node:url';

export * from '../packages/cli/src/generate-updates';

import { main } from '../packages/cli/src/generate-updates';

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  await main();
}

import {
  createDiscoCloudApiServer,
  loadCloudState,
  loadDiscoConfig,
} from '../src/core/server';
import { discoFeed } from '../src/data/disco-cloud';

const config = await loadDiscoConfig();
const state = await loadCloudState(discoFeed, process.cwd(), config);
const server = createDiscoCloudApiServer({
  config,
  initialState: state,
  seedFeed: discoFeed,
  repoRoot: process.cwd(),
});

const port = Number(process.env.DISCO_API_PORT ?? 8787);
server.listen(port, () => {
  console.log(`Disco Cloud API listening on http://localhost:${port}`);
});

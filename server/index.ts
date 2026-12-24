import { DB_PATH, seedConfiguredCharacters } from './db/index.ts';
import { getProviderStatus } from './provider.ts';
import { handleRequest } from './routes/index.ts';

const PORT = Number(process.env.API_PORT || 3001);

seedConfiguredCharacters();

Bun.serve({
  port: PORT,
  fetch: handleRequest,
});

const status = getProviderStatus();
console.log(
  `Cozy Cottage AI server listening on http://localhost:${PORT} (provider=${status.provider}, model=${status.model}, aiEnabled=${status.aiEnabled})`,
);
console.log(`SQLite DB: ${DB_PATH}`);

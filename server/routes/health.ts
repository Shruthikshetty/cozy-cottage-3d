import { HISTORY_THRESHOLD } from '../ai.ts';
import { DB_PATH } from '../db/index.ts';
import { getProviderStatus } from '../provider.ts';
import { json } from '../utils/http.ts';

export function handleHealth(): Response {
  return json({
    ok: true,
    dbPath: DB_PATH,
    historyThreshold: HISTORY_THRESHOLD,
    ...getProviderStatus(),
  });
}

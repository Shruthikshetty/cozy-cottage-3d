import { DB_PATH, addMessage, getMemorySnapshot, listCharacters } from './db.ts';
import { chatWithResident, decideNextAction, HISTORY_THRESHOLD, type NeedsState } from './ai.ts';
import { getProviderStatus } from './provider.ts';

const PORT = Number(process.env.API_PORT || 3001);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function parseNeeds(raw: unknown): NeedsState {
  const n = (raw ?? {}) as Partial<NeedsState>;
  const clamp = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback;
  return {
    energy: clamp(n.energy, 80),
    hunger: clamp(n.hunger, 80),
    fun: clamp(n.fun, 75),
    hygiene: clamp(n.hygiene, 85),
  };
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });

    const url = new URL(req.url);

    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return json({
          ok: true,
          dbPath: DB_PATH,
          historyThreshold: HISTORY_THRESHOLD,
          ...getProviderStatus(),
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/characters') {
        return json({ characters: listCharacters() });
      }

      if (req.method === 'GET' && url.pathname === '/api/memory') {
        const characterId = url.searchParams.get('characterId') || 'alex';
        return json({
          ...getMemorySnapshot(characterId),
          historyThreshold: HISTORY_THRESHOLD,
          ...getProviderStatus(characterId),
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/decide') {
        const body = (await req.json()) as {
          characterId?: string;
          day?: number;
          timeMinutes?: number;
          needs?: NeedsState;
        };
        const result = await decideNextAction({
          characterId: body.characterId || 'alex',
          day: Number(body.day || 1),
          timeMinutes: Number(body.timeMinutes || 540),
          needs: parseNeeds(body.needs),
        });
        return json(result);
      }

      if (req.method === 'POST' && url.pathname === '/api/chat') {
        const body = (await req.json()) as {
          characterId?: string;
          message?: string;
          day?: number;
          timeMinutes?: number;
          needs?: NeedsState;
        };
        const message = (body.message || '').trim();
        if (!message) return json({ error: 'message is required' }, 400);

        const result = await chatWithResident({
          characterId: body.characterId || 'alex',
          message,
          day: Number(body.day || 1),
          timeMinutes: Number(body.timeMinutes || 540),
          needs: parseNeeds(body.needs),
        });
        return json(result);
      }

      if (req.method === 'POST' && url.pathname === '/api/event') {
        const body = (await req.json()) as { characterId?: string; content?: string };
        if (!body.content?.trim()) return json({ error: 'content is required' }, 400);
        const row = addMessage(body.characterId || 'alex', 'event', body.content);
        return json({ ok: true, row });
      }

      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error('[server] Error handling request:', err);
      return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
    }
  },
});

const status = getProviderStatus();
console.log(
  `Cozy Cottage AI server listening on http://localhost:${PORT} (provider=${status.provider}, model=${status.model}, aiEnabled=${status.aiEnabled})`
);
console.log(`SQLite DB: ${DB_PATH}`);

import { CORS_HEADERS, json } from '../utils/http.ts';
import { handleChat, handleConverse, handleDecide, handleEvent } from './ai.ts';
import { handleGetMemory, handleListCharacters } from './characters.ts';
import { handleHealth } from './health.ts';

export async function handleRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });

  const url = new URL(req.url);

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') return handleHealth();
    if (req.method === 'GET' && url.pathname === '/api/characters') return handleListCharacters();
    if (req.method === 'GET' && url.pathname === '/api/memory') return handleGetMemory(url);

    if (req.method === 'POST' && url.pathname === '/api/decide') return await handleDecide(req);
    if (req.method === 'POST' && url.pathname === '/api/chat') return await handleChat(req);
    if (req.method === 'POST' && url.pathname === '/api/converse') return await handleConverse(req);
    if (req.method === 'POST' && url.pathname === '/api/event') return await handleEvent(req);

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    console.error('[server] Error handling request:', err);
    return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
  }
}

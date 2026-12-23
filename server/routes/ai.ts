import { chatWithResident, converseResidents, decideNextAction } from '../ai.ts';
import { addMessage } from '../db/index.ts';
import { json, parseJson } from '../utils/http.ts';
import {
  chatBodySchema,
  converseBodySchema,
  decideBodySchema,
  eventBodySchema,
} from '../utils/schemas.ts';

export async function handleDecide(req: Request): Promise<Response> {
  const parsed = await parseJson(req, decideBodySchema);
  if (!parsed.ok) return parsed.response;
  const result = await decideNextAction(parsed.data);
  return json(result);
}

export async function handleChat(req: Request): Promise<Response> {
  const parsed = await parseJson(req, chatBodySchema);
  if (!parsed.ok) return parsed.response;
  const result = await chatWithResident(parsed.data);
  return json(result);
}

export async function handleConverse(req: Request): Promise<Response> {
  const parsed = await parseJson(req, converseBodySchema);
  if (!parsed.ok) return parsed.response;
  const result = await converseResidents(parsed.data);
  return json(result);
}

export async function handleEvent(req: Request): Promise<Response> {
  const parsed = await parseJson(req, eventBodySchema);
  if (!parsed.ok) return parsed.response;
  const row = addMessage(parsed.data.characterId, 'event', parsed.data.content);
  return json({ ok: true, row });
}

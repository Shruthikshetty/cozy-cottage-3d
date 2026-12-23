import { HISTORY_THRESHOLD } from '../ai.ts';
import { getMemorySnapshot, getRelationshipsForCharacter, listCharacters } from '../db/index.ts';
import { getProviderStatus } from '../provider.ts';
import { json } from '../utils/http.ts';

export function handleListCharacters(): Response {
  return json({ characters: listCharacters() });
}

export function handleGetMemory(url: URL): Response {
  const characterId = url.searchParams.get('characterId') || 'alex';
  return json({
    ...getMemorySnapshot(characterId),
    relationships: getRelationshipsForCharacter(characterId),
    historyThreshold: HISTORY_THRESHOLD,
    ...getProviderStatus(characterId),
  });
}

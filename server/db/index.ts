export { DB_PATH, db, initSchema, resolveDataDir } from './client.ts';
export {
  ensureCharacter,
  listCharacters,
  seedConfiguredCharacters,
} from './charactersRepo.ts';
export {
  addMessage,
  getAllMessagesForCompression,
  getMessageCount,
  getRecentMessages,
} from './messagesRepo.ts';
export {
  applyCompression,
  getMemorySnapshot,
  searchLongTermMemories,
} from './memoryRepo.ts';
export {
  getAllRelationships,
  getOrCreateRelationship,
  getRelationshipsForCharacter,
  updateRelationship,
} from './relationshipsRepo.ts';

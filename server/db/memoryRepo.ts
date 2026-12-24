import { MEMORY_SNAPSHOT_LTM_LIMIT, MEMORY_SNAPSHOT_RECENT_LIMIT } from '../../shared/constants.ts';
import type { CompressionCommit, LongTermMemoryRow } from '../types.ts';
import { ensureCharacter } from './charactersRepo.ts';
import { DB_PATH, db } from './client.ts';
import { getMessageCount, getRecentMessages } from './messagesRepo.ts';

function buildFtsQuery(raw: string): string {
  const words = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 6);
  if (words.length === 0) return '';
  return words.map((w) => `${w}*`).join(' OR ');
}

export function searchLongTermMemories(
  characterId: string,
  query: string,
  limit = 4,
): LongTermMemoryRow[] {
  const ftsQuery = buildFtsQuery(query);
  if (ftsQuery) {
    try {
      const matched = db
        .query<LongTermMemoryRow, [string, string, number]>(
          `SELECT m.id, m.character_id, m.content, m.importance, m.created_at
           FROM long_term_memories_fts f
           JOIN long_term_memories m ON m.id = f.memory_id
           WHERE long_term_memories_fts MATCH ? AND f.character_id = ?
           ORDER BY bm25(long_term_memories_fts) ASC, m.importance DESC
           LIMIT ?`,
        )
        .all(ftsQuery, characterId, limit);
      if (matched.length > 0) return matched;
    } catch {
      // Fall through to recent memories if FTS match syntax rejects input.
    }
  }

  return db
    .query<LongTermMemoryRow, [string, number]>(
      `SELECT id, character_id, content, importance, created_at
       FROM long_term_memories
       WHERE character_id = ?
       ORDER BY importance DESC, id DESC
       LIMIT ?`,
    )
    .all(characterId, limit);
}

const commitCompressionTx = db.transaction((input: CompressionCommit) => {
  const now = new Date().toISOString();

  db.query(
    'UPDATE characters SET short_term_memory = ?, personality = ?, updated_at = ? WHERE id = ?',
  ).run(input.shortTermMemory, input.personality, now, input.characterId);

  const insertLtm = db.query(
    'INSERT INTO long_term_memories (character_id, content, importance, created_at) VALUES (?, ?, ?, ?)',
  );
  const insertFts = db.query(
    'INSERT INTO long_term_memories_fts (content, character_id, memory_id) VALUES (?, ?, ?)',
  );

  for (const fact of input.longTermFacts) {
    const content = fact.content.trim();
    if (!content) continue;
    const importance = Math.min(5, Math.max(1, Math.round(fact.importance ?? 3)));
    const res = insertLtm.run(input.characterId, content, importance, now);
    insertFts.run(content, input.characterId, Number(res.lastInsertRowid));
  }

  if (input.archivedIds.length > 0) {
    const placeholders = input.archivedIds.map(() => '?').join(',');
    db.query(`DELETE FROM messages WHERE character_id = ? AND id IN (${placeholders})`).run(
      input.characterId,
      ...input.archivedIds,
    );
  }
});

export function applyCompression(input: CompressionCommit): void {
  commitCompressionTx(input);
}

export function getMemorySnapshot(characterId: string) {
  const character = ensureCharacter(characterId);
  const messageCount = getMessageCount(characterId);
  const recentMessages = getRecentMessages(characterId, MEMORY_SNAPSHOT_RECENT_LIMIT);
  const longTermMemories = db
    .query<LongTermMemoryRow, [string, number]>(
      'SELECT * FROM long_term_memories WHERE character_id = ? ORDER BY id DESC LIMIT ?',
    )
    .all(characterId, MEMORY_SNAPSHOT_LTM_LIMIT);

  return {
    dbPath: DB_PATH,
    character,
    messageCount,
    recentMessages,
    longTermMemories,
  };
}

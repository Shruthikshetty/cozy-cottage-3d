import { CHARACTER_CONFIGS, getCharacterConfig } from '../characters.config.ts';
import type { CharacterRow } from '../types.ts';
import { db } from './client.ts';

function seedStarterMemories(characterId: string, now: string): void {
  const starter = getCharacterConfig(characterId);
  if (!starter?.backgroundFacts.length) return;

  const insertLtm = db.query(
    'INSERT INTO long_term_memories (character_id, content, importance, created_at) VALUES (?, ?, ?, ?)',
  );
  const insertFts = db.query(
    'INSERT INTO long_term_memories_fts (content, character_id, memory_id) VALUES (?, ?, ?)',
  );
  for (const fact of starter.backgroundFacts) {
    const res = insertLtm.run(characterId, fact.content, fact.importance, now);
    insertFts.run(fact.content, characterId, Number(res.lastInsertRowid));
  }
}

export function ensureCharacter(
  id: string,
  name?: string,
  defaultPersonality?: string,
): CharacterRow {
  const existing = db
    .query<CharacterRow, [string]>('SELECT * FROM characters WHERE id = ?')
    .get(id);
  const starter = getCharacterConfig(id);

  if (existing) {
    if (starter) {
      const ltmCount =
        db
          .query<{ count: number }, [string]>(
            'SELECT COUNT(*) as count FROM long_term_memories WHERE character_id = ?',
          )
          .get(id)?.count ?? 0;
      const now = new Date().toISOString();
      if (ltmCount === 0 && starter.backgroundFacts.length > 0) {
        seedStarterMemories(id, now);
      }
      if (!existing.short_term_memory && starter.shortTermMemory) {
        db.query('UPDATE characters SET short_term_memory = ?, updated_at = ? WHERE id = ?').run(
          starter.shortTermMemory,
          now,
          id,
        );
        return { ...existing, short_term_memory: starter.shortTermMemory, updated_at: now };
      }
    }
    return existing;
  }

  const resolvedName = name ?? starter?.name ?? id.charAt(0).toUpperCase() + id.slice(1);
  const resolvedPersonality =
    defaultPersonality ?? starter?.personality ?? CHARACTER_CONFIGS.alex.personality;
  const resolvedStm = starter?.shortTermMemory ?? '';
  const now = new Date().toISOString();

  db.query(
    'INSERT INTO characters (id, name, personality, short_term_memory, updated_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, resolvedName, resolvedPersonality, resolvedStm, now);

  seedStarterMemories(id, now);

  return {
    id,
    name: resolvedName,
    personality: resolvedPersonality,
    short_term_memory: resolvedStm,
    updated_at: now,
  };
}

export function listCharacters(): CharacterRow[] {
  return db.query<CharacterRow, []>('SELECT * FROM characters ORDER BY id ASC').all();
}

export function seedConfiguredCharacters(): void {
  for (const cfg of Object.values(CHARACTER_CONFIGS)) {
    ensureCharacter(cfg.id);
  }
}

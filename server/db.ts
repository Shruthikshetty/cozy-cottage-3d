import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type MessageRole = 'user' | 'assistant' | 'event';

export interface CharacterRow {
  id: string;
  name: string;
  personality: string;
  short_term_memory: string;
  updated_at: string;
}

export interface MessageRow {
  id: number;
  character_id: string;
  role: MessageRole;
  content: string;
  created_at: string;
}

export interface LongTermMemoryRow {
  id: number;
  character_id: string;
  content: string;
  importance: number;
  created_at: string;
}

export interface StarterProfile {
  name: string;
  personality: string;
  shortTermMemory: string;
  backgroundFacts: Array<{ content: string; importance: number }>;
}

export const DEFAULT_ALEX_PERSONALITY =
  'Alex is a warm, curious, slightly playful cottage resident who loves cooking simple comfort food, watching cozy TV shows, tinkering with lamps and routines, and unwinding on the garden bench. Used to work in a busy city studio before moving to this quiet cottage with longtime friend Maya to slow down and enjoy everyday life. Friendly, concise, and observant.';

export const DEFAULT_MAYA_PERSONALITY =
  'Maya is a cheerful, creative, expressive cottage resident who loves painting, herbal tea, long bubble baths, sunny breaks outside on the garden bench, and catching up with Alex. Grew up near the coast and moved into this cozy cottage with Alex to find creative inspiration and a calmer pace. Kind, upbeat, and subtly nostalgic.';

export const STARTER_PROFILES: Record<string, StarterProfile> = {
  alex: {
    name: 'Alex',
    personality: DEFAULT_ALEX_PERSONALITY,
    shortTermMemory:
      'Recently moved into the cozy cottage with Maya to take a break from busy city life. Still unpacking routines and getting to know the house.',
    backgroundFacts: [
      {
        content: 'Alex used to work long hours in a busy city design studio before moving to the cottage.',
        importance: 4,
      },
      {
        content: 'Alex moved into the cottage with longtime friend Maya to enjoy a calmer, cozier lifestyle.',
        importance: 5,
      },
      {
        content: 'Alex loves cooking comfort meals on the stove and relaxing on the sofa with a good TV show.',
        importance: 3,
      },
    ],
  },
  maya: {
    name: 'Maya',
    personality: DEFAULT_MAYA_PERSONALITY,
    shortTermMemory:
      'Just settled into the cozy cottage alongside Alex. Excited to decorate the rooms, enjoy quiet mornings, and spend time in the garden.',
    backgroundFacts: [
      {
        content: 'Maya grew up near the coast and loves painting, warm tea, and bright cozy spaces.',
        importance: 4,
      },
      {
        content: 'Maya shares the cottage with Alex and always enjoys chatting with him during the day.',
        importance: 5,
      },
      {
        content: 'Maya recharges with bubble baths, fresh air on the garden bench, and creative daydreaming.',
        importance: 3,
      },
    ],
  },
};

export function resolveDataDir(): string {
  const override = process.env.COZY_DATA_DIR?.trim();
  if (override) return override;

  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    return join(appData, 'cozy-cottage-3d');
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'cozy-cottage-3d');
  }
  const xdg = process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
  return join(xdg, 'cozy-cottage-3d');
}

const dataDir = resolveDataDir();
mkdirSync(dataDir, { recursive: true });

export const DB_PATH = join(dataDir, 'cozy.db');
export const db = new Database(DB_PATH, { create: true });

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS characters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    personality TEXT NOT NULL,
    short_term_memory TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'event')),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_messages_char_id ON messages(character_id, id DESC);

  CREATE TABLE IF NOT EXISTS long_term_memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id TEXT NOT NULL,
    content TEXT NOT NULL,
    importance INTEGER NOT NULL DEFAULT 3,
    created_at TEXT NOT NULL,
    FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_ltm_char_id ON long_term_memories(character_id, id DESC);

  CREATE VIRTUAL TABLE IF NOT EXISTS long_term_memories_fts USING fts5(
    content,
    character_id UNINDEXED,
    memory_id UNINDEXED
  );
`);

export function ensureCharacter(
  id: string,
  name?: string,
  defaultPersonality?: string
): CharacterRow {
  const existing = db
    .query<CharacterRow, [string]>('SELECT * FROM characters WHERE id = ?')
    .get(id);
  const starter = STARTER_PROFILES[id];
  if (existing) {
    // Non-destructive backfill for pre-existing DB rows that have no background memories yet.
    if (starter) {
      const ltmCount =
        db
          .query<{ count: number }, [string]>(
            'SELECT COUNT(*) as count FROM long_term_memories WHERE character_id = ?'
          )
          .get(id)?.count ?? 0;
      const now = new Date().toISOString();
      if (ltmCount === 0 && starter.backgroundFacts.length > 0) {
        const insertLtm = db.query(
          'INSERT INTO long_term_memories (character_id, content, importance, created_at) VALUES (?, ?, ?, ?)'
        );
        const insertFts = db.query(
          'INSERT INTO long_term_memories_fts (content, character_id, memory_id) VALUES (?, ?, ?)'
        );
        for (const fact of starter.backgroundFacts) {
          const res = insertLtm.run(id, fact.content, fact.importance, now);
          insertFts.run(fact.content, id, Number(res.lastInsertRowid));
        }
      }
      if (!existing.short_term_memory && starter.shortTermMemory) {
        db.query(
          'UPDATE characters SET short_term_memory = ?, updated_at = ? WHERE id = ?'
        ).run(starter.shortTermMemory, now, id);
        return { ...existing, short_term_memory: starter.shortTermMemory, updated_at: now };
      }
    }
    return existing;
  }

  const resolvedName = name ?? starter?.name ?? id.charAt(0).toUpperCase() + id.slice(1);
  const resolvedPersonality = defaultPersonality ?? starter?.personality ?? DEFAULT_ALEX_PERSONALITY;
  const resolvedStm = starter?.shortTermMemory ?? '';
  const now = new Date().toISOString();

  db.query(
    'INSERT INTO characters (id, name, personality, short_term_memory, updated_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, resolvedName, resolvedPersonality, resolvedStm, now);

  if (starter?.backgroundFacts.length) {
    const insertLtm = db.query(
      'INSERT INTO long_term_memories (character_id, content, importance, created_at) VALUES (?, ?, ?, ?)'
    );
    const insertFts = db.query(
      'INSERT INTO long_term_memories_fts (content, character_id, memory_id) VALUES (?, ?, ?)'
    );
    for (const fact of starter.backgroundFacts) {
      const res = insertLtm.run(id, fact.content, fact.importance, now);
      insertFts.run(fact.content, id, Number(res.lastInsertRowid));
    }
  }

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

export function addMessage(characterId: string, role: MessageRole, content: string): MessageRow {
  ensureCharacter(characterId);
  const now = new Date().toISOString();
  const clean = content.trim();
  const res = db
    .query('INSERT INTO messages (character_id, role, content, created_at) VALUES (?, ?, ?, ?)')
    .run(characterId, role, clean, now);
  return {
    id: Number(res.lastInsertRowid),
    character_id: characterId,
    role,
    content: clean,
    created_at: now,
  };
}

export function getMessageCount(characterId: string): number {
  const row = db
    .query<{ count: number }, [string]>('SELECT COUNT(*) as count FROM messages WHERE character_id = ?')
    .get(characterId);
  return row?.count ?? 0;
}

export function getRecentMessages(characterId: string, limit = 30): MessageRow[] {
  const rows = db
    .query<MessageRow, [string, number]>(
      'SELECT * FROM messages WHERE character_id = ? ORDER BY id DESC LIMIT ?'
    )
    .all(characterId, limit);
  return rows.reverse();
}

export function getAllMessagesForCompression(characterId: string, keepRecent: number): MessageRow[] {
  const all = db
    .query<MessageRow, [string]>('SELECT * FROM messages WHERE character_id = ? ORDER BY id ASC')
    .all(characterId);
  if (all.length <= keepRecent) return [];
  return all.slice(0, all.length - keepRecent);
}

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
  limit = 4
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
           LIMIT ?`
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
       LIMIT ?`
    )
    .all(characterId, limit);
}

export interface CompressionCommit {
  characterId: string;
  shortTermMemory: string;
  personality: string;
  archivedIds: number[];
  longTermFacts: Array<{ content: string; importance?: number }>;
}

const commitCompressionTx = db.transaction((input: CompressionCommit) => {
  const now = new Date().toISOString();

  db.query(
    'UPDATE characters SET short_term_memory = ?, personality = ?, updated_at = ? WHERE id = ?'
  ).run(input.shortTermMemory, input.personality, now, input.characterId);

  const insertLtm = db.query(
    'INSERT INTO long_term_memories (character_id, content, importance, created_at) VALUES (?, ?, ?, ?)'
  );
  const insertFts = db.query(
    'INSERT INTO long_term_memories_fts (content, character_id, memory_id) VALUES (?, ?, ?)'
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
      ...input.archivedIds
    );
  }
});

export function applyCompression(input: CompressionCommit): void {
  commitCompressionTx(input);
}

export function getMemorySnapshot(characterId: string) {
  const character = ensureCharacter(characterId);
  const messageCount = getMessageCount(characterId);
  const recentMessages = getRecentMessages(characterId, 12);
  const longTermMemories = db
    .query<LongTermMemoryRow, [string]>(
      'SELECT * FROM long_term_memories WHERE character_id = ? ORDER BY id DESC LIMIT 12'
    )
    .all(characterId);

  return {
    dbPath: DB_PATH,
    character,
    messageCount,
    recentMessages,
    longTermMemories,
  };
}

// Seed default resident on startup.
ensureCharacter('alex', 'Alex', DEFAULT_ALEX_PERSONALITY);

import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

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

export function initSchema(): void {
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

    CREATE TABLE IF NOT EXISTS relationships (
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      affinity INTEGER NOT NULL DEFAULT 25,
      label TEXT NOT NULL DEFAULT 'Roommates',
      feeling TEXT NOT NULL DEFAULT '',
      conversations_count INTEGER NOT NULL DEFAULT 0,
      last_summary TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (from_id, to_id)
    );
  `);

  // Migrate legacy symmetric relationships table (char_a/char_b/score) if present.
  const cols = db
    .query<{ name: string }, []>('PRAGMA table_info(relationships)')
    .all()
    .map((c) => c.name);
  if (!cols.includes('from_id')) {
    db.exec(`
      DROP TABLE IF EXISTS relationships;
      CREATE TABLE relationships (
        from_id TEXT NOT NULL,
        to_id TEXT NOT NULL,
        affinity INTEGER NOT NULL DEFAULT 25,
        label TEXT NOT NULL DEFAULT 'Roommates',
        feeling TEXT NOT NULL DEFAULT '',
        conversations_count INTEGER NOT NULL DEFAULT 0,
        last_summary TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (from_id, to_id)
      );
    `);
  }
}

initSchema();

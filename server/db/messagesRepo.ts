import type { MessageRole, MessageRow } from '../types.ts';
import { ensureCharacter } from './charactersRepo.ts';
import { db } from './client.ts';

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
    .query<{ count: number }, [string]>(
      'SELECT COUNT(*) as count FROM messages WHERE character_id = ?',
    )
    .get(characterId);
  return row?.count ?? 0;
}

export function getRecentMessages(characterId: string, limit = 30): MessageRow[] {
  const rows = db
    .query<MessageRow, [string, number]>(
      'SELECT * FROM messages WHERE character_id = ? ORDER BY id DESC LIMIT ?',
    )
    .all(characterId, limit);
  return rows.reverse();
}

export function getAllMessagesForCompression(
  characterId: string,
  keepRecent: number,
): MessageRow[] {
  const all = db
    .query<MessageRow, [string]>('SELECT * FROM messages WHERE character_id = ? ORDER BY id ASC')
    .all(characterId);
  if (all.length <= keepRecent) return [];
  return all.slice(0, all.length - keepRecent);
}

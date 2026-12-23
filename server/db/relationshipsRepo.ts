import { DEFAULT_AFFINITY, DEFAULT_RELATIONSHIP_LABEL } from '../../shared/constants.ts';
import type { CharacterId, RelationshipState } from '../../shared/domain.ts';
import { db } from './client.ts';

interface RelationshipRow {
  from_id: string;
  to_id: string;
  affinity: number;
  label: string;
  feeling: string;
  conversations_count: number;
  last_summary: string;
  updated_at: string;
}

function clampAffinity(value: number): number {
  return Math.max(-100, Math.min(100, Math.round(value)));
}

function toState(row: RelationshipRow): RelationshipState {
  return {
    fromId: row.from_id as CharacterId,
    toId: row.to_id as CharacterId,
    affinity: clampAffinity(row.affinity),
    label: row.label || DEFAULT_RELATIONSHIP_LABEL,
    feeling: row.feeling || '',
    conversationsCount: row.conversations_count,
    lastSummary: row.last_summary,
    updatedAt: row.updated_at,
  };
}

export function getOrCreateRelationship(
  fromId: string,
  toId: string
): RelationshipState {
  const existing = db
    .query<RelationshipRow, [string, string]>(
      'SELECT * FROM relationships WHERE from_id = ? AND to_id = ?'
    )
    .get(fromId, toId);

  if (existing) return toState(existing);

  const now = new Date().toISOString();
  db.query(
    `INSERT INTO relationships (from_id, to_id, affinity, label, feeling, conversations_count, last_summary, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(fromId, toId, DEFAULT_AFFINITY, DEFAULT_RELATIONSHIP_LABEL, '', '', now);

  return {
    fromId: fromId as CharacterId,
    toId: toId as CharacterId,
    affinity: DEFAULT_AFFINITY,
    label: DEFAULT_RELATIONSHIP_LABEL,
    feeling: '',
    conversationsCount: 0,
    lastSummary: '',
    updatedAt: now,
  };
}

export function updateRelationship(input: {
  fromId: string;
  toId: string;
  affinityDelta: number;
  label?: string;
  feeling?: string;
  lastSummary?: string;
}): RelationshipState {
  const current = getOrCreateRelationship(input.fromId, input.toId);
  const nextAffinity = clampAffinity(current.affinity + input.affinityDelta);
  const nextLabel = input.label?.trim().slice(0, 40) || current.label;
  const nextFeeling = input.feeling?.trim().slice(0, 220) || current.feeling;
  const nextSummary = input.lastSummary?.trim().slice(0, 220) || current.lastSummary;
  const nextCount = current.conversationsCount + 1;
  const now = new Date().toISOString();

  db.query(
    `UPDATE relationships
     SET affinity = ?, label = ?, feeling = ?, conversations_count = ?, last_summary = ?, updated_at = ?
     WHERE from_id = ? AND to_id = ?`
  ).run(
    nextAffinity,
    nextLabel,
    nextFeeling,
    nextCount,
    nextSummary,
    now,
    input.fromId,
    input.toId
  );

  return {
    fromId: input.fromId as CharacterId,
    toId: input.toId as CharacterId,
    affinity: nextAffinity,
    label: nextLabel,
    feeling: nextFeeling,
    conversationsCount: nextCount,
    lastSummary: nextSummary,
    updatedAt: now,
  };
}

export function getAllRelationships(): RelationshipState[] {
  // Ensure default directional pair exists for Alex & Maya.
  getOrCreateRelationship('alex', 'maya');
  getOrCreateRelationship('maya', 'alex');
  const rows = db
    .query<RelationshipRow, []>('SELECT * FROM relationships ORDER BY from_id ASC, to_id ASC')
    .all();
  return rows.map(toState);
}

export function getRelationshipsForCharacter(characterId: string): RelationshipState[] {
  const all = getAllRelationships();
  return all.filter((r) => r.fromId === characterId || r.toId === characterId);
}

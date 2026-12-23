import type { ActionId, CharacterId, NeedsKey } from '../../shared/domain.ts';
import { CHARACTER_LIST } from '../../shared/characters.ts';

export type LogKind = 'think' | 'chat' | 'reply' | 'memory' | 'social';
export type PanelFilter = 'both' | CharacterId;

export const NEED_ICONS: Readonly<Record<NeedsKey, string>> = {
  energy: '⚡',
  hunger: '🍽',
  fun: '🎮',
  hygiene: '🫧',
};

export const NEED_ACTION: Readonly<Record<NeedsKey, { actionId: ActionId; label: string }>> = {
  energy: { actionId: 'bed', label: 'Sleep at Bed (+Energy)' },
  hunger: { actionId: 'stove', label: 'Cook at Stove (+Hunger)' },
  fun: { actionId: 'tv', label: 'Watch TV (+Fun)' },
  hygiene: { actionId: 'bathtub', label: 'Take Bath (+Hygiene)' },
};

export const NEED_COLOR_HIGH_THRESHOLD = 55;
export const NEED_COLOR_MID_THRESHOLD = 28;

export const MOOD_HAPPY_THRESHOLD = 70;
export const MOOD_OKAY_THRESHOLD = 45;

export const NEED_COLORS = {
  high: '#34d399',
  mid: '#fbbf24',
  low: '#f43f5e',
} as const;

export const BADGE_CLASS: Readonly<Record<LogKind, string>> = {
  think: 'bg-emerald-500/20 text-emerald-300',
  chat: 'bg-sky-500/20 text-sky-300',
  reply: 'bg-violet-500/20 text-violet-300',
  memory: 'bg-amber-500/20 text-amber-300',
  social: 'bg-pink-500/20 text-pink-300',
};

export const LOG_FILTER_OPTIONS: ReadonlyArray<{ id: PanelFilter; label: string }> = [
  { id: 'both', label: 'Both' },
  ...CHARACTER_LIST.map((c) => ({ id: c.id as PanelFilter, label: c.name })),
];

export const COMPRESSION_LOG_TEXT =
  'Compressed old messages into short-term memory, updated personality, and archived overflow to long-term SQL.';

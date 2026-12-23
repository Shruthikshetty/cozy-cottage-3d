import type { CharacterId, Needs } from './domain.ts';

export type OutfitSetId = 'male' | 'female';
export type AccentColor = 'emerald' | 'pink';

export interface CharacterDisplayMeta {
  id: CharacterId;
  name: string;
  variant: OutfitSetId;
  accent: AccentColor;
  spawnTile: { col: number; row: number };
  initialRotY: number;
  initialAiCooldown: number;
  initialNeeds: Needs;
  plumbobColor: number;
  plumbobEmissive: number;
}

export const CHARACTER_REGISTRY: Record<CharacterId, CharacterDisplayMeta> = {
  alex: {
    id: 'alex',
    name: 'Alex',
    variant: 'male',
    accent: 'emerald',
    spawnTile: { col: 8, row: 8 },
    initialRotY: Math.PI * 0.35,
    initialAiCooldown: 0.4,
    initialNeeds: { energy: 85, hunger: 80, fun: 75, hygiene: 90 },
    plumbobColor: 0x22c55e,
    plumbobEmissive: 0x16a34a,
  },
  maya: {
    id: 'maya',
    name: 'Maya',
    variant: 'female',
    accent: 'pink',
    spawnTile: { col: 9, row: 9 },
    initialRotY: -Math.PI * 0.6,
    initialAiCooldown: 3.5,
    initialNeeds: { energy: 82, hunger: 76, fun: 84, hygiene: 88 },
    plumbobColor: 0xf472b6,
    plumbobEmissive: 0xdb2777,
  },
};

export const CHARACTER_LIST: CharacterDisplayMeta[] = Object.values(CHARACTER_REGISTRY);

export interface AccentClasses {
  text: string;
  border: string;
  ring: string;
  badge: string;
  pillActive: string;
  buttonBg: string;
}

export const ACCENT_CLASSES: Record<AccentColor, AccentClasses> = {
  emerald: {
    text: 'text-emerald-300',
    border: 'border-emerald-500/30',
    ring: 'border-emerald-400/50',
    badge: 'bg-emerald-500/20 text-emerald-300',
    pillActive: 'bg-emerald-500 text-slate-950',
    buttonBg: 'bg-emerald-500',
  },
  pink: {
    text: 'text-pink-300',
    border: 'border-pink-500/30',
    ring: 'border-pink-400/60',
    badge: 'bg-pink-500/20 text-pink-300',
    pillActive: 'bg-pink-500 text-slate-950',
    buttonBg: 'bg-pink-400',
  },
};

export function getCharacterAccent(id: CharacterId): AccentClasses {
  return ACCENT_CLASSES[CHARACTER_REGISTRY[id].accent];
}

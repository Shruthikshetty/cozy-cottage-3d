import { create } from 'zustand';
import {
  DEFAULT_AFFINITY,
  DEFAULT_DAY,
  DEFAULT_RELATIONSHIP_LABEL,
  DEFAULT_TIME_MINUTES,
  type SimSpeed,
} from '../../shared/constants.ts';
import type { ActionId, CharacterId, Needs, RelationshipState } from '../../shared/domain.ts';
import { CHARACTER_LIST, CHARACTER_REGISTRY } from '../../shared/characters.ts';
import { MAX_LOG_ENTRIES, type LogKind } from '../constants/index.ts';
import { OUTFITS_BY_VARIANT } from '../data/furnitureCatalog.ts';

export type { CharacterId, LogKind, Needs };

export interface LogEntry {
  id: number;
  time: string;
  kind: LogKind;
  characterId?: CharacterId;
  source?: string;
  actionId?: ActionId | string | null;
  text: string;
}

export interface CharacterHudState {
  id: CharacterId;
  name: string;
  outfitIdx: number;
  statusText: string;
  thoughtText: string | null;
  needs: Needs;
  isSick: boolean;
  pendingActionId: ActionId | null;
}

export interface GameState {
  day: number;
  timeMinutes: number;
  speed: SimSpeed;
  muted: boolean;
  cameraYawDelta: number;
  hoverHint: string | null;
  aiEnabled: boolean;
  chatBusy: boolean;
  logsOpen: boolean;
  logs: LogEntry[];

  activeCharacterId: CharacterId;
  characters: Record<CharacterId, CharacterHudState>;
  relationships: RelationshipState[];

  setSpeed: (speed: SimSpeed) => void;
  toggleMute: () => void;
  toggleAi: () => void;
  toggleLogs: () => void;
  setActiveCharacter: (id: CharacterId) => void;
  setRelationships: (relationships: RelationshipState[]) => void;
  addLog: (entry: Omit<LogEntry, 'id' | 'time'>) => void;
  clearLogs: () => void;
  setThought: (text: string | null, characterId?: CharacterId) => void;
  queueAction: (actionId: ActionId | null, characterId?: CharacterId) => void;
  consumeQueuedAction: (characterId: CharacterId) => ActionId | null;
  setChatBusy: (busy: boolean) => void;
  cycleOutfit: (characterId?: CharacterId) => void;
  rotateCamera: (delta: number) => void;
  syncClock: (patch: { day: number; timeMinutes: number }) => void;
  syncCharacterHud: (
    characterId: CharacterId,
    patch: Partial<Pick<CharacterHudState, 'needs' | 'statusText' | 'isSick'>>,
  ) => void;
}

function createInitialCharacters(): Record<CharacterId, CharacterHudState> {
  const map = {} as Record<CharacterId, CharacterHudState>;
  for (const meta of CHARACTER_LIST) {
    map[meta.id] = {
      id: meta.id,
      name: meta.name,
      outfitIdx: 0,
      statusText: 'AI Mode — autonomous',
      thoughtText: null,
      needs: { ...meta.initialNeeds },
      isSick: false,
      pendingActionId: null,
    };
  }
  return map;
}

export const useGameStore = create<GameState>((set, get) => ({
  day: DEFAULT_DAY,
  timeMinutes: DEFAULT_TIME_MINUTES,
  speed: 1,
  muted: false,
  cameraYawDelta: 0,
  hoverHint: null,
  aiEnabled: true,
  chatBusy: false,
  logsOpen: false,
  logs: [],

  activeCharacterId: CHARACTER_LIST[0].id,
  characters: createInitialCharacters(),
  relationships: [
    {
      fromId: 'alex',
      toId: 'maya',
      affinity: DEFAULT_AFFINITY,
      label: DEFAULT_RELATIONSHIP_LABEL,
      feeling: '',
      conversationsCount: 0,
      lastSummary: '',
      updatedAt: '',
    },
    {
      fromId: 'maya',
      toId: 'alex',
      affinity: DEFAULT_AFFINITY,
      label: DEFAULT_RELATIONSHIP_LABEL,
      feeling: '',
      conversationsCount: 0,
      lastSummary: '',
      updatedAt: '',
    },
  ],

  setSpeed: (speed) => set({ speed }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleAi: () => set((s) => ({ aiEnabled: !s.aiEnabled })),
  toggleLogs: () => set((s) => ({ logsOpen: !s.logsOpen })),
  setActiveCharacter: (activeCharacterId) => set({ activeCharacterId }),
  setRelationships: (relationships) => set({ relationships }),
  addLog: (entry) =>
    set((s) => {
      const now = new Date();
      const time = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const next: LogEntry = {
        ...entry,
        id: Date.now() + Math.floor(Math.random() * 1000),
        time,
      };
      return { logs: [next, ...s.logs].slice(0, MAX_LOG_ENTRIES) };
    }),
  clearLogs: () => set({ logs: [] }),
  setThought: (thoughtText, characterId) =>
    set((s) => {
      const id = characterId ?? s.activeCharacterId;
      return {
        characters: {
          ...s.characters,
          [id]: { ...s.characters[id], thoughtText },
        },
      };
    }),
  queueAction: (pendingActionId, characterId) =>
    set((s) => {
      const id = characterId ?? s.activeCharacterId;
      return {
        characters: {
          ...s.characters,
          [id]: { ...s.characters[id], pendingActionId },
        },
      };
    }),
  consumeQueuedAction: (characterId) => {
    const id = get().characters[characterId].pendingActionId;
    if (id !== null) {
      set((s) => ({
        characters: {
          ...s.characters,
          [characterId]: { ...s.characters[characterId], pendingActionId: null },
        },
      }));
    }
    return id;
  },
  setChatBusy: (chatBusy) => set({ chatBusy }),
  cycleOutfit: (characterId) =>
    set((s) => {
      const id = characterId ?? s.activeCharacterId;
      const variant = CHARACTER_REGISTRY[id].variant;
      const listLen = OUTFITS_BY_VARIANT[variant].length;
      return {
        characters: {
          ...s.characters,
          [id]: { ...s.characters[id], outfitIdx: (s.characters[id].outfitIdx + 1) % listLen },
        },
      };
    }),
  rotateCamera: (delta) => set((s) => ({ cameraYawDelta: s.cameraYawDelta + delta })),
  syncClock: (patch) => set((s) => ({ ...s, ...patch })),
  syncCharacterHud: (characterId, patch) =>
    set((s) => ({
      characters: {
        ...s.characters,
        [characterId]: { ...s.characters[characterId], ...patch },
      },
    })),
}));

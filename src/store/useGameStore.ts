import { create } from 'zustand';
import { FEMALE_OUTFITS, OUTFITS } from '../data/furnitureCatalog.ts';

export type CharacterId = 'alex' | 'maya';

export interface Needs {
  energy: number;
  hunger: number;
  fun: number;
  hygiene: number;
}

export type LogKind = 'think' | 'chat' | 'reply' | 'memory' | 'social';

export interface LogEntry {
  id: number;
  time: string;
  kind: LogKind;
  characterId?: CharacterId;
  source?: string;
  actionId?: string | null;
  text: string;
}

export interface CharacterHudState {
  id: CharacterId;
  name: string;
  outfitIdx: number;
  statusText: string;
  thoughtText: string | null;
  needs: Needs;
  pendingActionId: string | null;
}

export interface GameState {
  day: number;
  timeMinutes: number;
  speed: 0 | 1 | 2;
  muted: boolean;
  cameraYawDelta: number;
  hoverHint: string | null;
  aiEnabled: boolean;
  chatBusy: boolean;
  logsOpen: boolean;
  logs: LogEntry[];

  activeCharacterId: CharacterId;
  characters: Record<CharacterId, CharacterHudState>;

  setSpeed: (speed: 0 | 1 | 2) => void;
  toggleMute: () => void;
  toggleAi: () => void;
  toggleLogs: () => void;
  setActiveCharacter: (id: CharacterId) => void;
  addLog: (entry: Omit<LogEntry, 'id' | 'time'>) => void;
  clearLogs: () => void;
  setThought: (text: string | null, characterId?: CharacterId) => void;
  queueAction: (actionId: string | null, characterId?: CharacterId) => void;
  consumeQueuedAction: (characterId: CharacterId) => string | null;
  setChatBusy: (busy: boolean) => void;
  cycleOutfit: (characterId?: CharacterId) => void;
  rotateCamera: (delta: number) => void;
  syncClock: (patch: { day: number; timeMinutes: number }) => void;
  syncCharacterHud: (
    characterId: CharacterId,
    patch: Partial<Pick<CharacterHudState, 'needs' | 'statusText'>>
  ) => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  day: 1,
  timeMinutes: 9 * 60,
  speed: 1,
  muted: false,
  cameraYawDelta: 0,
  hoverHint: null,
  aiEnabled: true,
  chatBusy: false,
  logsOpen: false,
  logs: [],

  activeCharacterId: 'alex',
  characters: {
    alex: {
      id: 'alex',
      name: 'Alex',
      outfitIdx: 0,
      statusText: 'AI Mode — autonomous',
      thoughtText: null,
      needs: { energy: 85, hunger: 80, fun: 75, hygiene: 90 },
      pendingActionId: null,
    },
    maya: {
      id: 'maya',
      name: 'Maya',
      outfitIdx: 0,
      statusText: 'AI Mode — autonomous',
      thoughtText: null,
      needs: { energy: 82, hunger: 76, fun: 84, hygiene: 88 },
      pendingActionId: null,
    },
  },

  setSpeed: (speed) => set({ speed }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleAi: () => set((s) => ({ aiEnabled: !s.aiEnabled })),
  toggleLogs: () => set((s) => ({ logsOpen: !s.logsOpen })),
  setActiveCharacter: (activeCharacterId) => set({ activeCharacterId }),
  addLog: (entry) =>
    set((s) => {
      const now = new Date();
      const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const next: LogEntry = { ...entry, id: Date.now() + Math.floor(Math.random() * 1000), time };
      return { logs: [next, ...s.logs].slice(0, 80) };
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
      const listLen = id === 'maya' ? FEMALE_OUTFITS.length : OUTFITS.length;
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

import { create } from 'zustand';
import { OUTFITS } from '../data/furnitureCatalog.ts';

export interface Needs {
  energy: number;
  hunger: number;
  fun: number;
  hygiene: number;
}

export type LogKind = 'think' | 'chat' | 'reply' | 'memory';

export interface LogEntry {
  id: number;
  time: string;
  kind: LogKind;
  source?: string;
  actionId?: string | null;
  text: string;
}

export interface GameState {
  day: number;
  timeMinutes: number;
  speed: 0 | 1 | 2;
  muted: boolean;
  outfitIdx: number;
  cameraYawDelta: number;
  statusText: string;
  hoverHint: string | null;
  needs: Needs;
  aiEnabled: boolean;
  thoughtText: string | null;
  pendingActionId: string | null;
  chatBusy: boolean;
  logsOpen: boolean;
  logs: LogEntry[];

  setSpeed: (speed: 0 | 1 | 2) => void;
  toggleMute: () => void;
  toggleAi: () => void;
  toggleLogs: () => void;
  addLog: (entry: Omit<LogEntry, 'id' | 'time'>) => void;
  clearLogs: () => void;
  setThought: (text: string | null) => void;
  queueAction: (actionId: string | null) => void;
  consumeQueuedAction: () => string | null;
  setChatBusy: (busy: boolean) => void;
  cycleOutfit: () => void;
  rotateCamera: (delta: number) => void;
  syncHud: (patch: Partial<Pick<GameState, 'day' | 'timeMinutes' | 'needs' | 'statusText' | 'hoverHint'>>) => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  day: 1,
  timeMinutes: 9 * 60,
  speed: 1,
  muted: false,
  outfitIdx: 0,
  cameraYawDelta: 0,
  statusText: 'Click floor/furniture or use WASD',
  hoverHint: null,
  needs: { energy: 85, hunger: 80, fun: 75, hygiene: 90 },
  aiEnabled: false,
  thoughtText: null,
  pendingActionId: null,
  chatBusy: false,
  logsOpen: false,
  logs: [],

  setSpeed: (speed) => set({ speed }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleAi: () => set((s) => ({ aiEnabled: !s.aiEnabled })),
  toggleLogs: () => set((s) => ({ logsOpen: !s.logsOpen })),
  addLog: (entry) =>
    set((s) => {
      const now = new Date();
      const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const next: LogEntry = { ...entry, id: Date.now() + Math.floor(Math.random() * 1000), time };
      return { logs: [next, ...s.logs].slice(0, 60) };
    }),
  clearLogs: () => set({ logs: [] }),
  setThought: (thoughtText) => set({ thoughtText }),
  queueAction: (pendingActionId) => set({ pendingActionId }),
  consumeQueuedAction: () => {
    const id = get().pendingActionId;
    if (id !== null) set({ pendingActionId: null });
    return id;
  },
  setChatBusy: (chatBusy) => set({ chatBusy }),
  cycleOutfit: () => set((s) => ({ outfitIdx: (s.outfitIdx + 1) % OUTFITS.length })),
  rotateCamera: (delta) => set((s) => ({ cameraYawDelta: s.cameraYawDelta + delta })),
  syncHud: (patch) => set((s) => ({ ...s, ...patch })),
}));

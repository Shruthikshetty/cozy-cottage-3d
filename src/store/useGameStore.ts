import { create } from 'zustand';
import { OUTFITS } from '../data/furnitureCatalog.ts';

export interface Needs {
  energy: number;
  hunger: number;
  fun: number;
  hygiene: number;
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

  setSpeed: (speed: 0 | 1 | 2) => void;
  toggleMute: () => void;
  cycleOutfit: () => void;
  rotateCamera: (delta: number) => void;
  syncHud: (patch: Partial<Pick<GameState, 'day' | 'timeMinutes' | 'needs' | 'statusText' | 'hoverHint'>>) => void;
}

export const useGameStore = create<GameState>((set) => ({
  day: 1,
  timeMinutes: 9 * 60,
  speed: 1,
  muted: false,
  outfitIdx: 0,
  cameraYawDelta: 0,
  statusText: 'Click floor/furniture or use WASD',
  hoverHint: null,
  needs: { energy: 85, hunger: 80, fun: 75, hygiene: 90 },

  setSpeed: (speed) => set({ speed }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  cycleOutfit: () => set((s) => ({ outfitIdx: (s.outfitIdx + 1) % OUTFITS.length })),
  rotateCamera: (delta) => set((s) => ({ cameraYawDelta: s.cameraYawDelta + delta })),
  syncHud: (patch) => set((s) => ({ ...s, ...patch })),
}));

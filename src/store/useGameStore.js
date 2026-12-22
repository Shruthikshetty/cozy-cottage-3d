import { create } from 'zustand';
import { OUTFITS } from '../data/furnitureCatalog.js';

export const useGameStore = create((set) => ({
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

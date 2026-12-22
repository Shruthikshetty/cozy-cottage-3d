# Cozy Cottage 3D (React + Three.js + Zustand)

A modular Sims-like 3D house prototype built with React for the HUD, Zustand for state management, and Three.js for the 3D scene and raycast navigation.

## Quick Start

```bash
bun install
bun run dev
```

## Project Structure

- `src/data/houseLayout.js` — Grid dimensions, room floor layout, wall placement, and collision map.
- `src/data/furnitureCatalog.js` — Data-driven furniture definitions (position, interaction spot, need effects, duration).
- `src/game/pathfinding.js` — Pure A\* grid pathfinding and collision checks.
- `src/game/audio.js` — Web Audio API synthesized sound effects.
- `src/store/useGameStore.js` — Zustand store shared between the Three.js loop and React HUD.
- `src/scene/CottageScene.jsx` — Three.js renderer, lighting, cutaway house, furniture meshes, 3D character, and camera controls.
- `src/ui/TopBar.jsx` — Clock, speed controls, camera rotation, and mute toggle.
- `src/ui/NeedsHud.jsx` — Character mood badge, outfit switcher, and 4 live needs bars.

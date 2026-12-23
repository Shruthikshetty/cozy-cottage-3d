# Cozy Cottage 3D (React + Three.js + Zustand)

A modular Sims-like 3D house prototype built with React for the HUD, Zustand for state management, and Three.js for the 3D scene and raycast navigation.

![Cozy Cottage 3D Screenshot](docs/screenshot.jpg)

## Quick Start

```bash
bun install
bun run dev
```

In a second terminal, start the AI & memory server:

```bash
bun run server
```

## Project Structure

- `shared/` — Shared domain types, character registry, and constants used by both client and server.
- `src/constants/` — Centralized game, UI, and world constants.
- `src/data/` — House grid layout (`houseLayout.ts`) and furniture catalog (`furnitureCatalog.ts`).
- `src/game/` — Pathfinding, audio, AI API client, and resident controller.
- `src/store/useGameStore.ts` — Zustand store shared between the Three.js loop and React HUD.
- `src/scene/` — Three.js scene, world builder, camera/input controllers, and GLB asset loader.
- `src/components/` — `TopBar`, `NeedsHud`, and `LogsPanel`.
- `src/assets/` — GLB 3D models.
- `server/` — Bun HTTP server with split `routes/`, `utils/`, `db/` repositories, prompts, and memory compression service.

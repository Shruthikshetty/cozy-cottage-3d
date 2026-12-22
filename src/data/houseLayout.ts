import type { FurnitureItem, GridPoint } from './furnitureCatalog.ts';

export const COLS = 20;
export const ROWS = 16;
export const HALF_C = COLS / 2;
export const HALF_R = ROWS / 2;

export interface WorldPoint {
  x: number;
  z: number;
}

export interface TileCoord {
  c: number;
  r: number;
}

export const tileToWorld = (c: number, r: number): WorldPoint => ({
  x: c - HALF_C + 0.5,
  z: r - HALF_R + 0.5,
});

export const worldToTile = (x: number, z: number): TileCoord => ({
  c: Math.floor(x + HALF_C),
  r: Math.floor(z + HALF_R),
});

export const TREE_SPOTS: GridPoint[] = [
  { col: 0, row: 1 }, { col: 0, row: 7 }, { col: 1, row: 13 },
  { col: 19, row: 2 }, { col: 19, row: 9 }, { col: 18, row: 14 },
];

export interface HouseGrid {
  grid: number[][];
  blocked: boolean[][];
}

export function createHouseGrid(furnitureCatalog: FurnitureItem[]): HouseGrid {
  const grid = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));
  const blocked = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));

  for (let r = 2; r <= 10; r++) {
    for (let c = 3; c <= 16; c++) {
      if (r <= 5 && c <= 9) grid[r][c] = 1;       // Bedroom
      else if (r <= 5 && c >= 11) grid[r][c] = 3; // Bathroom
      else if (r >= 7 && c <= 10) grid[r][c] = 1; // Living Room
      else if (r >= 7 && c >= 11) grid[r][c] = 2; // Kitchen
      else grid[r][c] = 1;
    }
  }

  for (let c = 2; c <= 17; c++) { grid[1][c] = 5; grid[11][c] = 5; }
  for (let r = 1; r <= 11; r++) { grid[r][2] = 5; grid[r][17] = 5; }
  grid[11][8] = 1; grid[11][9] = 1; // Front door

  for (let r = 2; r <= 6; r++) grid[r][10] = 5;
  for (let c = 3; c <= 16; c++) grid[6][c] = 5;
  grid[6][7] = 1; grid[6][8] = 1;   // Bedroom doorway
  grid[6][12] = 3; grid[6][13] = 3; // Bathroom doorway
  grid[7][11] = 5; grid[10][11] = 5;

  for (let c = 7; c <= 10; c++) grid[12][c] = 4;
  for (let r = 13; r <= 15; r++) { grid[r][8] = 4; grid[r][9] = 4; }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid[r][c] === 5) blocked[r][c] = true;
    }
  }
  for (const obj of furnitureCatalog) {
    for (let dr = 0; dr < obj.h; dr++) {
      for (let dc = 0; dc < obj.w; dc++) {
        blocked[obj.row + dr][obj.col + dc] = true;
      }
    }
  }
  for (const t of TREE_SPOTS) blocked[t.row][t.col] = true;

  return { grid, blocked };
}

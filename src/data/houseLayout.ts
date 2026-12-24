import { COLS, HALF_C, HALF_R, ROWS, TILE_TYPE, TREE_SPOTS } from '../constants/world.ts';
import type { FurnitureItem } from './furnitureCatalog.ts';

export { COLS, HALF_C, HALF_R, ROWS, TREE_SPOTS };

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

export interface HouseGrid {
  grid: number[][];
  blocked: boolean[][];
}

export function createHouseGrid(furnitureCatalog: FurnitureItem[]): HouseGrid {
  const grid = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(TILE_TYPE.grass));
  const blocked = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));

  for (let r = 2; r <= 10; r++) {
    for (let c = 3; c <= 16; c++) {
      if (r <= 5 && c <= 9) grid[r][c] = TILE_TYPE.wood;
      else if (r <= 5 && c >= 11) grid[r][c] = TILE_TYPE.bathroom;
      else if (r >= 7 && c <= 10) grid[r][c] = TILE_TYPE.wood;
      else if (r >= 7 && c >= 11) grid[r][c] = TILE_TYPE.kitchen;
      else grid[r][c] = TILE_TYPE.wood;
    }
  }

  for (let c = 2; c <= 17; c++) {
    grid[1][c] = TILE_TYPE.wall;
    grid[11][c] = TILE_TYPE.wall;
  }
  for (let r = 1; r <= 11; r++) {
    grid[r][2] = TILE_TYPE.wall;
    grid[r][17] = TILE_TYPE.wall;
  }
  grid[11][8] = TILE_TYPE.wood;
  grid[11][9] = TILE_TYPE.wood; // Front door

  for (let r = 2; r <= 6; r++) grid[r][10] = TILE_TYPE.wall;
  for (let c = 3; c <= 16; c++) grid[6][c] = TILE_TYPE.wall;
  grid[6][7] = TILE_TYPE.wood;
  grid[6][8] = TILE_TYPE.wood; // Bedroom doorway
  grid[6][12] = TILE_TYPE.bathroom;
  grid[6][13] = TILE_TYPE.bathroom; // Bathroom doorway
  grid[7][11] = TILE_TYPE.wall;
  grid[10][11] = TILE_TYPE.wall;

  // East wing extension: Maya's bedroom (connected from kitchen at col 17, rows 9-10).
  for (let r = 7; r <= 10; r++) {
    for (let c = 18; c <= 23; c++) {
      grid[r][c] = TILE_TYPE.wood;
    }
  }
  for (let c = 18; c <= 24; c++) {
    grid[6][c] = TILE_TYPE.wall;
    grid[11][c] = TILE_TYPE.wall;
  }
  for (let r = 6; r <= 11; r++) {
    grid[r][24] = TILE_TYPE.wall;
  }
  grid[9][17] = TILE_TYPE.wood;
  grid[10][17] = TILE_TYPE.wood; // Maya's bedroom doorway

  for (let c = 7; c <= 10; c++) grid[12][c] = TILE_TYPE.stone;
  for (let r = 13; r <= 15; r++) {
    grid[r][8] = TILE_TYPE.stone;
    grid[r][9] = TILE_TYPE.stone;
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid[r][c] === TILE_TYPE.wall) blocked[r][c] = true;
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

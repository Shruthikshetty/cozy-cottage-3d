import type { GridPoint } from '../data/furnitureCatalog.ts';

export const COLS = 26;
export const ROWS = 16;
export const HALF_C = COLS / 2;
export const HALF_R = ROWS / 2;

export const WALL_HEIGHT_FRONT = 0.72;
export const WALL_HEIGHT_DEFAULT = 1.55;
export const WALL_CAP_HEIGHT = 0.09;

export const TILE_TYPE = {
  grass: 0,
  wood: 1,
  kitchen: 2,
  bathroom: 3,
  stone: 4,
  wall: 5,
} as const;

export const TREE_SPOTS: ReadonlyArray<GridPoint> = [
  { col: 0, row: 1 },
  { col: 0, row: 7 },
  { col: 1, row: 13 },
  { col: 25, row: 2 },
  { col: 25, row: 9 },
  { col: 24, row: 14 },
];

export const FLOWER_BUSH_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [-10.2, 4.1],
  [-9.6, 5.3],
  [10.8, 4.2],
];

export const LIVING_RUG_POS: readonly [number, number, number] = [-8.5, 0.052, 0.45];
export const BED_RUG_POS: readonly [number, number, number] = [-6.2, 0.052, -3.5];
export const MAYA_BED_RUG_POS: readonly [number, number, number] = [6.8, 0.052, 1.5];
export const MAILBOX_POS: readonly [number, number, number] = [-5.6, 0.02, 5.9];

export const SCENE_COLORS = {
  background: 0x6fa882,
  fog: 0x6fa882,
  apron: 0x5d9666,
  grassLight: 0x629e63,
  grassDark: 0x558e57,
  wallSide: 0xdfd3be,
  wallExterior: 0xd2c3ae,
  wallCap: 0x4a372a,
  wallTrim: 0x5a4332,
  hemiSky: 0xf5ead6,
  hemiGround: 0x3a5a44,
  sun: 0xffdfb8,
  marker: 0x34d399,
  lampLight: 0xffd27d,
} as const;

export const FOG_NEAR = 28;
export const FOG_FAR = 52;

export const ENVIRONMENT_INTENSITY = 0.26;
export const HEMI_INTENSITY = 0.48;
export const SUN_INTENSITY = 1.35;
export const SHADOW_MAP_SIZE = 2048;

export const LAMP_ON_INTENSITY = 1.85;
export const LAMP_OFF_INTENSITY = 0;
export const LAMP_ON_EMISSIVE_INTENSITY = 0.75;
export const LAMP_OFF_EMISSIVE_INTENSITY = 0.05;
export const LAMP_LIGHT_DISTANCE = 5.2;

export const MARKER_INNER_RADIUS = 0.18;
export const MARKER_OUTER_RADIUS = 0.32;
export const CHARACTER_HITBOX_SIZE: readonly [number, number, number] = [0.65, 1.45, 0.65];
export const FURN_HITBOX_HEIGHT = 1.35;
export const FURN_HITBOX_SCALE = 0.94;

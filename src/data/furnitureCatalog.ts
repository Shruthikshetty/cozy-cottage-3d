import type { ActionId, Needs } from '../../shared/domain.ts';
import type { OutfitSetId } from '../../shared/characters.ts';

export interface Outfit {
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  name: string;
}

export interface GridPoint {
  col: number;
  row: number;
}

export type NeedsEffect = Partial<Needs>;

export interface FurnitureItem {
  id: ActionId;
  name: string;
  actionLabel: string;
  col: number;
  row: number;
  w: number;
  h: number;
  interactSpot: GridPoint;
  effect?: NeedsEffect;
  duration?: number;
  statusText?: string;
  bubble?: string;
  isToggle?: boolean;
  defaultState?: boolean;
  isInstant?: boolean;
}

export const OUTFITS: Outfit[] = [
  { shirt: 0x3b82f6, pants: 0x1e293b, hair: 0x451a03, skin: 0xf5cfa0, name: 'Casual Blue' },
  { shirt: 0xec4899, pants: 0x334155, hair: 0x1c1917, skin: 0xf5cfa0, name: 'Berry Chic' },
  { shirt: 0x10b981, pants: 0x27272a, hair: 0x92400e, skin: 0xe8b48a, name: 'Forest Cozy' },
  { shirt: 0xf59e0b, pants: 0x1e3a5f, hair: 0x292524, skin: 0xd99b6c, name: 'Sunny Amber' },
  { shirt: 0x8b5cf6, pants: 0x1f2937, hair: 0x78350f, skin: 0xf5cfa0, name: 'Lavender Lounge' },
];

export const FEMALE_OUTFITS: Outfit[] = [
  { shirt: 0xf43f5e, pants: 0xfda4af, hair: 0x3b1f0f, skin: 0xf5cfa0, name: 'Rose Cozy' },
  { shirt: 0xa78bfa, pants: 0x312e81, hair: 0x1c1917, skin: 0xe8b48a, name: 'Lilac Knit' },
  { shirt: 0x34d399, pants: 0x1e293b, hair: 0x78350f, skin: 0xf5cfa0, name: 'Mint Breeze' },
  { shirt: 0xfbbf24, pants: 0x475569, hair: 0x27272a, skin: 0xd99b6c, name: 'Honey Glow' },
  { shirt: 0x38bdf8, pants: 0x1e3a5f, hair: 0x92400e, skin: 0xf5cfa0, name: 'Sky Soft' },
];

export const OUTFITS_BY_VARIANT: Readonly<Record<OutfitSetId, Outfit[]>> = {
  male: OUTFITS,
  female: FEMALE_OUTFITS,
};

export const FURNITURE_CATALOG: FurnitureItem[] = [
  {
    id: 'bed',
    name: "Alex's Bed",
    actionLabel: 'Sleep (+Energy)',
    col: 3,
    row: 2,
    w: 2,
    h: 2,
    interactSpot: { col: 5, row: 3 },
    effect: { energy: 24 },
    duration: 5.0,
    statusText: 'Sleeping soundly...',
    bubble: 'Zzz...',
  },
  {
    id: 'bed_maya',
    name: "Maya's Bed",
    actionLabel: 'Sleep (+Energy)',
    col: 21,
    row: 7,
    w: 2,
    h: 2,
    interactSpot: { col: 20, row: 8 },
    effect: { energy: 24 },
    duration: 5.0,
    statusText: 'Sleeping soundly...',
    bubble: 'Zzz...',
  },
  {
    id: 'lamp',
    name: 'Bedside Lamp',
    actionLabel: 'Toggle Light',
    col: 5,
    row: 2,
    w: 1,
    h: 1,
    interactSpot: { col: 5, row: 3 },
    isToggle: true,
    defaultState: true,
  },
  {
    id: 'wardrobe',
    name: 'Wardrobe',
    actionLabel: 'Change Outfit',
    col: 8,
    row: 2,
    w: 2,
    h: 1,
    interactSpot: { col: 8, row: 3 },
    isInstant: true,
  },
  {
    id: 'bathtub',
    name: 'Bathtub',
    actionLabel: 'Bubble Bath (+Hygiene)',
    col: 15,
    row: 2,
    w: 2,
    h: 1,
    interactSpot: { col: 15, row: 3 },
    effect: { hygiene: 28, energy: 5 },
    duration: 4.5,
    statusText: 'Soaking in bubbles...',
    bubble: 'Relaxing!',
  },
  {
    id: 'tv',
    name: 'Living Room TV',
    actionLabel: 'Watch Show (+Fun)',
    col: 3,
    row: 7,
    w: 2,
    h: 1,
    interactSpot: { col: 4, row: 8 },
    effect: { fun: 20 },
    duration: 4.2,
    statusText: 'Watching TV...',
    bubble: 'Great show!',
  },
  {
    id: 'sofa',
    name: 'Comfy Sofa',
    actionLabel: 'Lounge (+Energy, +Fun)',
    col: 3,
    row: 9,
    w: 3,
    h: 1,
    interactSpot: { col: 4, row: 8 },
    effect: { energy: 12, fun: 12 },
    duration: 4.0,
    statusText: 'Relaxing on sofa...',
    bubble: 'Cozy!',
  },
  {
    id: 'fridge',
    name: 'Fridge',
    actionLabel: 'Grab Snack (+Hunger)',
    col: 14,
    row: 7,
    w: 1,
    h: 1,
    interactSpot: { col: 14, row: 8 },
    effect: { hunger: 18 },
    duration: 2.8,
    statusText: 'Snacking...',
    bubble: 'Tasty!',
  },
  {
    id: 'stove',
    name: 'Kitchen Stove',
    actionLabel: 'Cook Meal (+Hunger)',
    col: 15,
    row: 7,
    w: 2,
    h: 1,
    interactSpot: { col: 15, row: 8 },
    effect: { hunger: 30, fun: 4 },
    duration: 4.4,
    statusText: 'Cooking meal...',
    bubble: 'Delicious!',
  },
  {
    id: 'bench',
    name: 'Garden Bench',
    actionLabel: 'Enjoy Nature (+Fun)',
    col: 4,
    row: 13,
    w: 2,
    h: 1,
    interactSpot: { col: 4, row: 12 },
    effect: { fun: 16, energy: 8 },
    duration: 3.8,
    statusText: 'Enjoying fresh air...',
    bubble: 'Lovely day!',
  },
  {
    id: 'mailbox',
    name: 'Mailbox',
    actionLabel: 'Check Mail (+Fun)',
    col: 7,
    row: 13,
    w: 1,
    h: 1,
    interactSpot: { col: 8, row: 13 },
    effect: { fun: 10 },
    duration: 2.6,
    statusText: 'Checking the mail...',
    bubble: 'Any letters?',
  },
];

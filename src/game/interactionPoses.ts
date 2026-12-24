import type * as THREE from 'three';
import type { ActionId } from '../../shared/domain.ts';
import { HALF_C, HALF_R } from '../constants/world.ts';
import { FURNITURE_CATALOG } from '../data/furnitureCatalog.ts';
import type { CharacterParts } from '../scene/builders.ts';

export interface PoseTarget {
  parts: CharacterParts;
  group: THREE.Group;
  x: number;
  z: number;
}

export type InteractionPoseFn = (target: PoseTarget, now: number) => void;

function getFurnitureCenter(id: ActionId): { cx: number; cz: number } {
  const item = FURNITURE_CATALOG.find((entry) => entry.id === id);
  if (!item) return { cx: 0, cz: 0 };
  return {
    cx: item.col + item.w / 2 - HALF_C,
    cz: item.row + item.h / 2 - HALF_R,
  };
}

function applySleepPose(id: ActionId, { parts, group }: PoseTarget, now: number): void {
  const { cx, cz } = getFurnitureCenter(id);
  const breath = Math.sin(now * 0.0022) * 0.015;
  parts.leftLeg.rotation.x = 0;
  parts.rightLeg.rotation.x = 0;
  parts.leftArm.rotation.x = 0.08;
  parts.rightArm.rotation.x = 0.08;
  // Feet pivot shifted +0.75 along Z so head rests on the north pillows.
  group.position.set(cx, 0.72 + breath, cz + 0.75);
  group.rotation.set(-Math.PI / 2, 0, 0);
}

/**
 * Modular registry of furniture interaction poses applied in `animateResident`.
 * All furniture positions are derived from `FURNITURE_CATALOG` so layout edits
 * never desync poses.
 */
export const INTERACTION_POSES: Partial<Record<ActionId, InteractionPoseFn>> = {
  bed: (target, now) => applySleepPose('bed', target, now),
  bed_maya: (target, now) => applySleepPose('bed_maya', target, now),

  sofa: ({ parts, group }, now) => {
    const { cx, cz } = getFurnitureCenter('sofa');
    const idleBob = Math.sin(now * 0.003) * 0.01;
    parts.leftLeg.rotation.x = -Math.PI / 2 + 0.12;
    parts.rightLeg.rotation.x = -Math.PI / 2 + 0.12;
    parts.leftArm.rotation.x = -0.32;
    parts.rightArm.rotation.x = -0.32;
    group.position.set(cx, 0.1 + idleBob, cz - 0.02);
    group.rotation.set(0, Math.PI, 0);
  },

  bathtub: ({ parts, group }, now) => {
    const { cx, cz } = getFurnitureCenter('bathtub');
    const soakBob = Math.sin(now * 0.0025) * 0.018;
    parts.leftLeg.rotation.x = -Math.PI / 2 + 0.18;
    parts.rightLeg.rotation.x = -Math.PI / 2 + 0.18;
    parts.leftArm.rotation.x = -0.45 + Math.sin(now * 0.002) * 0.08;
    parts.rightArm.rotation.x = -0.45 - Math.sin(now * 0.002) * 0.08;
    group.position.set(cx, -0.06 + soakBob, cz);
    group.rotation.set(0, -Math.PI / 2, 0);
  },

  stove: ({ parts, group, x, z }, now) => {
    const stir = Math.sin(now * 0.009) * 0.22;
    parts.leftLeg.rotation.x *= 0.8;
    parts.rightLeg.rotation.x *= 0.8;
    parts.leftArm.rotation.x = -0.75 + Math.sin(now * 0.004) * 0.08;
    parts.rightArm.rotation.x = -0.95 + stir;
    group.position.set(x, 0.05 + Math.abs(Math.sin(now * 0.0045)) * 0.015, z);
    group.rotation.set(0, Math.PI, 0);
  },

  fridge: ({ parts, group, x, z }, now) => {
    const bite = Math.max(0, Math.sin(now * 0.006)) * 0.55;
    parts.leftLeg.rotation.x *= 0.8;
    parts.rightLeg.rotation.x *= 0.8;
    parts.leftArm.rotation.x = -0.35;
    parts.rightArm.rotation.x = -1.05 - bite;
    group.position.set(x, 0.05 + Math.sin(now * 0.006) * 0.01, z);
    group.rotation.set(0, Math.PI, 0);
  },

  bench: ({ parts, group }, now) => {
    const { cx, cz } = getFurnitureCenter('bench');
    const breeze = Math.sin(now * 0.0026) * 0.01;
    parts.leftLeg.rotation.x = -Math.PI / 2 + 0.14;
    parts.rightLeg.rotation.x = -Math.PI / 2 + 0.14;
    parts.leftArm.rotation.x = -0.25;
    parts.rightArm.rotation.x = -0.25;
    group.position.set(cx, 0.06 + breeze, cz + 0.02);
    group.rotation.set(0, 0, 0);
  },

  mailbox: ({ parts, group, x, z }, now) => {
    const reach = Math.sin(now * 0.007) * 0.22;
    parts.leftLeg.rotation.x *= 0.8;
    parts.rightLeg.rotation.x *= 0.8;
    parts.leftArm.rotation.x = -0.25;
    parts.rightArm.rotation.x = -1.05 + reach;
    group.position.set(x, 0.05, z);
    group.rotation.set(0, -Math.PI / 2, 0);
  },
};

export function applyInteractionPose(
  actionId: ActionId | undefined,
  target: PoseTarget,
  now: number,
): boolean {
  if (!actionId) return false;
  const pose = INTERACTION_POSES[actionId];
  if (!pose) return false;
  pose(target, now);
  return true;
}

import type * as THREE from 'three';
import type { ActionId } from '../../shared/domain.ts';
import type { CharacterParts } from '../scene/builders.ts';

export interface PoseTarget {
  parts: CharacterParts;
  group: THREE.Group;
  x: number;
  z: number;
}

export type InteractionPoseFn = (target: PoseTarget, now: number) => void;

/**
 * Modular registry of furniture interaction poses applied in `animateResident`.
 * Add new entries here without cluttering the resident controller.
 */
export const INTERACTION_POSES: Partial<Record<ActionId, InteractionPoseFn>> = {
  bed: ({ parts, group }, now) => {
    // Sleep flat on back, head toward north headboard pillows, gentle breathing bob.
    const breath = Math.sin(now * 0.0022) * 0.015;
    parts.leftLeg.rotation.x = 0;
    parts.rightLeg.rotation.x = 0;
    parts.leftArm.rotation.x = 0.08;
    parts.rightArm.rotation.x = 0.08;
    group.position.set(-6.0, 0.72 + breath, -4.25);
    group.rotation.set(-Math.PI / 2, 0, 0);
  },

  sofa: ({ parts, group }, now) => {
    // Sit on sofa cushion facing north toward the TV.
    const idleBob = Math.sin(now * 0.003) * 0.01;
    parts.leftLeg.rotation.x = -Math.PI / 2 + 0.12;
    parts.rightLeg.rotation.x = -Math.PI / 2 + 0.12;
    parts.leftArm.rotation.x = -0.32;
    parts.rightArm.rotation.x = -0.32;
    group.position.set(-5.5, 0.1 + idleBob, 1.48);
    group.rotation.set(0, Math.PI, 0);
  },

  bathtub: ({ parts, group }, now) => {
    // Soak seated inside the tub with gentle relaxing bob.
    const soakBob = Math.sin(now * 0.0025) * 0.018;
    parts.leftLeg.rotation.x = -Math.PI / 2 + 0.18;
    parts.rightLeg.rotation.x = -Math.PI / 2 + 0.18;
    parts.leftArm.rotation.x = -0.45 + Math.sin(now * 0.002) * 0.08;
    parts.rightArm.rotation.x = -0.45 - Math.sin(now * 0.002) * 0.08;
    group.position.set(6.0, -0.06 + soakBob, -5.5);
    group.rotation.set(0, -Math.PI / 2, 0);
  },

  stove: ({ parts, group, x, z }, now) => {
    // Stand facing the stove with stirring/cooking arm motion.
    const stir = Math.sin(now * 0.009) * 0.22;
    parts.leftLeg.rotation.x *= 0.8;
    parts.rightLeg.rotation.x *= 0.8;
    parts.leftArm.rotation.x = -0.75 + Math.sin(now * 0.004) * 0.08;
    parts.rightArm.rotation.x = -0.95 + stir;
    group.position.set(x, 0.05 + Math.abs(Math.sin(now * 0.0045)) * 0.015, z);
    group.rotation.set(0, Math.PI, 0);
  },

  fridge: ({ parts, group, x, z }, now) => {
    // Stand snacking/eating with repeated hand-to-mouth motion.
    const bite = Math.max(0, Math.sin(now * 0.006)) * 0.55;
    parts.leftLeg.rotation.x *= 0.8;
    parts.rightLeg.rotation.x *= 0.8;
    parts.leftArm.rotation.x = -0.35;
    parts.rightArm.rotation.x = -1.05 - bite;
    group.position.set(x, 0.05 + Math.sin(now * 0.006) * 0.01, z);
    group.rotation.set(0, Math.PI, 0);
  },

  bench: ({ parts, group }, now) => {
    // Sit on the outdoor garden bench facing south toward the yard.
    const breeze = Math.sin(now * 0.0026) * 0.01;
    parts.leftLeg.rotation.x = -Math.PI / 2 + 0.14;
    parts.rightLeg.rotation.x = -Math.PI / 2 + 0.14;
    parts.leftArm.rotation.x = -0.25;
    parts.rightArm.rotation.x = -0.25;
    group.position.set(-5.0, 0.06 + breeze, 5.52);
    group.rotation.set(0, 0, 0);
  },

  mailbox: ({ parts, group, x, z }, now) => {
    // Stand on the stone path facing west, reaching to check/open the mailbox.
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

import * as THREE from 'three';
import { CHARACTER_REGISTRY } from '../../shared/characters.ts';
import type { CharacterId } from '../../shared/domain.ts';
import { CHARACTER_HITBOX_SIZE } from '../constants/world.ts';
import { OUTFITS_BY_VARIANT, type FurnitureItem } from '../data/furnitureCatalog.ts';
import { tileToWorld, type WorldPoint } from '../data/houseLayout.ts';
import { buildCharacterMesh, type CharacterParts } from '../scene/builders.ts';
import { applyInteractionPose } from './interactionPoses.ts';

export interface ResidentSim {
  id: CharacterId;
  name: string;
  group: THREE.Group;
  parts: CharacterParts;
  hitBox: THREE.Mesh;
  x: number;
  z: number;
  rotY: number;
  path: WorldPoint[];
  targetObj: FurnitureItem | null;
  action: { obj: FurnitureItem; t: number } | null;
  walkPhase: number;
  waveTimer: number;
  aiCooldown: number;
  aiInFlight: boolean;
  isSick: boolean;
  isPassedOut: boolean;
}

export function spawnResident(scene: THREE.Scene, id: CharacterId): ResidentSim {
  const meta = CHARACTER_REGISTRY[id];
  const outfit = OUTFITS_BY_VARIANT[meta.variant][0];
  const { group, parts } = buildCharacterMesh(outfit, {
    variant: meta.variant,
    plumbobColor: meta.plumbobColor,
  });
  scene.add(group);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(...CHARACTER_HITBOX_SIZE),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.userData = { characterId: id };
  scene.add(hitBox);

  const pos = tileToWorld(meta.spawnTile.col, meta.spawnTile.row);
  return {
    id: meta.id,
    name: meta.name,
    group,
    parts,
    hitBox,
    x: pos.x,
    z: pos.z,
    rotY: meta.initialRotY,
    path: [],
    targetObj: null,
    action: null,
    walkPhase: 0,
    waveTimer: 0,
    aiCooldown: meta.initialAiCooldown,
    aiInFlight: false,
    isSick: false,
    isPassedOut: false,
  };
}

export function applyResidentOutfit(sim: ResidentSim, outfitIdx: number): void {
  const variant = CHARACTER_REGISTRY[sim.id].variant;
  const list = OUTFITS_BY_VARIANT[variant];
  const outfit = list[outfitIdx % list.length];
  sim.parts.shirtMat.color.setHex(outfit.shirt);
  sim.parts.pantsMat.color.setHex(outfit.pants);
  sim.parts.hairMat.color.setHex(outfit.hair);
  sim.parts.skinMat.color.setHex(outfit.skin);
}

export function animateResident(
  sim: ResidentSim,
  moving: boolean,
  isActive: boolean,
  dt: number,
  now: number,
): void {
  const actionId = sim.action?.obj.id;
  sim.group.rotation.order = 'YXZ';

  if (sim.isPassedOut) {
    sim.parts.leftLeg.rotation.x = 0;
    sim.parts.rightLeg.rotation.x = 0;
    sim.parts.leftArm.rotation.x = 0.4;
    sim.parts.rightArm.rotation.x = 0.4;
    sim.group.position.set(sim.x, 0.35, sim.z);
    sim.group.rotation.set(-Math.PI / 2, sim.rotY, 0);
  } else if (sim.waveTimer > 0) {
    sim.parts.leftLeg.rotation.x *= 0.8;
    sim.parts.rightLeg.rotation.x *= 0.8;
    sim.parts.leftArm.rotation.x *= 0.8;
    sim.parts.rightArm.rotation.x = -2.1 + Math.sin(now * 0.015) * 0.35;
    sim.group.position.set(sim.x, 0.05, sim.z);
    sim.group.rotation.set(0, sim.rotY, 0);
  } else if (applyInteractionPose(actionId, sim, now)) {
    // Pose handled by interactionPoses.ts
  } else if (moving) {
    sim.walkPhase += dt * 11;
    const swing = Math.sin(sim.walkPhase) * 0.52;
    sim.parts.leftLeg.rotation.x = swing;
    sim.parts.rightLeg.rotation.x = -swing;
    sim.parts.leftArm.rotation.x = -swing * 0.7;
    sim.parts.rightArm.rotation.x = swing * 0.7;
    sim.group.position.set(sim.x, 0.05 + Math.abs(Math.sin(sim.walkPhase)) * 0.04, sim.z);
    sim.group.rotation.set(0, sim.rotY, 0);
  } else {
    sim.parts.leftLeg.rotation.x *= 0.8;
    sim.parts.rightLeg.rotation.x *= 0.8;
    sim.parts.leftArm.rotation.x *= 0.8;
    sim.parts.rightArm.rotation.x *= 0.8;
    sim.group.position.set(sim.x, 0.05, sim.z);
    sim.group.rotation.set(0, sim.rotY, 0);
  }

  sim.hitBox.position.set(
    sim.group.position.x,
    sim.group.position.y + (sim.isPassedOut ? 0.25 : 0.7),
    sim.group.position.z,
  );

  const bobScale = isActive ? 1.08 : 0.78;
  sim.parts.plumbob.visible = !sim.isPassedOut;
  sim.parts.plumbob.scale.set(0.72 * bobScale, 1.38 * bobScale, 0.72 * bobScale);
  sim.parts.plumbob.rotation.y = now * 0.0025 + (isActive ? 0 : 1.2);
  sim.parts.plumbob.position.y = 1.72 + Math.sin(now * 0.003 + (isActive ? 0 : 2)) * 0.06;
}

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ActionId } from '../../shared/domain.ts';
import { LAMP_LIGHT_DISTANCE, LAMP_ON_INTENSITY } from '../constants/world.ts';

import bathroomFloorUrl from '../assets/bathroom_floor.glb?url';
import bedUrl from '../assets/bed.glb?url';
import floorLampUrl from '../assets/floor_lamp.glb?url';
import fridgeUrl from '../assets/fridge.glb?url';
import kitchenStoveUrl from '../assets/kitchen_stove.glb?url';
import rugUrl from '../assets/kuuma_ye_rug_by_kristiina_lassus.glb?url';
import flowerBushUrl from '../assets/lowpoly_flower_bushes.glb?url';
import mailboxUrl from '../assets/mailbox_lp.glb?url';
import bathtubUrl from '../assets/photorealistic_bathtub.glb?url';
import sofaUrl from '../assets/sofa.glb?url';
import treeUrl from '../assets/tree.glb?url';
import tvUrl from '../assets/tv.glb?url';
import wardrobeUrl from '../assets/wardrobe.glb?url';
import benchUrl from '../assets/wooden_bench.glb?url';

export type FitMode = 'contain' | 'cover' | 'stretch';

export interface ModelSpec {
  url: string;
  targetSize: [number, number, number];
  fitMode?: FitMode;
  rotationY?: number;
  yOffset?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Keep meshes whose emissive material should respond to lamp toggling. */
  isLamp?: boolean;
  /** Raise TV model slightly so it sits comfortably like a mounted/stand TV. */
  isTv?: boolean;
}

/**
 * Central registry for all GLB assets.
 * Adjust `rotationY`, `targetSize`, or `yOffset` here if a Sketchfab model
 * needs orientation or scale fine-tuning.
 *
 * Note: `psx_style_brick_wall.glb` is intentionally excluded from modular wall
 * tiles because it is a multi-mesh showcase scene (corner brick diorama).
 */
export const FURNITURE_MODELS: Record<ActionId, ModelSpec> = {
  bed: {
    url: bedUrl,
    targetSize: [2.6, 2.0, 2.6],
    fitMode: 'contain',
    rotationY: Math.PI,
  },
  bed_maya: {
    url: bedUrl,
    targetSize: [2.6, 2.0, 2.6],
    fitMode: 'contain',
    rotationY: Math.PI,
  },
  lamp: {
    url: floorLampUrl,
    targetSize: [0.65, 1.65, 0.65],
    fitMode: 'contain',
    isLamp: true,
  },
  wardrobe: {
    url: wardrobeUrl,
    targetSize: [1.75, 1.85, 0.85],
    fitMode: 'contain',
  },
  bathtub: {
    url: bathtubUrl,
    targetSize: [1.85, 0.85, 0.9],
    fitMode: 'contain',
  },
  tv: {
    url: tvUrl,
    targetSize: [1.35, 0.78, 0.25],
    fitMode: 'contain',
    yOffset: 0.36,
    isTv: true,
  },
  sofa: {
    url: sofaUrl,
    targetSize: [2.75, 1.05, 1.15],
    fitMode: 'contain',
    rotationY: -Math.PI / 2,
  },
  fridge: {
    url: fridgeUrl,
    targetSize: [1.45, 2.05, 1.45],
    fitMode: 'contain',
  },
  stove: {
    url: kitchenStoveUrl,
    targetSize: [1.55, 1.15, 0.85],
    fitMode: 'contain',
  },
  bench: {
    url: benchUrl,
    targetSize: [1.7, 0.92, 0.72],
    fitMode: 'contain',
    rotationY: Math.PI,
  },
  mailbox: {
    url: mailboxUrl,
    targetSize: [0.48, 0.95, 0.48],
    fitMode: 'contain',
  },
};

export const PROP_MODELS: Record<
  'tree' | 'flowerBush' | 'livingRug' | 'bedRug' | 'bathTile' | 'nightstand' | 'plant' | 'decorLamp',
  ModelSpec
> = {
  tree: {
    url: treeUrl,
    targetSize: [1.9, 2.35, 1.9],
    fitMode: 'contain',
  },
  flowerBush: {
    url: flowerBushUrl,
    targetSize: [0.68, 0.6, 0.68],
    fitMode: 'contain',
  },
  livingRug: {
    url: rugUrl,
    targetSize: [2.6, 0.03, 1.3],
    fitMode: 'stretch',
    castShadow: false,
    receiveShadow: true,
  },
  bedRug: {
    url: rugUrl,
    targetSize: [1.9, 0.03, 1.5],
    fitMode: 'stretch',
    castShadow: false,
    receiveShadow: true,
  },
  bathTile: {
    url: bathroomFloorUrl,
    targetSize: [1.0, 0.02, 1.0],
    fitMode: 'stretch',
    castShadow: false,
    receiveShadow: true,
  },
  nightstand: {
    url: '/models/nightstand/ClassicNightstand_01_1k.gltf',
    targetSize: [0.72, 0.72, 0.58],
    fitMode: 'contain',
  },
  plant: {
    url: '/models/plant/calathea_orbifolia_01_1k.gltf',
    targetSize: [0.78, 0.92, 0.78],
    fitMode: 'contain',
  },
  decorLamp: {
    url: floorLampUrl,
    targetSize: [0.6, 1.55, 0.6],
    fitMode: 'contain',
    isLamp: true,
  },
};

const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF>>();

function loadGltfCached(url: string): Promise<GLTF> {
  let pending = gltfCache.get(url);
  if (!pending) {
    pending = loader.loadAsync(url);
    gltfCache.set(url, pending);
  }
  return pending;
}

export interface LoadedModelResult {
  group: THREE.Group;
  lampLight?: THREE.PointLight;
  emissiveMaterials: THREE.MeshStandardMaterial[];
}

/**
 * Loads a GLB (cached), clones it, applies shadows, normalizes its pivot to
 * bottom-center (y = 0), and scales it to fit `spec.targetSize`.
 */
export async function loadNormalizedModel(spec: ModelSpec): Promise<LoadedModelResult> {
  const gltf = await loadGltfCached(spec.url);
  const raw = gltf.scene.clone(true);

  const castShadow = spec.castShadow ?? true;
  const receiveShadow = spec.receiveShadow ?? true;
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

  raw.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;

      if (spec.isLamp && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        const cloned = mats.map((m) => m.clone());
        child.material = Array.isArray(child.material) ? cloned : cloned[0];
        for (const m of cloned) {
          if (m instanceof THREE.MeshStandardMaterial) {
            emissiveMaterials.push(m);
          }
        }
      }
    }
  });

  // Wrap in a pivot so rotationY is applied before final centering/grounding.
  const pivot = new THREE.Group();
  pivot.add(raw);
  if (spec.rotationY) {
    pivot.rotation.y = spec.rotationY;
  }
  pivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(pivot, true);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const [tw, th, td] = spec.targetSize;
  const sx = size.x > 0.0001 ? tw / size.x : 1;
  const sy = size.y > 0.0001 ? th / size.y : 1;
  const sz = size.z > 0.0001 ? td / size.z : 1;

  if (spec.fitMode === 'stretch') {
    pivot.scale.set(sx, Math.min(sy, 1), sz);
  } else if (spec.fitMode === 'cover') {
    const s = Math.max(sx, sz);
    pivot.scale.setScalar(s);
  } else {
    const s = Math.min(sx, sy, sz);
    pivot.scale.setScalar(s);
  }

  pivot.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(pivot, true);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  // Move so bottom sits on y = 0 and X/Z are centered on the wrapper origin.
  pivot.position.set(-scaledCenter.x, -scaledBox.min.y + (spec.yOffset ?? 0), -scaledCenter.z);

  const wrapper = new THREE.Group();
  wrapper.add(pivot);

  let lampLight: THREE.PointLight | undefined;
  if (spec.isLamp) {
    const finalBox = new THREE.Box3().setFromObject(wrapper);
    lampLight = new THREE.PointLight(0xffd27d, LAMP_ON_INTENSITY, LAMP_LIGHT_DISTANCE);
    lampLight.position.set(0, Math.max(0.9, finalBox.max.y * 0.85), 0);
    wrapper.add(lampLight);
  }

  return { group: wrapper, lampLight, emissiveMaterials };
}

import * as THREE from 'three';
import type { Outfit } from '../data/furnitureCatalog.ts';

function stdMat(
  color: number,
  roughness = 0.72,
  metalness = 0.04,
  extra: THREE.MeshStandardMaterialParameters = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = true,
  receive = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  group.add(mesh);
  return mesh;
}

export type FloorTextureType = 'grass' | 'wood' | 'kitchen' | 'stone';

export function createFloorTexture(type: FloorTextureType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (type === 'grass') {
    ctx.fillStyle = '#5f9e5f';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(116,178,96,0.35)' : 'rgba(62,112,58,0.28)';
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 4 + Math.random() * 4, 4 + Math.random() * 4);
    }
  } else if (type === 'wood') {
    ctx.fillStyle = '#e8c391';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(218,176,120,0.35)' : 'rgba(245,215,170,0.28)';
      ctx.fillRect(0, y, 128, 30);
      ctx.fillStyle = 'rgba(166,120,68,0.18)';
      ctx.fillRect(0, y + 30, 128, 2);
    }
  } else if (type === 'kitchen') {
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#ede3cc';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
    ctx.strokeStyle = 'rgba(120,100,78,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
  } else {
    ctx.fillStyle = '#e8d8bf';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(155,130,98,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 124, 124);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CharacterParts {
  shirtMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  plumbob: THREE.Mesh;
}

export function buildCharacterMesh(outfit: Outfit): { group: THREE.Group; parts: CharacterParts } {
  const group = new THREE.Group();
  const shirtMat = stdMat(outfit.shirt, 0.75);
  const pantsMat = stdMat(outfit.pants, 0.82);
  const hairMat = stdMat(outfit.hair, 0.85);
  const skinMat = stdMat(outfit.skin, 0.68);
  const shoeMat = stdMat(0x1f2937, 0.6);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.1, 0.42, 0);
  addBox(leftLeg, 0.14, 0.36, 0.14, 0, -0.18, 0, pantsMat);
  addBox(leftLeg, 0.15, 0.08, 0.22, 0, -0.38, 0.04, shoeMat);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.1, 0.42, 0);
  addBox(rightLeg, 0.14, 0.36, 0.14, 0, -0.18, 0, pantsMat);
  addBox(rightLeg, 0.15, 0.08, 0.22, 0, -0.38, 0.04, shoeMat);

  const torso = addBox(group, 0.38, 0.48, 0.24, 0, 0.66, 0, shirtMat);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.84, 0);
  addBox(leftArm, 0.11, 0.34, 0.11, 0, -0.14, 0, shirtMat);
  const lh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
  lh.position.set(0, -0.33, 0);
  leftArm.add(lh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 0.84, 0);
  addBox(rightArm, 0.11, 0.34, 0.11, 0, -0.14, 0, shirtMat);
  const rh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
  rh.position.set(0, -0.33, 0);
  rightArm.add(rh);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), skinMat);
  head.position.set(0, 1.12, 0);
  head.castShadow = true;

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.235, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.position.set(0, 1.14, -0.02);
  hairCap.rotation.x = -0.18;
  hairCap.castShadow = true;

  const eyeMat = stdMat(0x0f172a, 0.25);
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
  leftEye.position.set(-0.075, 1.12, 0.195);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
  rightEye.position.set(0.075, 1.12, 0.195);

  const plumbob = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16),
    stdMat(0x22c55e, 0.2, 0.1, { emissive: 0x16a34a, emissiveIntensity: 0.7 })
  );
  plumbob.scale.set(0.72, 1.38, 0.72);
  plumbob.position.y = 1.72;

  group.add(leftLeg, rightLeg, leftArm, rightArm, torso, head, hairCap, leftEye, rightEye, plumbob);

  return {
    group,
    parts: { shirtMat, pantsMat, hairMat, skinMat, leftLeg, rightLeg, leftArm, rightArm, plumbob },
  };
}

import * as THREE from 'three';
import type { FurnitureItem, Outfit } from '../data/furnitureCatalog.ts';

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

export type FloorTextureType = 'grass' | 'wood' | 'kitchen' | 'bath' | 'stone';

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
  } else if (type === 'bath') {
    ctx.fillStyle = '#e6f3f8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#d3e9f2';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
    ctx.strokeStyle = 'rgba(80,120,140,0.15)';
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

export interface LampUserData {
  obj: FurnitureItem;
  lampShade?: THREE.MeshStandardMaterial;
  lampLight?: THREE.PointLight;
}

export function buildFurnitureMesh(obj: FurnitureItem): THREE.Group {
  const g = new THREE.Group();
  const wood = stdMat(0x8b5a2b, 0.78);
  const darkWood = stdMat(0x5c3a21, 0.78);
  const cream = stdMat(0xf5f0e6, 0.85);
  const white = stdMat(0xf8fafc, 0.35, 0.08);
  const metal = stdMat(0x94a3b8, 0.28, 0.72);
  const darkMetal = stdMat(0x1e293b, 0.4, 0.45);

  switch (obj.id) {
    case 'bed': {
      addBox(g, 1.88, 0.22, 1.88, 0, 0.16, 0, darkWood);
      addBox(g, 1.9, 0.82, 0.14, 0, 0.48, -0.9, darkWood);
      addBox(g, 1.9, 0.38, 0.1, 0, 0.26, 0.9, darkWood);
      addBox(g, 1.72, 0.24, 1.72, 0, 0.35, 0, cream);
      addBox(g, 1.74, 0.27, 1.05, 0, 0.37, 0.32, stdMat(0x3b82f6, 0.85));
      addBox(g, 1.76, 0.08, 0.2, 0, 0.51, -0.15, stdMat(0x93c5fd, 0.88));
      addBox(g, 0.68, 0.14, 0.42, -0.42, 0.52, -0.58, white);
      addBox(g, 0.68, 0.14, 0.42, 0.42, 0.52, -0.58, white);
      break;
    }
    case 'lamp': {
      addBox(g, 0.62, 0.52, 0.55, 0, 0.26, 0, wood);
      addBox(g, 0.48, 0.14, 0.04, 0, 0.34, 0.28, darkWood);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.22, 12), metal);
      base.position.set(0, 0.63, 0);
      base.castShadow = true;
      const shadeMat = stdMat(0xfef3c7, 0.5, 0, { emissive: 0xf59e0b, emissiveIntensity: 0.75 });
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.23, 0.26, 16), shadeMat);
      shade.position.set(0, 0.86, 0);
      shade.castShadow = true;
      const bulbLight = new THREE.PointLight(0xffd27d, 1.2, 4.8);
      bulbLight.position.set(0, 0.95, 0);
      g.add(base, shade, bulbLight);
      g.userData.lampShade = shadeMat;
      g.userData.lampLight = bulbLight;
      break;
    }
    case 'wardrobe': {
      addBox(g, 1.72, 1.65, 0.68, 0, 0.84, 0, wood);
      addBox(g, 1.78, 0.1, 0.74, 0, 1.69, 0, darkWood);
      addBox(g, 0.78, 1.4, 0.04, -0.41, 0.86, 0.34, stdMat(0x9c6b3a, 0.75));
      addBox(g, 0.78, 1.4, 0.04, 0.41, 0.86, 0.34, stdMat(0x9c6b3a, 0.75));
      const gold = stdMat(0xfbbf24, 0.3, 0.8);
      addBox(g, 0.05, 0.18, 0.05, -0.1, 0.86, 0.38, gold);
      addBox(g, 0.05, 0.18, 0.05, 0.1, 0.86, 0.38, gold);
      break;
    }
    case 'bathtub': {
      addBox(g, 1.78, 0.56, 0.82, 0, 0.28, 0, white);
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(1.52, 0.08, 0.58),
        stdMat(0x7dd3fc, 0.18, 0.1, { transparent: true, opacity: 0.88 })
      );
      water.position.set(0, 0.55, 0);
      g.add(water);
      const bubbleMat = stdMat(0xffffff, 0.3);
      for (const [bx, bz, r] of [[-0.45, 0.05, 0.12], [-0.25, -0.1, 0.1], [0.1, 0.08, 0.11], [0.4, -0.05, 0.13]] as const) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), bubbleMat);
        b.position.set(bx, 0.6, bz);
        g.add(b);
      }
      addBox(g, 0.08, 0.24, 0.08, -0.78, 0.66, 0, metal);
      addBox(g, 0.2, 0.06, 0.06, -0.7, 0.76, 0, metal);
      break;
    }
    case 'tv': {
      addBox(g, 1.65, 0.44, 0.52, 0, 0.22, 0, darkWood);
      addBox(g, 0.5, 0.05, 0.24, 0, 0.47, 0, darkMetal);
      addBox(g, 1.38, 0.8, 0.07, 0, 0.9, 0, darkMetal);
      addBox(
        g,
        1.26,
        0.68,
        0.02,
        0,
        0.9,
        0.04,
        stdMat(0xf472b6, 0.22, 0.08, { emissive: 0xdb2777, emissiveIntensity: 0.65 }),
        false,
        false
      );
      break;
    }
    case 'sofa': {
      const fabric = stdMat(0x0d9488, 0.88);
      const cushion = stdMat(0x14b8a6, 0.9);
      addBox(g, 2.55, 0.34, 0.86, 0, 0.22, 0, fabric);
      addBox(g, 2.55, 0.52, 0.2, 0, 0.62, 0.33, fabric);
      addBox(g, 0.24, 0.52, 0.86, -1.16, 0.48, 0, fabric);
      addBox(g, 0.24, 0.52, 0.86, 1.16, 0.48, 0, fabric);
      for (const x of [-0.68, 0, 0.68]) {
        addBox(g, 0.64, 0.14, 0.64, x, 0.43, -0.05, cushion);
      }
      addBox(g, 0.32, 0.32, 0.12, -0.88, 0.64, 0.18, cream);
      addBox(g, 0.32, 0.32, 0.12, 0.88, 0.64, 0.18, stdMat(0xfde68a, 0.9));
      break;
    }
    case 'fridge': {
      addBox(g, 0.84, 1.68, 0.78, 0, 0.84, 0, stdMat(0xe2e8f0, 0.3, 0.25));
      addBox(g, 0.86, 0.03, 0.04, 0, 1.12, 0.39, metal);
      addBox(g, 0.04, 0.34, 0.06, 0.3, 1.38, 0.42, metal);
      addBox(g, 0.04, 0.44, 0.06, 0.3, 0.78, 0.42, metal);
      break;
    }
    case 'stove': {
      addBox(g, 1.78, 0.82, 0.78, 0, 0.41, 0, white);
      addBox(g, 1.82, 0.06, 0.82, 0, 0.84, 0, stdMat(0xf1f5f9, 0.3, 0.1));
      addBox(g, 0.78, 0.48, 0.04, -0.35, 0.38, 0.4, darkMetal);
      addBox(g, 0.56, 0.04, 0.06, -0.35, 0.66, 0.42, metal);
      const burnerMat = stdMat(0x0f172a, 0.45, 0.3);
      for (const [bx, bz] of [[-0.56, -0.16], [-0.14, -0.16], [-0.56, 0.16], [-0.14, 0.16]] as const) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 14), burnerMat);
        b.position.set(bx, 0.885, bz);
        g.add(b);
      }
      addBox(g, 0.58, 0.04, 0.46, 0.48, 0.87, 0.02, metal, false, true);
      addBox(g, 0.05, 0.24, 0.05, 0.48, 0.98, -0.22, metal);
      break;
    }
    case 'bench': {
      addBox(g, 1.65, 0.1, 0.52, 0, 0.42, 0, wood);
      addBox(g, 1.65, 0.38, 0.08, 0, 0.72, 0.22, wood);
      addBox(g, 0.1, 0.42, 0.46, -0.68, 0.21, 0, darkMetal);
      addBox(g, 0.1, 0.42, 0.46, 0.68, 0.21, 0, darkMetal);
      break;
    }
    default: {
      addBox(g, obj.w * 0.86, 0.72, obj.h * 0.84, 0, 0.36, 0, stdMat(0x0f766e));
    }
  }

  return g;
}

export function buildTreeMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.18, 0.95, 8),
    stdMat(0x7c4a26, 0.92)
  );
  trunk.position.y = 0.47;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const foliageColors = [0x2d6a4f, 0x40916c, 0x52b788] as const;
  const puffs: ReadonlyArray<readonly [number, number, number, number, 0 | 1 | 2]> = [
    [0, 1.25, 0, 0.68, 0],
    [-0.32, 1.05, 0.18, 0.44, 1],
    [0.34, 1.08, -0.15, 0.46, 1],
    [0.05, 1.62, -0.05, 0.48, 2],
  ];
  for (const [x, y, z, r, ci] of puffs) {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      stdMat(foliageColors[ci], 0.88)
    );
    puff.position.set(x, y, z);
    puff.castShadow = true;
    puff.receiveShadow = true;
    g.add(puff);
  }
  g.scale.setScalar(scale);
  return g;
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

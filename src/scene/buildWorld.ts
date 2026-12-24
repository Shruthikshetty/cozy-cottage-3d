import * as THREE from 'three';
import {
  BED_RUG_POS,
  COLS,
  FLOWER_BUSH_SPOTS,
  FURN_HITBOX_HEIGHT,
  FURN_HITBOX_SCALE,
  HALF_C,
  HALF_R,
  HEMI_INTENSITY,
  LAMP_OFF_EMISSIVE_INTENSITY,
  LAMP_OFF_INTENSITY,
  LAMP_ON_EMISSIVE_INTENSITY,
  LAMP_ON_INTENSITY,
  LIVING_RUG_POS,
  MARKER_INNER_RADIUS,
  MARKER_OUTER_RADIUS,
  MAYA_BED_RUG_POS,
  ROWS,
  SCENE_COLORS,
  SHADOW_MAP_SIZE,
  SUN_INTENSITY,
  TILE_TYPE,
  TREE_SPOTS,
  WALL_CAP_HEIGHT,
  WALL_HEIGHT_DEFAULT,
  WALL_HEIGHT_FRONT,
} from '../constants/world.ts';
import { FURNITURE_CATALOG } from '../data/furnitureCatalog.ts';
import { tileToWorld } from '../data/houseLayout.ts';
import {
  FURNITURE_MODELS,
  PROP_MODELS,
  loadNormalizedModel,
  type ModelSpec,
} from './assetLoader.ts';
import { createFloorTexture } from './builders.ts';
import wallPlasterDiffUrl from '../assets/textures/wall_plaster_diff.jpg?url';
import wallPlasterNorUrl from '../assets/textures/wall_plaster_nor.jpg?url';
import wallPlasterRoughUrl from '../assets/textures/wall_plaster_rough.jpg?url';
import wallBrickDiffUrl from '../assets/textures/wall_brick_diff.jpg?url';
import wallBrickNorUrl from '../assets/textures/wall_brick_nor.jpg?url';
import woodTrimDiffUrl from '../assets/textures/wood_trim_diff.jpg?url';
import woodTrimNorUrl from '../assets/textures/wood_trim_nor.jpg?url';

export interface LampController {
  toggle: () => void;
  setLight: (
    light: THREE.PointLight | undefined,
    emissiveMats: THREE.MeshStandardMaterial[],
  ) => void;
}

export interface WorldRefs {
  clickableFloors: THREE.Mesh[];
  clickableFurn: THREE.Mesh[];
  marker: THREE.Mesh;
  lamp: LampController;
  dispose: () => void;
}

export function buildWorld(
  scene: THREE.Scene,
  grid: number[][],
  isDisposed: () => boolean,
): WorldRefs {
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposableGeometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposableMaterials.push(mat);
    return mat;
  };
  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    disposableTextures.push(tex);
    return tex;
  };

  const mountModel = (
    targetGroup: THREE.Group,
    spec: ModelSpec,
    onLoaded?: (res: Awaited<ReturnType<typeof loadNormalizedModel>>) => void,
  ) => {
    void loadNormalizedModel(spec)
      .then((res) => {
        if (isDisposed()) return;
        targetGroup.add(res.group);
        onLoaded?.(res);
      })
      .catch((err) => {
        console.error(`Failed to load GLB (${spec.url}):`, err);
      });
  };

  const hemi = new THREE.HemisphereLight(
    SCENE_COLORS.hemiSky,
    SCENE_COLORS.hemiGround,
    HEMI_INTENSITY,
  );
  const sun = new THREE.DirectionalLight(SCENE_COLORS.sun, SUN_INTENSITY);
  sun.position.set(14, 11, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 45;
  sun.shadow.camera.left = -16;
  sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 16;
  sun.shadow.camera.bottom = -16;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 2.5;
  scene.add(hemi, sun);

  const apron = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(80, 80)),
    trackMat(new THREE.MeshStandardMaterial({ color: SCENE_COLORS.apron, roughness: 0.95 })),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.065;
  apron.receiveShadow = true;
  scene.add(apron);

  const woodTex = trackTex(createFloorTexture('wood'));
  const kitchenTex = trackTex(createFloorTexture('kitchen'));
  const stoneTex = trackTex(createFloorTexture('stone'));

  const floorMats: Record<number, THREE.MeshStandardMaterial> = {
    [TILE_TYPE.wood]: trackMat(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 })),
    [TILE_TYPE.kitchen]: trackMat(
      new THREE.MeshStandardMaterial({ map: kitchenTex, roughness: 0.5 }),
    ),
    [TILE_TYPE.stone]: trackMat(new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.85 })),
  };
  const grassLight = trackMat(
    new THREE.MeshStandardMaterial({ color: SCENE_COLORS.grassLight, roughness: 0.92 }),
  );
  const grassDark = trackMat(
    new THREE.MeshStandardMaterial({ color: SCENE_COLORS.grassDark, roughness: 0.92 }),
  );
  const texLoader = new THREE.TextureLoader();
  const loadWallTex = (url: string, isColor: boolean, repeatX = 1, repeatY = 1): THREE.Texture => {
    const tex = trackTex(texLoader.load(url));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const plasterDiff = loadWallTex(wallPlasterDiffUrl, true, 1, 1);
  const plasterNor = loadWallTex(wallPlasterNorUrl, false, 1, 1);
  const plasterRough = loadWallTex(wallPlasterRoughUrl, false, 1, 1);

  const brickDiff = loadWallTex(wallBrickDiffUrl, true, 1, 1);
  const brickNor = loadWallTex(wallBrickNorUrl, false, 1, 1);

  const woodTrimDiff = loadWallTex(woodTrimDiffUrl, true, 1, 1);
  const woodTrimNor = loadWallTex(woodTrimNorUrl, false, 1, 1);

  const wallInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: SCENE_COLORS.wallSide,
      map: plasterDiff,
      normalMap: plasterNor,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: plasterRough,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const wallExteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: SCENE_COLORS.wallExterior,
      map: brickDiff,
      normalMap: brickNor,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const wallCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: SCENE_COLORS.wallCap,
      map: woodTrimDiff,
      normalMap: woodTrimNor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: SCENE_COLORS.wallTrim,
      map: woodTrimDiff,
      normalMap: woodTrimNor,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.8,
      metalness: 0.03,
    }),
  );

  const clickableFloors: THREE.Mesh[] = [];
  const bathTileCoords: Array<{ x: number; z: number }> = [];
  const floorGeo = trackGeo(new THREE.BoxGeometry(1, 0.08, 1));
  const frontWallGeo = trackGeo(new THREE.BoxGeometry(1, WALL_HEIGHT_FRONT, 1));
  const tallWallGeo = trackGeo(new THREE.BoxGeometry(1, WALL_HEIGHT_DEFAULT, 1));
  const wallCapGeo = trackGeo(new THREE.BoxGeometry(1.03, WALL_CAP_HEIGHT, 1.03));
  const baseboardGeo = trackGeo(new THREE.BoxGeometry(1.035, 0.13, 1.035));
  const cornerPostTallGeo = trackGeo(new THREE.BoxGeometry(1.08, WALL_HEIGHT_DEFAULT + 0.11, 1.08));
  const cornerPostFrontGeo = trackGeo(new THREE.BoxGeometry(1.08, WALL_HEIGHT_FRONT + 0.11, 1.08));

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const pos = tileToWorld(c, r);
      const t = grid[r][c];
      if (t === TILE_TYPE.wall) {
        const isFront = r === 11;
        const isOuter =
          r === 1 || r === 11 || c === 2 || (c === 17 && r <= 6) || c === 24 || (r === 6 && c >= 18);
        const h = isFront ? WALL_HEIGHT_FRONT : WALL_HEIGHT_DEFAULT;
        const wall = new THREE.Mesh(
          isFront ? frontWallGeo : tallWallGeo,
          isOuter ? wallExteriorMat : wallInteriorMat,
        );
        wall.position.set(pos.x, h / 2, pos.z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        scene.add(wall);

        const cap = new THREE.Mesh(wallCapGeo, wallCapMat);
        cap.position.set(pos.x, h + WALL_CAP_HEIGHT / 2 - 0.005, pos.z);
        cap.castShadow = true;
        cap.receiveShadow = true;
        scene.add(cap);

        const baseboard = new THREE.Mesh(baseboardGeo, baseboardMat);
        baseboard.position.set(pos.x, 0.085, pos.z);
        baseboard.castShadow = true;
        baseboard.receiveShadow = true;
        scene.add(baseboard);

        const isCorner =
          (r === 1 && c === 2) ||
          (r === 1 && c === 17) ||
          (r === 11 && c === 2) ||
          (r === 11 && c === 24) ||
          (r === 6 && c === 24);
        const isDoorJamb = isFront && (c === 7 || c === 10);
        if (isCorner || isDoorJamb) {
          const post = new THREE.Mesh(
            isFront ? cornerPostFrontGeo : cornerPostTallGeo,
            wallCapMat,
          );
          post.position.set(pos.x, (h + 0.11) / 2, pos.z);
          post.castShadow = true;
          post.receiveShadow = true;
          scene.add(post);
        }
      } else {
        const mat =
          t === TILE_TYPE.grass
            ? (r + c) % 2 === 0
              ? grassLight
              : grassDark
            : (floorMats[t] ?? grassLight);
        const tile = new THREE.Mesh(floorGeo, mat);
        tile.position.set(pos.x, t === TILE_TYPE.grass ? -0.02 : 0.01, pos.z);
        tile.receiveShadow = true;
        if (t === TILE_TYPE.bathroom) {
          tile.visible = false;
          bathTileCoords.push({ x: pos.x, z: pos.z });
        }
        tile.userData = { col: c, row: r };
        scene.add(tile);
        clickableFloors.push(tile);
      }
    }
  }

  if (bathTileCoords.length > 0) {
    void loadNormalizedModel(PROP_MODELS.bathTile)
      .then((res) => {
        if (isDisposed()) return;
        for (const { x, z } of bathTileCoords) {
          const tileModel = res.group.clone(true);
          tileModel.position.set(x, 0.052, z);
          scene.add(tileModel);
        }
      })
      .catch((err) => {
        console.error('Failed to load bathroom_floor.glb:', err);
      });
  }

  const livingRugGroup = new THREE.Group();
  livingRugGroup.position.set(...LIVING_RUG_POS);
  scene.add(livingRugGroup);
  mountModel(livingRugGroup, PROP_MODELS.livingRug);

  const bedRugGroup = new THREE.Group();
  bedRugGroup.position.set(...BED_RUG_POS);
  scene.add(bedRugGroup);
  mountModel(bedRugGroup, PROP_MODELS.bedRug);

  const mayaBedRugGroup = new THREE.Group();
  mayaBedRugGroup.position.set(...MAYA_BED_RUG_POS);
  scene.add(mayaBedRugGroup);
  mountModel(mayaBedRugGroup, PROP_MODELS.bedRug);

  // Cozy framed windows mounted on tall outer cottage walls.
  const windowFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b4e38, roughness: 0.72, metalness: 0.04 }),
  );
  const windowGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9eef8,
      emissive: 0xffe4b5,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const winPaneGeo = trackGeo(new THREE.BoxGeometry(1.12, 0.72, 1.06));
  const winFrameTopGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.08, 1.12));
  const winSillGeo = trackGeo(new THREE.BoxGeometry(1.32, 0.08, 1.22));
  const winSideGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.72, 1.12));
  const winMullionVGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.72, 1.1));
  const winMullionHGeo = trackGeo(new THREE.BoxGeometry(1.12, 0.045, 1.1));

  const addWindow = (col: number, row: number, rotY = 0) => {
    const pos = tileToWorld(col, row);
    const wg = new THREE.Group();
    wg.position.set(pos.x, 0.92, pos.z);
    wg.rotation.y = rotY;

    const pane = new THREE.Mesh(winPaneGeo, windowGlassMat);
    const topBar = new THREE.Mesh(winFrameTopGeo, windowFrameMat);
    topBar.position.y = 0.39;
    const sill = new THREE.Mesh(winSillGeo, windowFrameMat);
    sill.position.y = -0.39;
    const leftBar = new THREE.Mesh(winSideGeo, windowFrameMat);
    leftBar.position.x = -0.58;
    const rightBar = new THREE.Mesh(winSideGeo, windowFrameMat);
    rightBar.position.x = 0.58;
    const mulV = new THREE.Mesh(winMullionVGeo, windowFrameMat);
    const mulH = new THREE.Mesh(winMullionHGeo, windowFrameMat);

    for (const part of [pane, topBar, sill, leftBar, rightBar, mulV, mulH]) {
      part.castShadow = true;
      part.receiveShadow = true;
      wg.add(part);
    }
    scene.add(wg);
  };

  addWindow(6.5, 1, 0); // Alex's bedroom north wall
  addWindow(13.5, 1, 0); // Bathroom north wall
  addWindow(2, 4, Math.PI / 2); // Alex's bedroom west wall
  addWindow(2, 8.5, Math.PI / 2); // Living room west wall
  addWindow(20, 6, 0); // Maya's bedroom north wall
  addWindow(24, 8.5, Math.PI / 2); // Maya's bedroom east wall

  // Furnish Maya's bedroom wing with a nightstand, cozy floor lamp, and potted plants.
  const mayaNightstandPos = tileToWorld(20, 7);
  const mayaNightstand = new THREE.Group();
  mayaNightstand.position.set(mayaNightstandPos.x, 0.05, mayaNightstandPos.z);
  scene.add(mayaNightstand);
  mountModel(mayaNightstand, PROP_MODELS.nightstand);

  const mayaLampPos = tileToWorld(23, 7);
  const mayaLamp = new THREE.Group();
  mayaLamp.position.set(mayaLampPos.x, 0.05, mayaLampPos.z);
  scene.add(mayaLamp);
  mountModel(mayaLamp, PROP_MODELS.decorLamp);

  const mayaPlantPos = tileToWorld(23, 10);
  const mayaPlant = new THREE.Group();
  mayaPlant.position.set(mayaPlantPos.x, 0.05, mayaPlantPos.z);
  scene.add(mayaPlant);
  mountModel(mayaPlant, PROP_MODELS.plant);

  const alexPlantPos = tileToWorld(3, 5);
  const alexPlant = new THREE.Group();
  alexPlant.position.set(alexPlantPos.x, 0.05, alexPlantPos.z);
  scene.add(alexPlant);
  mountModel(alexPlant, PROP_MODELS.plant);

  for (const [fx, fz] of FLOWER_BUSH_SPOTS) {
    const bushGroup = new THREE.Group();
    bushGroup.position.set(fx, 0.02, fz);
    scene.add(bushGroup);
    mountModel(bushGroup, PROP_MODELS.flowerBush);
  }

  const clickableFurn: THREE.Mesh[] = [];
  const hiddenHitMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  let lampOn = true;
  let lampLight: THREE.PointLight | undefined;
  let lampEmissiveMats: THREE.MeshStandardMaterial[] = [];

  const lamp: LampController = {
    setLight(light, emissiveMats) {
      lampLight = light;
      lampEmissiveMats = emissiveMats;
      if (lampLight) lampLight.intensity = lampOn ? LAMP_ON_INTENSITY : LAMP_OFF_INTENSITY;
    },
    toggle() {
      lampOn = !lampOn;
      if (lampLight) lampLight.intensity = lampOn ? LAMP_ON_INTENSITY : LAMP_OFF_INTENSITY;
      for (const mat of lampEmissiveMats) {
        mat.emissiveIntensity = lampOn ? LAMP_ON_EMISSIVE_INTENSITY : LAMP_OFF_EMISSIVE_INTENSITY;
      }
    },
  };

  for (const obj of FURNITURE_CATALOG) {
    const cx = obj.col + obj.w / 2 - HALF_C;
    const cz = obj.row + obj.h / 2 - HALF_R;
    const furnGroup = new THREE.Group();
    furnGroup.position.set(cx, 0.05, cz);
    furnGroup.userData = { obj };
    scene.add(furnGroup);

    const modelSpec = FURNITURE_MODELS[obj.id];
    if (modelSpec) {
      mountModel(furnGroup, modelSpec, (res) => {
        if (obj.id === 'lamp') {
          lamp.setLight(res.lampLight, res.emissiveMaterials);
        }
      });
    }

    const hitBox = new THREE.Mesh(
      trackGeo(
        new THREE.BoxGeometry(
          obj.w * FURN_HITBOX_SCALE,
          FURN_HITBOX_HEIGHT,
          obj.h * FURN_HITBOX_SCALE,
        ),
      ),
      hiddenHitMat,
    );
    hitBox.position.set(cx, 0.7, cz);
    hitBox.userData = { obj, group: furnGroup };
    scene.add(hitBox);
    clickableFurn.push(hitBox);
  }

  TREE_SPOTS.forEach((t, i) => {
    const p = tileToWorld(t.col, t.row);
    const scale = 0.92 + (i % 3) * 0.12;
    const tree = new THREE.Group();
    tree.scale.setScalar(scale);
    tree.position.set(p.x, 0.02, p.z);
    scene.add(tree);
    mountModel(tree, {
      ...PROP_MODELS.tree,
      rotationY: (i * 1.1) % (Math.PI * 2),
    });
  });

  const marker = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(MARKER_INNER_RADIUS, MARKER_OUTER_RADIUS, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: SCENE_COLORS.marker,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    ),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.06;
  scene.add(marker);

  const dispose = () => {
    for (const geo of disposableGeometries) geo.dispose();
    for (const mat of disposableMaterials) mat.dispose();
    for (const tex of disposableTextures) tex.dispose();
  };

  return { clickableFloors, clickableFurn, marker, lamp, dispose };
}

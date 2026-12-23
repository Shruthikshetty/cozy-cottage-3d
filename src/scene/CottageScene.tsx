import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  COLS,
  ROWS,
  HALF_C,
  HALF_R,
  tileToWorld,
  worldToTile,
  createHouseGrid,
  TREE_SPOTS,
  type WorldPoint,
} from '../data/houseLayout.ts';
import { FEMALE_OUTFITS, FURNITURE_CATALOG, OUTFITS, type FurnitureItem } from '../data/furnitureCatalog.ts';
import { findPath, canStandAt } from '../game/pathfinding.ts';
import { playTone } from '../game/audio.ts';
import { requestAiDecision } from '../game/aiClient.ts';
import { useGameStore, type CharacterId, type Needs } from '../store/useGameStore.ts';
import {
  buildCharacterMesh,
  createFloorTexture,
  type CharacterParts,
} from './builders.ts';
import {
  FURNITURE_MODELS,
  PROP_MODELS,
  loadNormalizedModel,
  type ModelSpec,
} from './assetLoader.ts';

interface ResidentSim {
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
}

const SOCIAL_GREETINGS: ReadonlyArray<readonly [string, string]> = [
  ['Hey Maya! Nice day in the cottage.', 'Hey Alex! So cozy in here!'],
  ['Want to watch a show later?', 'Ooh yes, save me a spot on the sofa!'],
  ['Have you tried cooking something new?', 'Thinking of making dinner soon!'],
  ['Hope you are having a great day!', 'Better now that we caught up!'],
];

export default function CottageScene() {
  const mountRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let disposed = false;

    const mountModel = (
      targetGroup: THREE.Group,
      spec: ModelSpec,
      onLoaded?: (res: Awaited<ReturnType<typeof loadNormalizedModel>>) => void
    ) => {
      void loadNormalizedModel(spec)
        .then((res) => {
          if (disposed) return;
          targetGroup.add(res.group);
          onLoaded?.(res);
        })
        .catch((err) => {
          console.error(`Failed to load GLB (${spec.url}):`, err);
        });
    };

    const { grid, blocked } = createHouseGrid(FURNITURE_CATALOG);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x88c999);
    scene.fog = new THREE.Fog(0x88c999, 28, 52);

    const camera = new THREE.PerspectiveCamera(40, el.clientWidth / Math.max(1, el.clientHeight), 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);

    // Subtle PBR environment reflections so dark metallic/wood GLBs aren't crushed to pure black.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.55;

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x4d7c5f, 0.85);
    const sun = new THREE.DirectionalLight(0xfff6e5, 1.05);
    sun.position.set(11, 19, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 45;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    scene.add(hemi, sun);

    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0x76b87b, roughness: 0.95 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.065;
    apron.receiveShadow = true;
    scene.add(apron);

    const floorMats: Record<number, THREE.MeshStandardMaterial> = {
      1: new THREE.MeshStandardMaterial({ map: createFloorTexture('wood'), roughness: 0.72 }),
      2: new THREE.MeshStandardMaterial({ map: createFloorTexture('kitchen'), roughness: 0.5 }),
      4: new THREE.MeshStandardMaterial({ map: createFloorTexture('stone'), roughness: 0.85 }),
    };
    const grassLight = new THREE.MeshStandardMaterial({ color: 0x79be79, roughness: 0.92 });
    const grassDark = new THREE.MeshStandardMaterial({ color: 0x6cb16e, roughness: 0.92 });
    const wallSideMat = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.82 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.85 });

    const clickableFloors: THREE.Mesh[] = [];
    const bathTileCoords: Array<{ x: number; z: number }> = [];
    const floorGeo = new THREE.BoxGeometry(1, 0.08, 1);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const pos = tileToWorld(c, r);
        const t = grid[r][c];
        if (t === 5) {
          const h = r === 11 ? 0.72 : 1.55;
          const wall = new THREE.Mesh(new THREE.BoxGeometry(1, h, 1), wallSideMat);
          wall.position.set(pos.x, h / 2, pos.z);
          wall.castShadow = true;
          wall.receiveShadow = true;
          scene.add(wall);

          const cap = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.09, 1.01), wallCapMat);
          cap.position.set(pos.x, h + 0.04, pos.z);
          cap.castShadow = true;
          cap.receiveShadow = true;
          scene.add(cap);
        } else {
          const mat = t === 0 ? ((r + c) % 2 === 0 ? grassLight : grassDark) : (floorMats[t] ?? grassLight);
          const tile = new THREE.Mesh(floorGeo, mat);
          tile.position.set(pos.x, t === 0 ? -0.02 : 0.01, pos.z);
          tile.receiveShadow = true;
          if (t === 3) {
            // Invisible raycast floor for bathroom tiles; visual comes from bathroom_floor.glb.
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
          if (disposed) return;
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
    livingRugGroup.position.set(-5.5, 0.052, 0.45);
    scene.add(livingRugGroup);
    mountModel(livingRugGroup, PROP_MODELS.livingRug);

    const bedRugGroup = new THREE.Group();
    bedRugGroup.position.set(-3.2, 0.052, -3.5);
    scene.add(bedRugGroup);
    mountModel(bedRugGroup, PROP_MODELS.bedRug);

    const mailbox = new THREE.Group();
    mailbox.position.set(-2.6, 0.02, 5.9);
    scene.add(mailbox);
    mountModel(mailbox, PROP_MODELS.mailbox);

    for (const [fx, fz] of [[-7.2, 4.1], [-6.6, 5.3], [7.8, 4.2]] as const) {
      const bushGroup = new THREE.Group();
      bushGroup.position.set(fx, 0.02, fz);
      scene.add(bushGroup);
      mountModel(bushGroup, PROP_MODELS.flowerBush);
    }

    const clickableFurn: THREE.Mesh[] = [];
    let lampOn = true;
    let lampLight: THREE.PointLight | undefined;
    let lampEmissiveMats: THREE.MeshStandardMaterial[] = [];
    for (const obj of FURNITURE_CATALOG) {
      const cx = (obj.col + obj.w / 2) - HALF_C;
      const cz = (obj.row + obj.h / 2) - HALF_R;
      const furnGroup = new THREE.Group();
      furnGroup.position.set(cx, 0.05, cz);
      furnGroup.userData = { obj };
      scene.add(furnGroup);

      const modelSpec = FURNITURE_MODELS[obj.id];
      if (modelSpec) {
        mountModel(furnGroup, modelSpec, (res) => {
          if (obj.id === 'lamp') {
            lampEmissiveMats = res.emissiveMaterials;
            lampLight = res.lampLight;
            if (lampLight) lampLight.intensity = lampOn ? 1.35 : 0;
          }
        });
      }

      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(obj.w * 0.94, 1.35, obj.h * 0.94),
        new THREE.MeshBasicMaterial({ visible: false })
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
      new THREE.RingGeometry(0.18, 0.32, 24),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.06;
    scene.add(marker);
    let markerAlpha = 0;

    const spawnResident = (
      id: CharacterId,
      name: string,
      col: number,
      row: number,
      variant: 'male' | 'female',
      initialCooldown: number
    ): ResidentSim => {
      const outfit = variant === 'female' ? FEMALE_OUTFITS[0] : OUTFITS[0];
      const { group, parts } = buildCharacterMesh(outfit, { variant });
      scene.add(group);
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.45, 0.65),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitBox.userData = { characterId: id };
      scene.add(hitBox);
      const pos = tileToWorld(col, row);
      return {
        id,
        name,
        group,
        parts,
        hitBox,
        x: pos.x,
        z: pos.z,
        rotY: variant === 'female' ? -Math.PI * 0.6 : Math.PI * 0.35,
        path: [],
        targetObj: null,
        action: null,
        walkPhase: 0,
        waveTimer: 0,
        aiCooldown: initialCooldown,
        aiInFlight: false,
      };
    };

    const residents: Record<CharacterId, ResidentSim> = {
      alex: spawnResident('alex', 'Alex', 8, 8, 'male', 0.4),
      maya: spawnResident('maya', 'Maya', 9, 9, 'female', 3.5),
    };
    const residentList: ResidentSim[] = [residents.alex, residents.maya];
    const characterHitBoxes = residentList.map((r) => r.hitBox);

    const keys = { up: false, down: false, left: false, right: false };
    const camState = {
      angle: Math.PI * 0.25,
      dist: 15.2,
      lookX: residents.alex.x,
      lookZ: residents.alex.z,
      panX: 0,
      panZ: 0,
    };
    let isPanning = false;
    let panLastX = 0;
    let panLastY = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPanning) {
        const dx = e.clientX - panLastX;
        const dy = e.clientY - panLastY;
        panLastX = e.clientX;
        panLastY = e.clientY;
        const cosA = Math.cos(camState.angle);
        const sinA = Math.sin(camState.angle);
        const panSpeed = camState.dist * 0.0014;
        camState.panX = Math.max(-14, Math.min(14, camState.panX + (-dx * cosA - dy * sinA) * panSpeed));
        camState.panZ = Math.max(-14, Math.min(14, camState.panZ + (dx * sinA - dy * cosA) * panSpeed));
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      const cHits = raycaster.intersectObjects(characterHitBoxes);
      if (cHits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      if (useGameStore.getState().aiEnabled) {
        renderer.domElement.style.cursor = 'default';
        return;
      }
      const fHits = raycaster.intersectObjects(clickableFurn);
      renderer.domElement.style.cursor = fHits.length > 0 ? 'pointer' : 'default';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isPanning && (e.button === 1 || e.buttons === 0)) {
        isPanning = false;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
        renderer.domElement.style.cursor = 'default';
      }
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        isPanning = true;
        panLastX = e.clientX;
        panLastY = e.clientY;
        renderer.domElement.setPointerCapture(e.pointerId);
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }

      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);

      const cHits = raycaster.intersectObjects(characterHitBoxes);
      if (cHits.length > 0) {
        const clickedId = cHits[0].object.userData.characterId as CharacterId;
        useGameStore.getState().setActiveCharacter(clickedId);
        playTone(620, 0.06, useGameStore.getState().muted);
        return;
      }

      const store = useGameStore.getState();
      if (store.aiEnabled) return;
      const activeSim = residents[store.activeCharacterId];

      const fHits = raycaster.intersectObjects(clickableFurn);
      if (fHits.length > 0) {
        const obj = fHits[0].object.userData.obj as FurnitureItem;
        const cur = worldToTile(activeSim.x, activeSim.z);
        activeSim.path = findPath(blocked, cur.c, cur.r, obj.interactSpot.col, obj.interactSpot.row);
        activeSim.targetObj = obj;
        activeSim.action = null;
        activeSim.waveTimer = 0;
        const spot = tileToWorld(obj.interactSpot.col, obj.interactSpot.row);
        marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = 0.9;
        playTone(540, 0.08, store.muted);
        return;
      }

      const flHits = raycaster.intersectObjects(clickableFloors);
      if (flHits.length > 0) {
        const { col, row } = flHits[0].object.userData as { col: number; row: number };
        const cur = worldToTile(activeSim.x, activeSim.z);
        activeSim.path = findPath(blocked, cur.c, cur.r, col, row);
        activeSim.targetObj = null;
        activeSim.action = null;
        activeSim.waveTimer = 0;
        const spot = tileToWorld(col, row);
        marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = 0.85;
        playTone(460, 0.06, store.muted);
      }
    };

    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.up = down;
      if (k === 's' || k === 'arrowdown') keys.down = down;
      if (k === 'a' || k === 'arrowleft') keys.left = down;
      if (k === 'd' || k === 'arrowright') keys.right = down;
    };

    const onResize = () => {
      const w = el.clientWidth;
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('auxclick', onAuxClick);
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    onResize();

    let last = performance.now();
    let hudTimer = 0;
    let socialCooldown = 5.0;
    let socialIndex = 0;
    let prevAiEnabled = useGameStore.getState().aiEnabled;
    let prevActiveId = useGameStore.getState().activeCharacterId;
    let rafId = 0;

    const triggerFurnitureInteraction = (sim: ResidentSim, obj: FurnitureItem) => {
      const store = useGameStore.getState();
      if (obj.id === 'wardrobe') {
        store.cycleOutfit(sim.id);
      } else if (obj.id === 'lamp') {
        lampOn = !lampOn;
        if (lampLight) lampLight.intensity = lampOn ? 1.35 : 0;
        for (const mat of lampEmissiveMats) {
          mat.emissiveIntensity = lampOn ? 0.75 : 0.05;
        }
      } else if (obj.duration) {
        sim.action = { obj, t: 0 };
      }
      sim.targetObj = null;
    };

    const navigateToFurniture = (sim: ResidentSim, obj: FurnitureItem, showMarker = true) => {
      const cur = worldToTile(sim.x, sim.z);
      if (showMarker) {
        const spot = tileToWorld(obj.interactSpot.col, obj.interactSpot.row);
        marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = 0.85;
      }
      if (cur.c === obj.interactSpot.col && cur.r === obj.interactSpot.row) {
        sim.path = [];
        triggerFurnitureInteraction(sim, obj);
        return;
      }
      const nextPath = findPath(blocked, cur.c, cur.r, obj.interactSpot.col, obj.interactSpot.row);
      sim.path = nextPath;
      sim.targetObj = nextPath.length > 0 ? obj : null;
    };

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const store = useGameStore.getState();
      const activeId = store.activeCharacterId;
      const speed = 3.8 * (store.speed === 2 ? 1.35 : 1);

      if (store.aiEnabled && !prevAiEnabled) {
        residents.alex.aiCooldown = 0.1;
        residents.maya.aiCooldown = 2.0;
      }
      prevAiEnabled = store.aiEnabled;

      let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let iz = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      const hasMoveKey = Boolean(ix || iz);
      if (hasMoveKey) {
        const len = Math.hypot(ix, iz);
        ix /= len;
        iz /= len;
      }

      const movingMap: Record<CharacterId, boolean> = { alex: false, maya: false };

      for (const sim of residentList) {
        const charState = store.characters[sim.id];
        const outfitList = sim.id === 'maya' ? FEMALE_OUTFITS : OUTFITS;
        const outfit = outfitList[charState.outfitIdx % outfitList.length];
        sim.parts.shirtMat.color.setHex(outfit.shirt);
        sim.parts.pantsMat.color.setHex(outfit.pants);
        sim.parts.hairMat.color.setHex(outfit.hair);
        sim.parts.skinMat.color.setHex(outfit.skin);

        // Consume queued actions coming from chat, HUD, or AI.
        if (charState.pendingActionId) {
          const actionId = store.consumeQueuedAction(sim.id);
          const found = FURNITURE_CATALOG.find((item) => item.id === actionId);
          if (found) {
            sim.action = null;
            sim.waveTimer = 0;
            navigateToFurniture(sim, found, sim.id === activeId);
            sim.aiCooldown = 6;
          }
        }

        let moving = false;
        if (sim.waveTimer > 0 && store.speed > 0) {
          sim.waveTimer = Math.max(0, sim.waveTimer - dt);
        } else if (sim.id === activeId && !store.aiEnabled && hasMoveKey && store.speed > 0) {
          moving = true;
          sim.path = [];
          sim.targetObj = null;
          sim.action = null;
          sim.aiCooldown = 6;
          const cosA = Math.cos(camState.angle);
          const sinA = Math.sin(camState.angle);
          const wx = ix * cosA + iz * sinA;
          const wz = -ix * sinA + iz * cosA;
          if (canStandAt(blocked, sim.x + wx * speed * dt, sim.z)) sim.x += wx * speed * dt;
          if (canStandAt(blocked, sim.x, sim.z + wz * speed * dt)) sim.z += wz * speed * dt;
          sim.rotY = Math.atan2(wx, wz);
        } else if (sim.path.length > 0 && store.speed > 0) {
          moving = true;
          const tgt = sim.path[0];
          const dx = tgt.x - sim.x;
          const dz = tgt.z - sim.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= speed * dt) {
            sim.x = tgt.x;
            sim.z = tgt.z;
            sim.path.shift();
            if (sim.path.length === 0 && sim.targetObj) {
              triggerFurnitureInteraction(sim, sim.targetObj);
            }
          } else {
            sim.x += (dx / dist) * speed * dt;
            sim.z += (dz / dist) * speed * dt;
            sim.rotY = Math.atan2(dx, dz);
          }
        }
        movingMap[sim.id] = moving;

        if (sim.waveTimer > 0) {
          sim.parts.leftLeg.rotation.x *= 0.8;
          sim.parts.rightLeg.rotation.x *= 0.8;
          sim.parts.leftArm.rotation.x *= 0.8;
          sim.parts.rightArm.rotation.x = -2.1 + Math.sin(now * 0.015) * 0.35;
          sim.group.position.set(sim.x, 0.05, sim.z);
        } else if (moving) {
          sim.walkPhase += dt * 11;
          const swing = Math.sin(sim.walkPhase) * 0.52;
          sim.parts.leftLeg.rotation.x = swing;
          sim.parts.rightLeg.rotation.x = -swing;
          sim.parts.leftArm.rotation.x = -swing * 0.7;
          sim.parts.rightArm.rotation.x = swing * 0.7;
          sim.group.position.set(sim.x, 0.05 + Math.abs(Math.sin(sim.walkPhase)) * 0.04, sim.z);
        } else {
          sim.parts.leftLeg.rotation.x *= 0.8;
          sim.parts.rightLeg.rotation.x *= 0.8;
          sim.parts.leftArm.rotation.x *= 0.8;
          sim.parts.rightArm.rotation.x *= 0.8;
          sim.group.position.set(sim.x, 0.05, sim.z);
        }

        sim.group.rotation.y = sim.rotY;
        sim.hitBox.position.set(sim.x, 0.75, sim.z);

        const isActive = sim.id === activeId;
        const bobScale = isActive ? 1.08 : 0.78;
        sim.parts.plumbob.scale.set(0.72 * bobScale, 1.38 * bobScale, 0.72 * bobScale);
        sim.parts.plumbob.rotation.y = now * 0.0025 + (isActive ? 0 : 1.2);
        sim.parts.plumbob.position.y = 1.72 + Math.sin(now * 0.003 + (isActive ? 0 : 2)) * 0.06;
      }

      // Friendly social interaction when Alex and Maya pass near each other.
      if (store.speed > 0) {
        socialCooldown = Math.max(0, socialCooldown - dt);
        const alex = residents.alex;
        const maya = residents.maya;
        const dist = Math.hypot(alex.x - maya.x, alex.z - maya.z);
        if (
          socialCooldown <= 0 &&
          dist < 2.25 &&
          !alex.action &&
          !maya.action &&
          alex.waveTimer <= 0 &&
          maya.waveTimer <= 0
        ) {
          socialCooldown = 18;
          alex.path = [];
          maya.path = [];
          alex.targetObj = null;
          maya.targetObj = null;
          alex.waveTimer = 2.4;
          maya.waveTimer = 2.4;
          alex.rotY = Math.atan2(maya.x - alex.x, maya.z - alex.z);
          maya.rotY = Math.atan2(alex.x - maya.x, alex.z - maya.z);

          const [alexLine, mayaLine] = SOCIAL_GREETINGS[socialIndex % SOCIAL_GREETINGS.length];
          socialIndex += 1;

          const latest = useGameStore.getState();
          latest.setThought(alexLine, 'alex');
          latest.setThought(mayaLine, 'maya');
          latest.syncCharacterHud('alex', {
            needs: { ...latest.characters.alex.needs, fun: Math.min(100, latest.characters.alex.needs.fun + 8) },
          });
          latest.syncCharacterHud('maya', {
            needs: { ...latest.characters.maya.needs, fun: Math.min(100, latest.characters.maya.needs.fun + 8) },
          });
          latest.addLog({
            kind: 'social',
            characterId: 'alex',
            source: 'chat',
            text: `Alex → Maya: “${alexLine}” (+8 Fun)`,
          });
          latest.addLog({
            kind: 'social',
            characterId: 'maya',
            source: 'chat',
            text: `Maya → Alex: “${mayaLine}” (+8 Fun)`,
          });
          playTone(680, 0.08, latest.muted);
        }
      }

      if (markerAlpha > 0) {
        markerAlpha = Math.max(0, markerAlpha - dt * 1.4);
        (marker.material as THREE.MeshBasicMaterial).opacity = markerAlpha;
      }

      const focusSim = residents[activeId];
      if (activeId !== prevActiveId) {
        camState.panX = 0;
        camState.panZ = 0;
        prevActiveId = activeId;
      }
      const targetYaw = Math.PI * 0.25 + store.cameraYawDelta;
      camState.angle += (targetYaw - camState.angle) * Math.min(1, dt * 7);
      const targetLookX = focusSim.x + camState.panX;
      const targetLookZ = focusSim.z + camState.panZ;
      const followRate = isPanning ? 14 : 5;
      camState.lookX += (targetLookX - camState.lookX) * Math.min(1, dt * followRate);
      camState.lookZ += (targetLookZ - camState.lookZ) * Math.min(1, dt * followRate);
      camera.position.set(
        camState.lookX + Math.sin(camState.angle) * camState.dist * 0.72,
        camState.dist * 0.78,
        camState.lookZ + Math.cos(camState.angle) * camState.dist * 0.72
      );
      camera.lookAt(camState.lookX, 0.4, camState.lookZ);

      // Autonomous idle AI loop for each resident.
      for (const sim of residentList) {
        if (
          store.aiEnabled &&
          store.speed > 0 &&
          !movingMap[sim.id] &&
          !sim.action &&
          !sim.targetObj &&
          sim.waveTimer <= 0 &&
          !sim.aiInFlight
        ) {
          sim.aiCooldown -= dt;
          if (sim.aiCooldown <= 0) {
            sim.aiInFlight = true;
            sim.aiCooldown = 9;
            void requestAiDecision({
              characterId: sim.id,
              day: store.day,
              timeMinutes: store.timeMinutes,
              needs: { ...store.characters[sim.id].needs },
            })
              .then((res) => {
                const latest = useGameStore.getState();
                if (!latest.aiEnabled) return;
                latest.setThought(res.say, sim.id);
                latest.addLog({
                  kind: 'think',
                  characterId: sim.id,
                  source: res.source,
                  actionId: res.actionId,
                  text: res.say,
                });
                if (res.compressed) {
                  latest.addLog({
                    kind: 'memory',
                    characterId: sim.id,
                    source: 'sqlite',
                    text: 'Compressed old messages into short-term memory, updated personality, and archived overflow to long-term SQL.',
                  });
                }
                const obj = FURNITURE_CATALOG.find((item) => item.id === res.actionId);
                if (obj && sim.path.length === 0 && !sim.action && sim.waveTimer <= 0) {
                  navigateToFurniture(sim, obj, sim.id === latest.activeCharacterId);
                }
              })
              .finally(() => {
                sim.aiInFlight = false;
              });
          }
        }
      }

      hudTimer += dt;
      if (hudTimer > 0.2 && store.speed > 0) {
        const sDt = hudTimer * store.speed;
        hudTimer = 0;
        let nextTime = store.timeMinutes + sDt * 8;
        let nextDay = store.day;
        if (nextTime >= 1440) {
          nextTime -= 1440;
          nextDay += 1;
        }
        store.syncClock({ day: nextDay, timeMinutes: nextTime });

        for (const sim of residentList) {
          const needs: Needs = { ...store.characters[sim.id].needs };
          for (const k of Object.keys(needs) as Array<keyof Needs>) {
            needs[k] = Math.max(0, needs[k] - sDt * 0.45);
          }
          if (sim.action && sim.action.obj.duration) {
            sim.action.t += sDt;
            const effect = sim.action.obj.effect;
            if (effect) {
              for (const [k, v] of Object.entries(effect) as Array<[keyof Needs, number]>) {
                needs[k] = Math.min(100, needs[k] + (v / sim.action.obj.duration) * sDt);
              }
            }
            if (sim.action.t >= sim.action.obj.duration) sim.action = null;
          }
          store.syncCharacterHud(sim.id, {
            needs,
            statusText:
              sim.waveTimer > 0
                ? 'Chatting with friend...'
                : sim.action?.obj.statusText ??
                  (store.aiEnabled ? 'AI Mode — autonomous' : 'Manual Mode — click or use WASD'),
          });
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('auxclick', onAuxClick);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('resize', onResize);
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  return <main ref={mountRef} className="relative flex-1 w-full overflow-hidden bg-slate-900" />;
}

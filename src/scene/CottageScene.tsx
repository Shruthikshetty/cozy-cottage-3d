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
import { FURNITURE_CATALOG, OUTFITS, type FurnitureItem } from '../data/furnitureCatalog.ts';
import { findPath, canStandAt } from '../game/pathfinding.ts';
import { playTone } from '../game/audio.ts';
import { requestAiDecision } from '../game/aiClient.ts';
import { useGameStore, type Needs } from '../store/useGameStore.ts';
import {
  buildCharacterMesh,
  createFloorTexture,
} from './builders.ts';
import {
  FURNITURE_MODELS,
  PROP_MODELS,
  loadNormalizedModel,
  type ModelSpec,
} from './assetLoader.ts';

interface SimState {
  x: number;
  z: number;
  rotY: number;
  path: WorldPoint[];
  targetObj: FurnitureItem | null;
  action: { obj: FurnitureItem; t: number } | null;
  walkPhase: number;
}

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

    const { group: simGroup, parts } = buildCharacterMesh(OUTFITS[0]);
    scene.add(simGroup);

    const spawn = tileToWorld(8, 8);
    const sim: SimState = { x: spawn.x, z: spawn.z, rotY: 0, path: [], targetObj: null, action: null, walkPhase: 0 };
    const keys = { up: false, down: false, left: false, right: false };
    const camState = { angle: Math.PI * 0.25, dist: 15.2, lookX: spawn.x, lookZ: spawn.z };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (useGameStore.getState().aiEnabled) {
        renderer.domElement.style.cursor = 'default';
        return;
      }
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      const fHits = raycaster.intersectObjects(clickableFurn);
      renderer.domElement.style.cursor = fHits.length > 0 ? 'pointer' : 'default';
    };

    const onPointerDown = (e: PointerEvent) => {
      if (useGameStore.getState().aiEnabled) return;
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);

      const fHits = raycaster.intersectObjects(clickableFurn);
      if (fHits.length > 0) {
        const obj = fHits[0].object.userData.obj as FurnitureItem;
        const cur = worldToTile(sim.x, sim.z);
        sim.path = findPath(blocked, cur.c, cur.r, obj.interactSpot.col, obj.interactSpot.row);
        sim.targetObj = obj;
        const spot = tileToWorld(obj.interactSpot.col, obj.interactSpot.row);
        marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = 0.9;
        playTone(540, 0.08, useGameStore.getState().muted);
        return;
      }

      const flHits = raycaster.intersectObjects(clickableFloors);
      if (flHits.length > 0) {
        const { col, row } = flHits[0].object.userData as { col: number; row: number };
        const cur = worldToTile(sim.x, sim.z);
        sim.path = findPath(blocked, cur.c, cur.r, col, row);
        sim.targetObj = null;
        sim.action = null;
        const spot = tileToWorld(col, row);
        marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = 0.85;
        playTone(460, 0.06, useGameStore.getState().muted);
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
    let aiCooldown = 0.2;
    let prevAiEnabled = useGameStore.getState().aiEnabled;
    let aiInFlight = false;
    let rafId = 0;

    const triggerFurnitureInteraction = (obj: FurnitureItem) => {
      const store = useGameStore.getState();
      if (obj.id === 'wardrobe') {
        store.cycleOutfit();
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

    const navigateToFurniture = (obj: FurnitureItem) => {
      const cur = worldToTile(sim.x, sim.z);
      const spot = tileToWorld(obj.interactSpot.col, obj.interactSpot.row);
      marker.position.set(spot.x, 0.06, spot.z);
      markerAlpha = 0.85;
      if (cur.c === obj.interactSpot.col && cur.r === obj.interactSpot.row) {
        sim.path = [];
        triggerFurnitureInteraction(obj);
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
      const outfit = OUTFITS[store.outfitIdx];
      parts.shirtMat.color.setHex(outfit.shirt);
      parts.pantsMat.color.setHex(outfit.pants);
      parts.hairMat.color.setHex(outfit.hair);
      parts.skinMat.color.setHex(outfit.skin);

      // Consume queued actions coming from chat or AI.
      if (store.pendingActionId) {
        const actionId = store.consumeQueuedAction();
        const found = FURNITURE_CATALOG.find((item) => item.id === actionId);
        if (found) {
          sim.action = null;
          navigateToFurniture(found);
          aiCooldown = 6;
        }
      }

      let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let iz = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      const speed = 3.8 * (store.speed === 2 ? 1.35 : 1);
      let moving = false;

      if (!store.aiEnabled && (ix || iz) && store.speed > 0) {
        moving = true;
        sim.path = [];
        sim.targetObj = null;
        sim.action = null;
        aiCooldown = 6;
        const len = Math.hypot(ix, iz);
        ix /= len;
        iz /= len;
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
            triggerFurnitureInteraction(sim.targetObj);
          }
        } else {
          sim.x += (dx / dist) * speed * dt;
          sim.z += (dz / dist) * speed * dt;
          sim.rotY = Math.atan2(dx, dz);
        }
      }

      if (moving) {
        sim.walkPhase += dt * 11;
        const swing = Math.sin(sim.walkPhase) * 0.52;
        parts.leftLeg.rotation.x = swing;
        parts.rightLeg.rotation.x = -swing;
        parts.leftArm.rotation.x = -swing * 0.7;
        parts.rightArm.rotation.x = swing * 0.7;
        simGroup.position.set(sim.x, 0.05 + Math.abs(Math.sin(sim.walkPhase)) * 0.04, sim.z);
      } else {
        parts.leftLeg.rotation.x *= 0.8;
        parts.rightLeg.rotation.x *= 0.8;
        parts.leftArm.rotation.x *= 0.8;
        parts.rightArm.rotation.x *= 0.8;
        simGroup.position.set(sim.x, 0.05, sim.z);
      }
      simGroup.rotation.y = sim.rotY;
      parts.plumbob.rotation.y = now * 0.0025;
      parts.plumbob.position.y = 1.72 + Math.sin(now * 0.003) * 0.06;

      if (markerAlpha > 0) {
        markerAlpha = Math.max(0, markerAlpha - dt * 1.4);
        (marker.material as THREE.MeshBasicMaterial).opacity = markerAlpha;
      }

      const targetYaw = Math.PI * 0.25 + store.cameraYawDelta;
      camState.angle += (targetYaw - camState.angle) * Math.min(1, dt * 7);
      camState.lookX += (sim.x - camState.lookX) * Math.min(1, dt * 5);
      camState.lookZ += (sim.z - camState.lookZ) * Math.min(1, dt * 5);
      camera.position.set(
        camState.lookX + Math.sin(camState.angle) * camState.dist * 0.72,
        camState.dist * 0.78,
        camState.lookZ + Math.cos(camState.angle) * camState.dist * 0.72
      );
      camera.lookAt(camState.lookX, 0.4, camState.lookZ);

      // Lightweight idle AI trigger (runs only when auto-AI is enabled and Alex is idle).
      if (store.aiEnabled && !prevAiEnabled) {
        aiCooldown = 0.1;
      }
      prevAiEnabled = store.aiEnabled;

      if (store.aiEnabled && store.speed > 0 && !moving && !sim.action && !sim.targetObj && !aiInFlight) {
        aiCooldown -= dt;
        if (aiCooldown <= 0) {
          aiInFlight = true;
          aiCooldown = 8;
          void requestAiDecision({
            characterId: 'alex',
            day: store.day,
            timeMinutes: store.timeMinutes,
            needs: { ...store.needs },
          })
            .then((res) => {
              const latest = useGameStore.getState();
              if (!latest.aiEnabled) return;
              latest.setThought(res.say);
              latest.addLog({
                kind: 'think',
                source: res.source,
                actionId: res.actionId,
                text: res.say,
              });
              if (res.compressed) {
                latest.addLog({
                  kind: 'memory',
                  source: 'sqlite',
                  text: 'Compressed old messages into short-term memory, updated personality, and archived overflow to long-term SQL.',
                });
              }
              const obj = FURNITURE_CATALOG.find((item) => item.id === res.actionId);
              if (obj && sim.path.length === 0 && !sim.action) {
                navigateToFurniture(obj);
              }
            })
            .finally(() => {
              aiInFlight = false;
            });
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
        const needs: Needs = { ...store.needs };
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
        store.syncHud({
          day: nextDay,
          timeMinutes: nextTime,
          needs,
          statusText:
            sim.action?.obj.statusText ??
            (store.aiEnabled ? 'AI Mode — autonomous' : 'Manual Mode — click or use WASD'),
        });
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

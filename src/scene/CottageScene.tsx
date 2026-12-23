import { useEffect, useRef } from 'react';
import * as THREE from 'three';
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
  buildFurnitureMesh,
  buildTreeMesh,
  buildCharacterMesh,
  createFloorTexture,
  type LampUserData,
} from './builders.ts';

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
      3: new THREE.MeshStandardMaterial({ map: createFloorTexture('bath'), roughness: 0.35 }),
      4: new THREE.MeshStandardMaterial({ map: createFloorTexture('stone'), roughness: 0.85 }),
    };
    const grassLight = new THREE.MeshStandardMaterial({ color: 0x79be79, roughness: 0.92 });
    const grassDark = new THREE.MeshStandardMaterial({ color: 0x6cb16e, roughness: 0.92 });
    const wallSideMat = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.82 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.85 });

    const clickableFloors: THREE.Mesh[] = [];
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
          tile.userData = { col: c, row: r };
          scene.add(tile);
          clickableFloors.push(tile);
        }
      }
    }

    const livingRug = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.02, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x4f75a8, roughness: 0.95 })
    );
    livingRug.position.set(-5.5, 0.06, 0.45);
    livingRug.receiveShadow = true;
    scene.add(livingRug);

    const bedRug = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.02, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xe8a586, roughness: 0.95 })
    );
    bedRug.position.set(-3.2, 0.06, -3.5);
    bedRug.receiveShadow = true;
    scene.add(bedRug);

    const mailbox = new THREE.Group();
    const mbPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.65, 0.1), new THREE.MeshStandardMaterial({ color: 0x7c4a26 }));
    mbPost.position.y = 0.32;
    mbPost.castShadow = true;
    const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.42), new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4 }));
    mbBox.position.y = 0.72;
    mbBox.castShadow = true;
    const mbFlag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    mbFlag.position.set(0.16, 0.78, 0.06);
    mailbox.add(mbPost, mbBox, mbFlag);
    mailbox.position.set(-2.6, 0.02, 5.9);
    scene.add(mailbox);

    for (const [fx, fz, col] of [[-7.2, 4.1, 0xf472b6], [-6.6, 5.3, 0xfacc15], [7.8, 4.2, 0xf472b6]] as const) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.9 }));
      bush.position.set(fx, 0.18, fz);
      bush.castShadow = true;
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
      flower.position.set(fx, 0.34, fz);
      scene.add(bush, flower);
    }

    const clickableFurn: THREE.Mesh[] = [];
    let lampOn = true;
    let lampGroup: THREE.Group | null = null;
    for (const obj of FURNITURE_CATALOG) {
      const cx = (obj.col + obj.w / 2) - HALF_C;
      const cz = (obj.row + obj.h / 2) - HALF_R;
      const furnGroup = buildFurnitureMesh(obj);
      furnGroup.position.set(cx, 0.05, cz);
      furnGroup.userData = { ...furnGroup.userData, obj };
      if (obj.id === 'lamp') lampGroup = furnGroup;
      scene.add(furnGroup);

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
      const tree = buildTreeMesh(0.92 + (i % 3) * 0.12);
      tree.position.set(p.x, 0.02, p.z);
      scene.add(tree);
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
      } else if (obj.id === 'lamp' && lampGroup) {
        lampOn = !lampOn;
        const ld = lampGroup.userData as LampUserData;
        if (ld.lampLight) ld.lampLight.intensity = lampOn ? 1.2 : 0;
        if (ld.lampShade) ld.lampShade.emissiveIntensity = lampOn ? 0.75 : 0.05;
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
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  return <main ref={mountRef} className="relative flex-1 w-full overflow-hidden bg-slate-900" />;
}

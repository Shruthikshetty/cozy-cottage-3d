import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTER_LIST } from '../../shared/characters.ts';
import { MINUTES_PER_DAY } from '../../shared/constants.ts';
import type { CharacterId, Needs } from '../../shared/domain.ts';
import {
  AI_IDLE_COOLDOWN_SEC,
  AI_INTERRUPT_COOLDOWN_SEC,
  AI_RESUME_ALEX_COOLDOWN_SEC,
  AI_RESUME_MAYA_COOLDOWN_SEC,
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
  COMPRESSION_LOG_TEXT,
  ENVIRONMENT_INTENSITY,
  FOG_FAR,
  FOG_NEAR,
  HUD_SYNC_INTERVAL_SEC,
  MARKER_CLICK_FLOOR_ALPHA,
  MARKER_CLICK_FURN_ALPHA,
  MARKER_FADE_RATE,
  MAX_DT_SEC,
  NEED_DECAY_PER_SIM_SEC,
  RESIDENT_MOVE_SPEED,
  SCENE_COLORS,
  SOCIAL_COOLDOWN_INIT_SEC,
  SOCIAL_COOLDOWN_REPEAT_SEC,
  SOCIAL_FUN_BONUS,
  SOCIAL_GREETINGS,
  SOCIAL_INTERACT_DIST,
  SOCIAL_WAVE_DURATION_SEC,
  SPEED_MULTIPLIER_2X,
  TIME_MINUTES_PER_SIM_SEC,
} from '../constants/index.ts';
import { FURNITURE_CATALOG, type FurnitureItem } from '../data/furnitureCatalog.ts';
import { createHouseGrid, tileToWorld, worldToTile } from '../data/houseLayout.ts';
import { requestAiDecision } from '../game/aiClient.ts';
import { playTone } from '../game/audio.ts';
import { canStandAt, findPath } from '../game/pathfinding.ts';
import {
  animateResident,
  applyResidentOutfit,
  spawnResident,
  type ResidentSim,
} from '../game/residentController.ts';
import { useGameStore } from '../store/useGameStore.ts';
import { buildWorld } from './buildWorld.ts';
import { createCameraController } from './cameraController.ts';
import { createInputController } from './inputController.ts';

export default function CottageScene() {
  const mountRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let disposed = false;

    const { grid, blocked } = createHouseGrid(FURNITURE_CATALOG);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SCENE_COLORS.background);
    scene.fog = new THREE.Fog(SCENE_COLORS.fog, FOG_NEAR, FOG_FAR);

    const camera = new THREE.PerspectiveCamera(
      CAMERA_FOV,
      el.clientWidth / Math.max(1, el.clientHeight),
      CAMERA_NEAR,
      CAMERA_FAR
    );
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

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = ENVIRONMENT_INTENSITY;

    const world = buildWorld(scene, grid, () => disposed);
    let markerAlpha = 0;

    const residents = {} as Record<CharacterId, ResidentSim>;
    const residentList: ResidentSim[] = [];
    for (const meta of CHARACTER_LIST) {
      const sim = spawnResident(scene, meta.id);
      residents[meta.id] = sim;
      residentList.push(sim);
    }

    const triggerFurnitureInteraction = (sim: ResidentSim, obj: FurnitureItem) => {
      const store = useGameStore.getState();
      if (obj.id === 'wardrobe') {
        store.cycleOutfit(sim.id);
      } else if (obj.id === 'lamp') {
        world.lamp.toggle();
      } else if (obj.duration) {
        sim.action = { obj, t: 0 };
      }
      sim.targetObj = null;
    };

    const navigateToFurniture = (sim: ResidentSim, obj: FurnitureItem, showMarker = true) => {
      const cur = worldToTile(sim.x, sim.z);
      if (showMarker) {
        const spot = tileToWorld(obj.interactSpot.col, obj.interactSpot.row);
        world.marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = MARKER_CLICK_FLOOR_ALPHA;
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

    const initialFocus = residents[CHARACTER_LIST[0].id];
    const cameraController = createCameraController(initialFocus.x, initialFocus.z);

    const input = createInputController({
      domElement: renderer.domElement,
      camera,
      cameraController,
      characterHitBoxes: residentList.map((r) => r.hitBox),
      clickableFurn: world.clickableFurn,
      clickableFloors: world.clickableFloors,
      isAiEnabled: () => useGameStore.getState().aiEnabled,
      onSelectCharacter: (clickedId) => {
        const store = useGameStore.getState();
        store.setActiveCharacter(clickedId);
        playTone(620, 0.06, store.muted);
      },
      onClickFurniture: (obj) => {
        const store = useGameStore.getState();
        const activeSim = residents[store.activeCharacterId];
        const cur = worldToTile(activeSim.x, activeSim.z);
        activeSim.path = findPath(blocked, cur.c, cur.r, obj.interactSpot.col, obj.interactSpot.row);
        activeSim.targetObj = obj;
        activeSim.action = null;
        activeSim.waveTimer = 0;
        const spot = tileToWorld(obj.interactSpot.col, obj.interactSpot.row);
        world.marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = MARKER_CLICK_FURN_ALPHA;
        playTone(540, 0.08, store.muted);
      },
      onClickFloor: (col, row) => {
        const store = useGameStore.getState();
        const activeSim = residents[store.activeCharacterId];
        const cur = worldToTile(activeSim.x, activeSim.z);
        activeSim.path = findPath(blocked, cur.c, cur.r, col, row);
        activeSim.targetObj = null;
        activeSim.action = null;
        activeSim.waveTimer = 0;
        const spot = tileToWorld(col, row);
        world.marker.position.set(spot.x, 0.06, spot.z);
        markerAlpha = MARKER_CLICK_FLOOR_ALPHA;
        playTone(460, 0.06, store.muted);
      },
    });

    const onResize = () => {
      const w = el.clientWidth;
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    onResize();

    let last = performance.now();
    let hudTimer = 0;
    let socialCooldown = SOCIAL_COOLDOWN_INIT_SEC;
    let socialIndex = 0;
    let prevAiEnabled = useGameStore.getState().aiEnabled;
    let prevActiveId = useGameStore.getState().activeCharacterId;
    let rafId = 0;

    const animate = (now: number) => {
      const dt = Math.min(MAX_DT_SEC, (now - last) / 1000);
      last = now;
      const store = useGameStore.getState();
      const activeId = store.activeCharacterId;
      const speed = RESIDENT_MOVE_SPEED * (store.speed === 2 ? SPEED_MULTIPLIER_2X : 1);

      if (store.aiEnabled && !prevAiEnabled) {
        residents.alex.aiCooldown = AI_RESUME_ALEX_COOLDOWN_SEC;
        residents.maya.aiCooldown = AI_RESUME_MAYA_COOLDOWN_SEC;
      }
      prevAiEnabled = store.aiEnabled;

      let ix = (input.keys.right ? 1 : 0) - (input.keys.left ? 1 : 0);
      let iz = (input.keys.down ? 1 : 0) - (input.keys.up ? 1 : 0);
      const hasMoveKey = Boolean(ix || iz);
      if (hasMoveKey) {
        const len = Math.hypot(ix, iz);
        ix /= len;
        iz /= len;
      }

      const movingMap = {} as Record<CharacterId, boolean>;

      for (const sim of residentList) {
        const charState = store.characters[sim.id];
        applyResidentOutfit(sim, charState.outfitIdx);

        if (charState.pendingActionId) {
          const actionId = store.consumeQueuedAction(sim.id);
          const found = FURNITURE_CATALOG.find((item) => item.id === actionId);
          if (found) {
            sim.action = null;
            sim.waveTimer = 0;
            navigateToFurniture(sim, found, sim.id === activeId);
            sim.aiCooldown = AI_INTERRUPT_COOLDOWN_SEC;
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
          sim.aiCooldown = AI_INTERRUPT_COOLDOWN_SEC;
          const cosA = Math.cos(cameraController.angle);
          const sinA = Math.sin(cameraController.angle);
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
        animateResident(sim, moving, sim.id === activeId, dt, now);
      }

      if (store.speed > 0 && residents.alex && residents.maya) {
        socialCooldown = Math.max(0, socialCooldown - dt);
        const alex = residents.alex;
        const maya = residents.maya;
        const dist = Math.hypot(alex.x - maya.x, alex.z - maya.z);
        if (
          socialCooldown <= 0 &&
          dist < SOCIAL_INTERACT_DIST &&
          !alex.action &&
          !maya.action &&
          alex.waveTimer <= 0 &&
          maya.waveTimer <= 0
        ) {
          socialCooldown = SOCIAL_COOLDOWN_REPEAT_SEC;
          alex.path = [];
          maya.path = [];
          alex.targetObj = null;
          maya.targetObj = null;
          alex.waveTimer = SOCIAL_WAVE_DURATION_SEC;
          maya.waveTimer = SOCIAL_WAVE_DURATION_SEC;
          alex.rotY = Math.atan2(maya.x - alex.x, maya.z - alex.z);
          maya.rotY = Math.atan2(alex.x - maya.x, alex.z - maya.z);

          const [alexLine, mayaLine] = SOCIAL_GREETINGS[socialIndex % SOCIAL_GREETINGS.length];
          socialIndex += 1;

          const latest = useGameStore.getState();
          latest.setThought(alexLine, 'alex');
          latest.setThought(mayaLine, 'maya');
          latest.syncCharacterHud('alex', {
            needs: {
              ...latest.characters.alex.needs,
              fun: Math.min(100, latest.characters.alex.needs.fun + SOCIAL_FUN_BONUS),
            },
          });
          latest.syncCharacterHud('maya', {
            needs: {
              ...latest.characters.maya.needs,
              fun: Math.min(100, latest.characters.maya.needs.fun + SOCIAL_FUN_BONUS),
            },
          });
          latest.addLog({
            kind: 'social',
            characterId: 'alex',
            source: 'chat',
            text: `Alex → Maya: “${alexLine}” (+${SOCIAL_FUN_BONUS} Fun)`,
          });
          latest.addLog({
            kind: 'social',
            characterId: 'maya',
            source: 'chat',
            text: `Maya → Alex: “${mayaLine}” (+${SOCIAL_FUN_BONUS} Fun)`,
          });
          playTone(680, 0.08, latest.muted);
        }
      }

      if (markerAlpha > 0) {
        markerAlpha = Math.max(0, markerAlpha - dt * MARKER_FADE_RATE);
        (world.marker.material as THREE.MeshBasicMaterial).opacity = markerAlpha;
      }

      const focusSim = residents[activeId];
      if (activeId !== prevActiveId) {
        cameraController.resetPan();
        prevActiveId = activeId;
      }
      cameraController.update(
        camera,
        focusSim.x,
        focusSim.z,
        store.cameraYawDelta,
        dt,
        input.isPanning()
      );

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
            sim.aiCooldown = AI_IDLE_COOLDOWN_SEC;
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
                    text: COMPRESSION_LOG_TEXT,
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
      if (hudTimer > HUD_SYNC_INTERVAL_SEC && store.speed > 0) {
        const sDt = hudTimer * store.speed;
        hudTimer = 0;
        let nextTime = store.timeMinutes + sDt * TIME_MINUTES_PER_SIM_SEC;
        let nextDay = store.day;
        if (nextTime >= MINUTES_PER_DAY) {
          nextTime -= MINUTES_PER_DAY;
          nextDay += 1;
        }
        store.syncClock({ day: nextDay, timeMinutes: nextTime });

        for (const sim of residentList) {
          const needs: Needs = { ...store.characters[sim.id].needs };
          for (const k of Object.keys(needs) as Array<keyof Needs>) {
            needs[k] = Math.max(0, needs[k] - sDt * NEED_DECAY_PER_SIM_SEC);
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
      input.dispose();
      window.removeEventListener('resize', onResize);
      world.dispose();
      for (const sim of residentList) {
        (sim.hitBox.geometry as THREE.BufferGeometry).dispose();
        (sim.hitBox.material as THREE.Material).dispose();
      }
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  return <main ref={mountRef} className="relative flex-1 w-full overflow-hidden bg-slate-900" />;
}

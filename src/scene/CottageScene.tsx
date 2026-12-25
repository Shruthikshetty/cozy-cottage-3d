import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTER_LIST } from '../../shared/characters.ts';
import {
  CONVO_BREAK_ENERGY_THRESHOLD,
  CONVO_BREAK_HUNGER_THRESHOLD,
  CONVO_BREAK_HYGIENE_THRESHOLD,
  MINUTES_PER_DAY,
} from '../../shared/constants.ts';
import type { ActionId, CharacterId, Needs } from '../../shared/domain.ts';
import {
  AI_IDLE_COOLDOWN_SEC,
  AI_INTERRUPT_COOLDOWN_SEC,
  AI_RESUME_ALEX_COOLDOWN_SEC,
  AI_RESUME_MAYA_COOLDOWN_SEC,
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
  COMPRESSION_LOG_TEXT,
  ENERGY_DECAY_PER_SIM_SEC,
  ENVIRONMENT_INTENSITY,
  FOG_FAR,
  FOG_NEAR,
  HUD_SYNC_INTERVAL_SEC,
  MARKER_CLICK_FLOOR_ALPHA,
  MARKER_CLICK_FURN_ALPHA,
  MARKER_FADE_RATE,
  MAX_DT_SEC,
  NEED_DECAY_PER_SIM_SEC,
  PASS_OUT_ENERGY_RECOVERY_PER_SIM_SEC,
  PASS_OUT_RECOVERY_ENERGY,
  RESIDENT_MOVE_SPEED,
  SICK_ENERGY_DRAIN_PER_SIM_SEC,
  SICK_HYGIENE_THRESHOLD,
  SICK_RECOVERY_HYGIENE_THRESHOLD,
  SCENE_COLORS,
  SOCIAL_COOLDOWN_INIT_SEC,
  SOCIAL_COOLDOWN_REPEAT_SEC,
  SOCIAL_FUN_BONUS,
  SOCIAL_GATHER_TIMEOUT_SEC,
  SOCIAL_INTERACT_DIST,
  SOCIAL_LINE_DISPLAY_SEC,
  SOCIAL_WAVE_DURATION_SEC,
  SPEED_MULTIPLIER_2X,
  TIME_MINUTES_PER_SIM_SEC,
} from '../constants/index.ts';
import { FURNITURE_CATALOG, type FurnitureItem } from '../data/furnitureCatalog.ts';
import { createHouseGrid, tileToWorld, worldToTile } from '../data/houseLayout.ts';
import {
  fetchMemorySnapshot,
  requestAiDecision,
  requestResidentConversation,
} from '../game/aiClient.ts';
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

/**
 * Mounts the Three.js cottage scene and runs the main loop for residents,
 * camera, input handling, AI decisions, social chats, and needs decay.
 */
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
      CAMERA_FAR,
    );
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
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

    const resolveOwnBed = (id: CharacterId, actionId: string): string => {
      if (id === 'maya' && actionId === 'bed') return 'bed_maya';
      if (id === 'alex' && actionId === 'bed_maya') return 'bed';
      return actionId;
    };

    const getOccupant = (objId: string, requesterId: CharacterId): ResidentSim | undefined => {
      if (objId === 'wardrobe' || objId === 'lamp') return undefined;
      return residentList.find(
        (r) => r.id !== requesterId && (r.action?.obj.id === objId || r.targetObj?.id === objId),
      );
    };

    const triggerFurnitureInteraction = (sim: ResidentSim, obj: FurnitureItem) => {
      const store = useGameStore.getState();
      if (obj.id === 'wardrobe') {
        store.cycleOutfit(sim.id);
      } else if (obj.id === 'lamp') {
        world.lamp.toggle();
      } else if (obj.duration) {
        const occupant = getOccupant(obj.id, sim.id);
        if (occupant) {
          store.setThought(`${occupant.name} is using the ${obj.name.toLowerCase()}!`, sim.id);
          sim.targetObj = null;
          return;
        }
        sim.action = { obj, t: 0 };
      }
      sim.targetObj = null;
    };

    const navigateToFurniture = (sim: ResidentSim, obj: FurnitureItem, showMarker = true) => {
      const occupant = getOccupant(obj.id, sim.id);
      if (occupant) {
        useGameStore
          .getState()
          .setThought(`${occupant.name} is using the ${obj.name.toLowerCase()}...`, sim.id);
        return;
      }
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
        if (activeSim.isPassedOut) return;
        const occupant = getOccupant(obj.id, activeSim.id);
        if (occupant) {
          store.setThought(
            `${occupant.name} is using the ${obj.name.toLowerCase()}!`,
            activeSim.id,
          );
          playTone(280, 0.08, store.muted);
          return;
        }
        const cur = worldToTile(activeSim.x, activeSim.z);
        activeSim.path = findPath(
          blocked,
          cur.c,
          cur.r,
          obj.interactSpot.col,
          obj.interactSpot.row,
        );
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
        if (activeSim.isPassedOut) return;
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
    let socialSpeakerIdx = 0;
    let socialInFlight = false;
    let socialGathering = false;
    let socialGatherTimer = 0;
    let convoQueue: Array<{ speakerId: CharacterId; line: string }> = [];
    let convoLineTimer = 0;
    let prevAiEnabled = useGameStore.getState().aiEnabled;
    let prevActiveId = useGameStore.getState().activeCharacterId;
    let rafId = 0;

    void fetchMemorySnapshot('alex')
      .then((snap) => {
        if (!disposed && snap.relationships && snap.relationships.length > 0) {
          useGameStore.getState().setRelationships(snap.relationships);
        }
      })
      .catch(() => {
        // Server may be offline; default relationships stay in store.
      });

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

        if (charState.pendingActionId && !sim.isPassedOut) {
          const actionId = store.consumeQueuedAction(sim.id);
          const resolvedId = actionId ? resolveOwnBed(sim.id, actionId) : actionId;
          const found = FURNITURE_CATALOG.find((item) => item.id === resolvedId);
          if (found) {
            sim.action = null;
            sim.waveTimer = 0;
            navigateToFurniture(sim, found, sim.id === activeId);
            sim.aiCooldown = AI_INTERRUPT_COOLDOWN_SEC;
          }
        }

        let moving = false;
        if (sim.isPassedOut) {
          moving = false;
        } else if (sim.waveTimer > 0 && store.speed > 0) {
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

      // Soft personal-space separation so residents never stand inside each other.
      if (residents.alex && residents.maya) {
        const a = residents.alex;
        const b = residents.maya;
        const aSeatedOrSleeping =
          a.action?.obj.id === 'bed' ||
          a.action?.obj.id === 'bed_maya' ||
          a.action?.obj.id === 'sofa' ||
          a.action?.obj.id === 'bench' ||
          a.action?.obj.id === 'bathtub';
        const bSeatedOrSleeping =
          b.action?.obj.id === 'bed' ||
          b.action?.obj.id === 'bed_maya' ||
          b.action?.obj.id === 'sofa' ||
          b.action?.obj.id === 'bench' ||
          b.action?.obj.id === 'bathtub';
        if (!aSeatedOrSleeping && !bSeatedOrSleeping) {
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz);
          const minSep = 0.72;
          if (dist < minSep) {
            const nx = dist > 0.001 ? dx / dist : 1;
            const nz = dist > 0.001 ? dz / dist : 0;
            const push = (minSep - dist) * 0.5;
            if (canStandAt(blocked, a.x - nx * push, a.z - nz * push)) {
              a.x -= nx * push;
              a.z -= nz * push;
            }
            if (canStandAt(blocked, b.x + nx * push, b.z + nz * push)) {
              b.x += nx * push;
              b.z += nz * push;
            }
          }
        }
      }

      if (store.speed > 0 && residents.alex && residents.maya) {
        const alex = residents.alex;
        const maya = residents.maya;

        if (convoQueue.length > 0) {
          convoLineTimer -= dt;
          if (convoLineTimer <= 0) {
            const nextLine = convoQueue.shift()!;
            convoLineTimer = SOCIAL_LINE_DISPLAY_SEC;
            const speaker = residents[nextLine.speakerId];
            const listenerId: CharacterId = nextLine.speakerId === 'alex' ? 'maya' : 'alex';
            const listener = residents[listenerId];
            speaker.waveTimer = Math.max(speaker.waveTimer, SOCIAL_LINE_DISPLAY_SEC);
            listener.waveTimer = Math.max(listener.waveTimer, SOCIAL_LINE_DISPLAY_SEC * 0.5);
            speaker.rotY = Math.atan2(listener.x - speaker.x, listener.z - speaker.z);
            listener.rotY = Math.atan2(speaker.x - listener.x, speaker.z - listener.z);
            useGameStore.getState().setThought(nextLine.line, nextLine.speakerId);
            playTone(
              nextLine.speakerId === 'alex' ? 620 : 720,
              0.06,
              useGameStore.getState().muted,
            );
          }
        } else if (!socialInFlight) {
          socialCooldown = Math.max(0, socialCooldown - dt);
          const dist = Math.hypot(alex.x - maya.x, alex.z - maya.z);
          const alexBusyInBedOrBath =
            alex.action?.obj.id === 'bed' ||
            alex.action?.obj.id === 'bed_maya' ||
            alex.action?.obj.id === 'bathtub';
          const mayaBusyInBedOrBath =
            maya.action?.obj.id === 'bed' ||
            maya.action?.obj.id === 'bed_maya' ||
            maya.action?.obj.id === 'bathtub';

          const alexNeeds = store.characters.alex.needs;
          const mayaNeeds = store.characters.maya.needs;
          const hasUrgentNeed =
            alex.isPassedOut ||
            maya.isPassedOut ||
            alex.isSick ||
            maya.isSick ||
            alexNeeds.hunger < CONVO_BREAK_HUNGER_THRESHOLD ||
            alexNeeds.energy < CONVO_BREAK_ENERGY_THRESHOLD ||
            alexNeeds.hygiene < CONVO_BREAK_HYGIENE_THRESHOLD ||
            mayaNeeds.hunger < CONVO_BREAK_HUNGER_THRESHOLD ||
            mayaNeeds.energy < CONVO_BREAK_ENERGY_THRESHOLD ||
            mayaNeeds.hygiene < CONVO_BREAK_HYGIENE_THRESHOLD;

          if (
            socialCooldown <= 0 &&
            !alexBusyInBedOrBath &&
            !mayaBusyInBedOrBath &&
            !hasUrgentNeed
          ) {
            if (dist <= SOCIAL_INTERACT_DIST) {
              socialGathering = false;
              socialGatherTimer = 0;
              socialCooldown = SOCIAL_COOLDOWN_REPEAT_SEC;
              socialInFlight = true;

              alex.path = [];
              maya.path = [];
              alex.targetObj = null;
              maya.targetObj = null;
              alex.action = null;
              maya.action = null;
              alex.waveTimer = SOCIAL_WAVE_DURATION_SEC;
              maya.waveTimer = SOCIAL_WAVE_DURATION_SEC;
              alex.aiCooldown = AI_INTERRUPT_COOLDOWN_SEC + 6;
              maya.aiCooldown = AI_INTERRUPT_COOLDOWN_SEC + 6;
              alex.rotY = Math.atan2(maya.x - alex.x, maya.z - alex.z);
              maya.rotY = Math.atan2(alex.x - maya.x, alex.z - maya.z);

              const speakerId: CharacterId = socialSpeakerIdx % 2 === 0 ? 'alex' : 'maya';
              const listenerId: CharacterId = speakerId === 'alex' ? 'maya' : 'alex';
              socialSpeakerIdx += 1;

              const latestStart = useGameStore.getState();
              latestStart.setThought(`Talking to ${residents[listenerId].name}...`, speakerId);
              latestStart.setThought(`Listening to ${residents[speakerId].name}...`, listenerId);
              latestStart.addLog({
                kind: 'social',
                characterId: speakerId,
                source: 'live',
                text: `${residents[speakerId].name} started chatting with ${residents[listenerId].name}…`,
              });

              void requestResidentConversation({
                speakerId,
                listenerId,
                day: latestStart.day,
                timeMinutes: latestStart.timeMinutes,
                speakerNeeds: { ...latestStart.characters[speakerId].needs },
                listenerNeeds: { ...latestStart.characters[listenerId].needs },
              })
                .then((res) => {
                  if (disposed) return;
                  const latest = useGameStore.getState();
                  const rels = Array.isArray(res.relationships) ? res.relationships : [];
                  const resLines = Array.isArray(res.lines) ? res.lines : [];
                  const resDeltas = Array.isArray(res.deltas) ? res.deltas : [];

                  if (rels.length > 0) {
                    latest.setRelationships(rels);
                  }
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

                  for (const lineItem of resLines) {
                    const otherId: CharacterId = lineItem.speakerId === 'alex' ? 'maya' : 'alex';
                    latest.addLog({
                      kind: 'social',
                      characterId: lineItem.speakerId,
                      source: lineItem.model ?? lineItem.source,
                      text: `${residents[lineItem.speakerId].name} → ${residents[otherId].name}: “${lineItem.line}”`,
                    });
                  }

                  for (const d of resDeltas) {
                    const updated = rels.find((r) => r.fromId === d.fromId && r.toId === d.toId);
                    const deltaStr =
                      d.affinityDelta >= 0 ? `+${d.affinityDelta}` : `${d.affinityDelta}`;
                    const scoreStr = updated
                      ? `${updated.affinity >= 0 ? '+' : ''}${updated.affinity}`
                      : '';
                    latest.addLog({
                      kind: 'memory',
                      characterId: d.fromId,
                      source: 'dynamic',
                      text: `${residents[d.fromId].name} → ${residents[d.toId].name}: “${d.label}” (${deltaStr}${scoreStr ? ` → ${scoreStr}` : ''})${d.feeling ? ` · ${d.feeling}` : ''}`,
                    });
                  }

                  if (res.endedReason && res.endedReason !== 'hard_cap' && res.endedDetail) {
                    latest.addLog({
                      kind: 'memory',
                      characterId: speakerId,
                      source: res.endedReason,
                      text: `Chat ended early: ${res.endedDetail}`,
                    });
                  }

                  convoQueue = resLines.map((l) => ({ speakerId: l.speakerId, line: l.line }));
                  convoLineTimer = 0;
                  playTone(680, 0.08, latest.muted);
                })
                .catch((err) => {
                  console.warn('[scene] Resident conversation failed:', err);
                })
                .finally(() => {
                  socialInFlight = false;
                });
            } else if (!socialGathering) {
              // Walk the speaker toward the listener so they actually meet up to chat.
              socialGathering = true;
              socialGatherTimer = SOCIAL_GATHER_TIMEOUT_SEC;
              const walker = socialSpeakerIdx % 2 === 0 ? alex : maya;
              const target = walker === alex ? maya : alex;
              const fromTile = worldToTile(walker.x, walker.z);
              const toTile = worldToTile(target.x, target.z);
              const gatherPath = findPath(blocked, fromTile.c, fromTile.r, toTile.c, toTile.r);
              if (gatherPath.length > 0) {
                walker.action = null;
                walker.targetObj = null;
                walker.path = gatherPath;
                walker.aiCooldown = SOCIAL_GATHER_TIMEOUT_SEC + 2;
                useGameStore
                  .getState()
                  .setThought(`Going to chat with ${target.name}...`, walker.id);
              } else {
                socialGathering = false;
                socialCooldown = 6;
              }
            } else {
              socialGatherTimer -= dt;
              if (socialGatherTimer <= 0) {
                socialGathering = false;
                socialCooldown = 8;
              }
            }
          }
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
        input.isPanning(),
      );

      for (const sim of residentList) {
        if (
          store.aiEnabled &&
          store.speed > 0 &&
          !sim.isPassedOut &&
          !movingMap[sim.id] &&
          !sim.action &&
          !sim.targetObj &&
          sim.waveTimer <= 0 &&
          !sim.aiInFlight &&
          !socialInFlight &&
          convoQueue.length === 0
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
                const actionId: ActionId = sim.isSick
                  ? latest.characters[sim.id].needs.energy < 55
                    ? 'bed'
                    : 'bathtub'
                  : res.actionId;
                const thought = sim.isSick
                  ? actionId === 'bed'
                    ? 'Feeling unwell — going to rest.'
                    : 'Feeling unwell — going to take a bath.'
                  : res.say;
                latest.setThought(thought, sim.id);
                latest.addLog({
                  kind: 'think',
                  characterId: sim.id,
                  source: sim.isSick ? 'needs' : res.source,
                  actionId,
                  text: thought,
                });
                if (res.compressed) {
                  latest.addLog({
                    kind: 'memory',
                    characterId: sim.id,
                    source: 'sqlite',
                    text: COMPRESSION_LOG_TEXT,
                  });
                }
                const resolvedActionId = resolveOwnBed(sim.id, actionId);
                const obj = FURNITURE_CATALOG.find((item) => item.id === resolvedActionId);
                if (
                  obj &&
                  !sim.isPassedOut &&
                  sim.path.length === 0 &&
                  !sim.action &&
                  sim.waveTimer <= 0
                ) {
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
            const rate =
              k === 'energy'
                ? ENERGY_DECAY_PER_SIM_SEC + (sim.isSick ? SICK_ENERGY_DRAIN_PER_SIM_SEC : 0)
                : NEED_DECAY_PER_SIM_SEC;
            needs[k] = Math.max(0, needs[k] - sDt * rate);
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
          if (!sim.isSick && needs.hygiene <= SICK_HYGIENE_THRESHOLD) {
            sim.isSick = true;
            store.setThought('Feeling sick — a bath should help.', sim.id);
            store.addLog({
              kind: 'think',
              characterId: sim.id,
              source: 'needs',
              text: `${sim.name} got sick from poor hygiene and is losing energy faster.`,
            });
          } else if (sim.isSick && needs.hygiene >= SICK_RECOVERY_HYGIENE_THRESHOLD) {
            sim.isSick = false;
            store.setThought('Feeling better after a bath.', sim.id);
            store.addLog({
              kind: 'think',
              characterId: sim.id,
              source: 'needs',
              text: `${sim.name} recovered after getting clean.`,
            });
          }
          if (!sim.isPassedOut && needs.energy <= 0) {
            sim.isPassedOut = true;
            sim.action = null;
            sim.path = [];
            sim.targetObj = null;
            sim.waveTimer = 0;
            store.setThought('Passed out from exhaustion — resting...', sim.id);
            store.addLog({
              kind: 'think',
              characterId: sim.id,
              source: 'needs',
              text: `${sim.name} passed out from exhaustion and will rest until they recover some energy.`,
            });
          } else if (sim.isPassedOut) {
            needs.energy = Math.min(
              PASS_OUT_RECOVERY_ENERGY,
              needs.energy + PASS_OUT_ENERGY_RECOVERY_PER_SIM_SEC * sDt,
            );
            if (needs.energy >= PASS_OUT_RECOVERY_ENERGY) {
              sim.isPassedOut = false;
              store.setThought('Waking up after passing out.', sim.id);
              store.addLog({
                kind: 'think',
                characterId: sim.id,
                source: 'needs',
                text: `${sim.name} woke up after recovering some energy.`,
              });
            }
          }
          store.syncCharacterHud(sim.id, {
            needs,
            isSick: sim.isSick,
            statusText: sim.isPassedOut
              ? 'Passed out — recovering energy...'
              : sim.isSick
                ? 'Sick — take a bath'
                : sim.waveTimer > 0
                  ? 'Chatting with friend...'
                  : (sim.action?.obj.statusText ??
                    (store.aiEnabled ? 'AI Mode — autonomous' : 'Manual Mode — click or use WASD')),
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

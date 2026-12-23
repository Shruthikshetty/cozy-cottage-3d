import * as THREE from 'three';
import type { CharacterId } from '../../shared/domain.ts';
import type { FurnitureItem } from '../data/furnitureCatalog.ts';
import type { CameraController } from './cameraController.ts';

export interface MovementKeys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface InputControllerOptions {
  domElement: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  cameraController: CameraController;
  characterHitBoxes: THREE.Mesh[];
  clickableFurn: THREE.Mesh[];
  clickableFloors: THREE.Mesh[];
  isAiEnabled: () => boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onClickFurniture: (obj: FurnitureItem) => void;
  onClickFloor: (col: number, row: number) => void;
}

export interface InputController {
  keys: MovementKeys;
  isPanning: () => boolean;
  dispose: () => void;
}

export function createInputController(options: InputControllerOptions): InputController {
  const {
    domElement,
    camera,
    cameraController,
    characterHitBoxes,
    clickableFurn,
    clickableFloors,
    isAiEnabled,
    onSelectCharacter,
    onClickFurniture,
    onClickFloor,
  } = options;

  const keys: MovementKeys = { up: false, down: false, left: false, right: false };
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let panning = false;
  let panLastX = 0;
  let panLastY = 0;

  const updatePointer = (e: PointerEvent) => {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (panning) {
      const dx = e.clientX - panLastX;
      const dy = e.clientY - panLastY;
      panLastX = e.clientX;
      panLastY = e.clientY;
      cameraController.panByPixels(dx, dy);
      domElement.style.cursor = 'grabbing';
      return;
    }

    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.intersectObjects(characterHitBoxes).length > 0) {
      domElement.style.cursor = 'pointer';
      return;
    }
    if (isAiEnabled()) {
      domElement.style.cursor = 'default';
      return;
    }
    const fHits = raycaster.intersectObjects(clickableFurn);
    domElement.style.cursor = fHits.length > 0 ? 'pointer' : 'default';
  };

  const onPointerUp = (e: PointerEvent) => {
    if (panning && (e.button === 1 || e.buttons === 0)) {
      panning = false;
      if (domElement.hasPointerCapture(e.pointerId)) {
        domElement.releasePointerCapture(e.pointerId);
      }
      domElement.style.cursor = 'default';
    }
  };

  const onAuxClick = (e: MouseEvent) => {
    if (e.button === 1) e.preventDefault();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      panning = true;
      panLastX = e.clientX;
      panLastY = e.clientY;
      domElement.setPointerCapture(e.pointerId);
      domElement.style.cursor = 'grabbing';
      return;
    }

    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    const cHits = raycaster.intersectObjects(characterHitBoxes);
    if (cHits.length > 0) {
      onSelectCharacter(cHits[0].object.userData.characterId as CharacterId);
      return;
    }

    if (isAiEnabled()) return;

    const fHits = raycaster.intersectObjects(clickableFurn);
    if (fHits.length > 0) {
      onClickFurniture(fHits[0].object.userData.obj as FurnitureItem);
      return;
    }

    const flHits = raycaster.intersectObjects(clickableFloors);
    if (flHits.length > 0) {
      const { col, row } = flHits[0].object.userData as { col: number; row: number };
      onClickFloor(col, row);
    }
  };

  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') keys.up = down;
    if (k === 's' || k === 'arrowdown') keys.down = down;
    if (k === 'a' || k === 'arrowleft') keys.left = down;
    if (k === 'd' || k === 'arrowright') keys.right = down;
  };

  const kd = onKey(true);
  const ku = onKey(false);

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('auxclick', onAuxClick);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);

  return {
    keys,
    isPanning: () => panning,
    dispose() {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('auxclick', onAuxClick);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    },
  };
}

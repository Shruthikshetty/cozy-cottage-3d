import type * as THREE from 'three';
import {
  CAMERA_BASE_ANGLE,
  CAMERA_DEFAULT_DIST,
  CAMERA_DIST_XZ_FACTOR,
  CAMERA_DIST_Y_FACTOR,
  CAMERA_FOLLOW_LERP_RATE,
  CAMERA_LOOK_Y,
  CAMERA_PAN_FOLLOW_LERP_RATE,
  CAMERA_PAN_LIMIT,
  CAMERA_PAN_SPEED_FACTOR,
  CAMERA_YAW_LERP_RATE,
} from '../constants/game.ts';

export interface CameraController {
  readonly angle: number;
  panByPixels: (dx: number, dy: number) => void;
  resetPan: () => void;
  update: (
    camera: THREE.PerspectiveCamera,
    focusX: number,
    focusZ: number,
    yawDelta: number,
    dt: number,
    isPanning: boolean,
  ) => void;
}

export function createCameraController(initialX: number, initialZ: number): CameraController {
  let angle = CAMERA_BASE_ANGLE;
  const dist = CAMERA_DEFAULT_DIST;
  let lookX = initialX;
  let lookZ = initialZ;
  let panX = 0;
  let panZ = 0;

  return {
    get angle() {
      return angle;
    },
    panByPixels(dx, dy) {
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const panSpeed = dist * CAMERA_PAN_SPEED_FACTOR;
      panX = Math.max(
        -CAMERA_PAN_LIMIT,
        Math.min(CAMERA_PAN_LIMIT, panX + (-dx * cosA - dy * sinA) * panSpeed),
      );
      panZ = Math.max(
        -CAMERA_PAN_LIMIT,
        Math.min(CAMERA_PAN_LIMIT, panZ + (dx * sinA - dy * cosA) * panSpeed),
      );
    },
    resetPan() {
      panX = 0;
      panZ = 0;
    },
    update(camera, focusX, focusZ, yawDelta, dt, isPanning) {
      const targetYaw = CAMERA_BASE_ANGLE + yawDelta;
      angle += (targetYaw - angle) * Math.min(1, dt * CAMERA_YAW_LERP_RATE);
      const followRate = isPanning ? CAMERA_PAN_FOLLOW_LERP_RATE : CAMERA_FOLLOW_LERP_RATE;
      lookX += (focusX + panX - lookX) * Math.min(1, dt * followRate);
      lookZ += (focusZ + panZ - lookZ) * Math.min(1, dt * followRate);
      camera.position.set(
        lookX + Math.sin(angle) * dist * CAMERA_DIST_XZ_FACTOR,
        dist * CAMERA_DIST_Y_FACTOR,
        lookZ + Math.cos(angle) * dist * CAMERA_DIST_XZ_FACTOR,
      );
      camera.lookAt(lookX, CAMERA_LOOK_Y, lookZ);
    },
  };
}

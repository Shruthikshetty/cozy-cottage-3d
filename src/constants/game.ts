export const MAX_DT_SEC = 0.05;
export const HUD_SYNC_INTERVAL_SEC = 0.2;
export const MAX_LOG_ENTRIES = 80;

export const RESIDENT_MOVE_SPEED = 3.8;
export const SPEED_MULTIPLIER_2X = 1.35;
export const TIME_MINUTES_PER_SIM_SEC = 8;
export const NEED_DECAY_PER_SIM_SEC = 0.45;
export const ENERGY_DECAY_PER_SIM_SEC = 0.18;
export const SICK_ENERGY_DRAIN_PER_SIM_SEC = 0.09;
export const SICK_HYGIENE_THRESHOLD = 15;
export const SICK_RECOVERY_HYGIENE_THRESHOLD = 45;
export const PASS_OUT_RECOVERY_ENERGY = 25;
export const PASS_OUT_ENERGY_RECOVERY_PER_SIM_SEC = 0.7;
export const PATH_COLLISION_RADIUS = 0.28;

export const AI_IDLE_COOLDOWN_SEC = 9;
export const AI_INTERRUPT_COOLDOWN_SEC = 6;
export const AI_RESUME_ALEX_COOLDOWN_SEC = 0.1;
export const AI_RESUME_MAYA_COOLDOWN_SEC = 2.0;

export const SOCIAL_COOLDOWN_INIT_SEC = 4.0;
export const SOCIAL_COOLDOWN_REPEAT_SEC = 22.0;
export const SOCIAL_INTERACT_DIST = 3.2;
export const SOCIAL_GATHER_TIMEOUT_SEC = 10.0;
export const SOCIAL_WAVE_DURATION_SEC = 2.6;
export const SOCIAL_LINE_DISPLAY_SEC = 3.2;
export const SOCIAL_FUN_BONUS = 10;

export const SOCIAL_GREETINGS: ReadonlyArray<readonly [string, string]> = [
  ['Hey Maya! Nice day in the cottage.', 'Hey Alex! So cozy in here!'],
  ['Want to watch a show later?', 'Ooh yes, save me a spot on the sofa!'],
  ['Have you tried cooking something new?', 'Thinking of making dinner soon!'],
  ['Hope you are having a great day!', 'Better now that we caught up!'],
];

export const CAMERA_FOV = 40;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 100;
export const CAMERA_BASE_ANGLE = Math.PI * 0.25;
export const CAMERA_DEFAULT_DIST = 15.2;
export const CAMERA_DIST_XZ_FACTOR = 0.72;
export const CAMERA_DIST_Y_FACTOR = 0.78;
export const CAMERA_LOOK_Y = 0.4;
export const CAMERA_PAN_LIMIT = 14;
export const CAMERA_PAN_SPEED_FACTOR = 0.0014;
export const CAMERA_YAW_LERP_RATE = 7;
export const CAMERA_FOLLOW_LERP_RATE = 5;
export const CAMERA_PAN_FOLLOW_LERP_RATE = 14;
export const CAMERA_ROTATE_STEP = Math.PI / 4;

export const MARKER_FADE_RATE = 1.4;
export const MARKER_CLICK_FLOOR_ALPHA = 0.85;
export const MARKER_CLICK_FURN_ALPHA = 0.9;

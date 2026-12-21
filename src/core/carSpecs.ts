import type {
  CameraPresetConfig,
  CameraPresetId,
  CarDimensions,
  EnvironmentMode,
  ShowroomState,
  UnderglowMode,
} from '../types/showroom';

/**
 * Real-world proportioned Nissan Skyline GT-R (R34) specifications (meters).
 * Coordinate convention across the 3D scene:
 *   +Z = Front of vehicle
 *   -Z = Rear of vehicle
 *   +X = Car's Left side (driver side in front view right)
 *   -X = Car's Right side
 *   +Y = Up (ground plane strictly at y = 0)
 */
export const R34_SPECS: CarDimensions = {
  length: 4.6,
  width: 1.84,
  height: 1.36,
  wheelbase: 2.665,
  frontAxleZ: 1.335,
  rearAxleZ: -1.33,
  frontTrackHalf: 0.79,
  rearTrackHalf: 0.80,
  wheelRadius: 0.34,
  wheelWidthFront: 0.255,
  wheelWidthRear: 0.285,
  groundClearance: 0.125,
  bodyBaseY: 0.135,
};

export const STEERING_MIN_DEG = -32;
export const STEERING_MAX_DEG = 32;

export const DEFAULT_SHOWROOM_STATE: ShowroomState = {
  cameraPreset: 'hero',
  environmentMode: 'day',
  headlightsOn: true,
  underglowMode: 'low',
  steeringAngle: 14,
  wheelSpinSpeed: 0,
  autoOrbit: false,
  engineAudioEnabled: false,
  throttleLevel: 0,
  hudCollapsed: false,
  activeTab: 'cameras',
};

export const CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'hero',
    label: 'Hero 3/4',
    position: [5.55, 1.52, 5.25],
    target: [-0.68, 0.58, 0.05],
    fov: 38,
  },
  {
    id: 'front',
    label: 'Frente',
    position: [0.0, 0.88, 5.15],
    target: [0, 0.56, 0.45],
    fov: 34,
  },
  {
    id: 'rear',
    label: 'Traseira',
    position: [0.0, 1.05, -5.2],
    target: [0, 0.66, -0.35],
    fov: 35,
  },
  {
    id: 'sideLeft',
    label: 'Lateral Esq.',
    position: [5.95, 0.96, 0.05],
    target: [0, 0.62, 0.0],
    fov: 30,
  },
  {
    id: 'sideRight',
    label: 'Lateral Dir.',
    position: [-5.95, 0.96, 0.05],
    target: [0, 0.62, 0.0],
    fov: 30,
  },
  {
    id: 'top',
    label: 'Superior',
    position: [0.0, 7.6, 0.6],
    target: [0, 0.4, 0.0],
    fov: 34,
  },
  {
    id: 'wheel',
    label: 'Roda e Freio',
    position: [2.28, 0.52, 2.02],
    target: [0.76, 0.34, 1.335],
    fov: 32,
  },
  {
    id: 'underbody',
    label: 'Chassi e Neon',
    position: [3.2, 0.36, 2.35],
    target: [0, 0.24, 0.0],
    fov: 40,
  },
];

export const ENVIRONMENT_OPTIONS: { id: EnvironmentMode; label: string }[] = [
  { id: 'day', label: 'Pit Dia' },
  { id: 'sunset', label: 'Pôr do Sol' },
  { id: 'night', label: 'Noite' },
];

export const UNDERGLOW_OPTIONS: { id: UnderglowMode; label: string }[] = [
  { id: 'off', label: 'Desligado' },
  { id: 'low', label: 'Suave' },
  { id: 'high', label: 'Intenso' },
];

export const STORAGE_KEY = 'r34_showroom_prefs_v1';

export function clampSteeringDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(STEERING_MIN_DEG, Math.min(STEERING_MAX_DEG, Math.round(deg)));
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function getCameraPreset(id: CameraPresetId): CameraPresetConfig {
  return CAMERA_PRESETS.find((p) => p.id === id) ?? CAMERA_PRESETS[0];
}

export function getWheelCenterY(specs: CarDimensions = R34_SPECS): number {
  // Bottom of tire rests strictly at y = 0.0
  return specs.wheelRadius;
}

export function getWheelPositions(specs: CarDimensions = R34_SPECS) {
  const y = getWheelCenterY(specs);
  return {
    frontLeft: { x: specs.frontTrackHalf, y, z: specs.frontAxleZ, isFront: true, side: 1 as const },
    frontRight: { x: -specs.frontTrackHalf, y, z: specs.frontAxleZ, isFront: true, side: -1 as const },
    rearLeft: { x: specs.rearTrackHalf, y, z: specs.rearAxleZ, isFront: false, side: 1 as const },
    rearRight: { x: -specs.rearTrackHalf, y, z: specs.rearAxleZ, isFront: false, side: -1 as const },
  };
}

export function computeEngineRpm(throttlePercent: number): number {
  const t = clampPercent(throttlePercent) / 100;
  return Math.round(920 + t * 7280);
}

export function computeUnderglowIntensity(mode: UnderglowMode, env: EnvironmentMode): number {
  if (mode === 'off') return 0;
  const base = mode === 'high' ? 1.0 : 0.48;
  const envMult = env === 'night' ? 1.45 : env === 'sunset' ? 1.15 : 0.85;
  return base * envMult;
}

const VALID_PRESETS = new Set<CameraPresetId>(CAMERA_PRESETS.map((p) => p.id));
const VALID_ENVS = new Set<EnvironmentMode>(['day', 'sunset', 'night']);
const VALID_UNDERGLOW = new Set<UnderglowMode>(['off', 'low', 'high']);

export function sanitizePersistedState(raw: unknown): Partial<ShowroomState> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<ShowroomState> = {};

  if (typeof obj.cameraPreset === 'string' && VALID_PRESETS.has(obj.cameraPreset as CameraPresetId)) {
    out.cameraPreset = obj.cameraPreset as CameraPresetId;
  }
  if (typeof obj.environmentMode === 'string' && VALID_ENVS.has(obj.environmentMode as EnvironmentMode)) {
    out.environmentMode = obj.environmentMode as EnvironmentMode;
  }
  if (typeof obj.underglowMode === 'string' && VALID_UNDERGLOW.has(obj.underglowMode as UnderglowMode)) {
    out.underglowMode = obj.underglowMode as UnderglowMode;
  }
  if (typeof obj.headlightsOn === 'boolean') out.headlightsOn = obj.headlightsOn;
  if (typeof obj.steeringAngle === 'number') out.steeringAngle = clampSteeringDeg(obj.steeringAngle);
  if (typeof obj.wheelSpinSpeed === 'number') out.wheelSpinSpeed = clampPercent(obj.wheelSpinSpeed);
  if (typeof obj.autoOrbit === 'boolean') out.autoOrbit = obj.autoOrbit;

  return out;
}

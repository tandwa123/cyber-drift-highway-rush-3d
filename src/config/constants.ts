export const ROAD_WIDTH = 16;
export const LANE_WIDTH = 4;
export const LANE_CENTERS = [-6, -2, 2, 6] as const;

export const CHUNK_LENGTH = 40;
export const CHUNK_COUNT = 10;

export const PLAYER_Z = 0;
export const SPAWN_Z = -340;
export const DESPAWN_Z = 28;

export type QualityPreset = 'low' | 'medium' | 'high';
export type CameraMode = 'chase' | 'hood';
export type SteeringMode = 'two-thumb' | 'swipe' | 'split-edge' | 'gyro';

export const QUALITY_DPR: Record<QualityPreset, number> = {
  low: 1.0,
  medium: 1.5,
  high: 2.0,
};

export const PHYSICS = {
  baseSpeed: 44,
  maxNormalSpeed: 72,
  minBrakeSpeed: 18,
  brakeDecel: 52,
  nitroMultiplier: 1.4,
  acceleration: 16,
  steerSpeed: 22,
  lateralDamping: 14,
  driftSteerBoost: 1.25,
  driftChargeRate: 28,
  nitroDrainRate: 25,
  nitroMinThreshold: 20,
  nearMissPadX: 1.2,
  nearMissPadZ: 3.5,
} as const;

export const POOL_SIZES = {
  traffic: 24,
  coins: 48,
  nitroCells: 8,
  magnets: 4,
  shields: 4,
  ramps: 4,
  skidMarks: 90,
  tireSmoke: 48,
  rainDrops: 140,
  speedLines: 36,
  sparks: 40,
} as const;

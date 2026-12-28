import type { CarId } from '../config/cars';
import type { CameraMode } from '../config/constants';

export type GamePhase =
  | 'MENU'
  | 'GARAGE'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'PAUSED'
  | 'CRASHED'
  | 'STAGE_CLEAR'
  | 'BLITZ_COMPLETE';

export interface InputState {
  steer: number;
  drift: boolean;
  nitro: boolean;
  brake: boolean;
}

export interface RunSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  distanceMeters: number;
  speedKmh: number;
  nitro: number;
  isNitroActive: boolean;
  isDrifting: boolean;
  isBraking: boolean;
  driftCombo: number;
  closeCallCombo: number;
  coinsRun: number;
  totalCoins: number;
  nearMisses: number;
  takedownsRun: number;
  driftMetersRun: number;
  nitroUsesRun: number;
  bossDodgesRun: number;
  zoneName: string;
  zoneId: string;
  cameraMode: CameraMode;
  fps: number;
  isNewBest: boolean;
  magnetRemaining: number;
  megaTurboRemaining: number;
  shieldActive: boolean;
  reviveUsed: boolean;
  coinsDoubled: boolean;
  selectedCarId: CarId;
  activeStageId: number | null;
  stageTargetDist: number;
  stageEarnedStars: number;
  stageRewardCr: number;
  isBlitzMode: boolean;
  blitzTimeRemaining: number;
  blitzBestScore: number;
  isNewBlitzBest: boolean;
  nextLockedCarName: string;
  nextLockedCarGapCr: number;
}

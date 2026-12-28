import { Preferences } from '@capacitor/preferences';
import {
  CARS,
  MAX_UPGRADE_LEVEL,
  createDefaultCustomization,
  type CarCustomization,
  type CarId,
  type CarUpgrades,
  type PaintFinish,
  type SpoilerStyle,
} from '../config/cars';
import type { QualityPreset, SteeringMode, SteeringSensitivity } from '../config/constants';
import type { DailyBoostType } from '../config/dailyRewards';

export interface SavedMissionSlot {
  id: string;
  progress: number;
}

export interface GameSettings {
  sfxVolume: number;
  musicVolume: number;
  steeringMode: SteeringMode;
  steeringSensitivity: SteeringSensitivity;
  haptics: boolean;
}

export interface DailyRewardSave {
  streakDay: number; // 1..7 next claimable day
  lastClaimDate: string; // YYYY-MM-DD
  pendingBoost: DailyBoostType;
}

export interface SaveData {
  saveVersion: number;
  highScore: number;
  blitzBestScore: number;
  ghostSamples: number[]; // flat [timeSec, x, distMeters, ...] max 360 numbers (~2 KB)
  totalCoins: number;
  quality: QualityPreset;
  selectedCarId: CarId;
  unlockedCars: CarId[];
  carUpgrades: Record<CarId, CarUpgrades>;
  carCustomizations: Record<CarId, CarCustomization>;
  missions: SavedMissionSlot[];
  unlockedStage: number; // 1..5
  stageStars: Record<number, number>; // stageId -> 0..3
  daily: DailyRewardSave;
  settings: GameSettings;
  tutorialSeen: boolean;
}

const CURRENT_SAVE_VERSION = 3;
const SAVE_KEY = 'cyberdrift_save_v3';
const LEGACY_V2_KEY = 'cyberdrift_save_v2';
const LEGACY_KEYS = {
  highScore: 'cyberdrift_high_score',
  totalCoins: 'cyberdrift_total_coins',
  quality: 'cyberdrift_quality',
} as const;

const VALID_CAR_IDS = new Set<CarId>(CARS.map((c) => c.id));

function migrateCarId(value: unknown): CarId | null {
  if (typeof value !== 'string') return null;
  if (VALID_CAR_IDS.has(value as CarId)) return value as CarId;
  if (value === 'rhino') return 'titan';
  if (value === 'spectre') return 'phantom';
  if (value === 'apex') return 'nova';
  return null;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Math.floor(value);
  return rounded < min ? min : rounded > max ? max : rounded;
}

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function parseQuality(value: unknown, fallback: QualityPreset): QualityPreset {
  return value === 'low' || value === 'medium' || value === 'high' ? value : fallback;
}

function parseSteeringMode(value: unknown, version: number): SteeringMode {
  // One-time v2 -> v3 migration: upgrade older default 'touch'/'two-thumb' to Free Fire-style 'split-edge'
  if (version < 3 && (value === 'touch' || value === 'two-thumb' || !value)) {
    return 'split-edge';
  }
  if (value === 'split-edge' || value === 'two-thumb' || value === 'swipe' || value === 'gyro') {
    return value;
  }
  return 'split-edge';
}

function parseSensitivity(value: unknown): SteeringSensitivity {
  if (value === 'slow' || value === 'normal' || value === 'fast') return value;
  return 'normal';
}

function parseFinish(value: unknown, fallback: PaintFinish): PaintFinish {
  if (value === 'matte' || value === 'metallic' || value === 'neon') return value;
  return fallback;
}

function parseSpoiler(value: unknown, fallback: SpoilerStyle): SpoilerStyle {
  if (value === 'none' || value === 'sport' || value === 'gt') return value;
  return fallback;
}

function parseDailyBoost(value: unknown): DailyBoostType {
  if (value === 'shield' || value === 'magnet' || value === 'mega_turbo') return value;
  return 'none';
}

export function createDefaultSaveData(): SaveData {
  const carUpgrades = {} as Record<CarId, CarUpgrades>;
  const carCustomizations = {} as Record<CarId, CarCustomization>;

  for (const car of CARS) {
    carUpgrades[car.id] = { speed: 1, drift: 1, shield: 1 };
    carCustomizations[car.id] = createDefaultCustomization(car);
  }

  return {
    saveVersion: CURRENT_SAVE_VERSION,
    highScore: 0,
    blitzBestScore: 0,
    ghostSamples: [],
    totalCoins: 0,
    quality: 'medium',
    selectedCarId: 'viper',
    unlockedCars: ['viper'],
    carUpgrades,
    carCustomizations,
    missions: [],
    unlockedStage: 1,
    stageStars: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    daily: {
      streakDay: 1,
      lastClaimDate: '',
      pendingBoost: 'none',
    },
    settings: {
      sfxVolume: 0.85,
      musicVolume: 0.55,
      steeringMode: 'split-edge',
      steeringSensitivity: 'normal',
      haptics: true,
    },
    tutorialSeen: false,
  };
}

/**
 * Offline save adapter using @capacitor/preferences with localStorage fallback
 * and safe v1/v2 -> v3 migration preserving CR, high scores, cars & missions.
 */
export class StorageService {
  public async load(): Promise<SaveData> {
    const defaults = createDefaultSaveData();

    const rawV3 = await this.getItem(SAVE_KEY);
    if (rawV3) {
      try {
        const parsed = JSON.parse(rawV3) as Record<string, unknown>;
        return this.sanitize(parsed, defaults, typeof parsed.saveVersion === 'number' ? parsed.saveVersion : 3);
      } catch {
        // Fall through to v2 migration
      }
    }

    const rawV2 = await this.getItem(LEGACY_V2_KEY);
    if (rawV2) {
      try {
        const parsed = JSON.parse(rawV2) as Record<string, unknown>;
        const migrated = this.sanitize(parsed, defaults, 2);
        void this.saveAll(migrated);
        return migrated;
      } catch {
        // Fall through to v1 migration
      }
    }

    // Migrate legacy v1 keys if present
    const [legacyHigh, legacyCoins, legacyQuality] = await Promise.all([
      this.getItem(LEGACY_KEYS.highScore),
      this.getItem(LEGACY_KEYS.totalCoins),
      this.getItem(LEGACY_KEYS.quality),
    ]);

    if (legacyHigh !== null) {
      defaults.highScore = clampInt(Number.parseInt(legacyHigh, 10), 0, 1e9, 0);
    }
    if (legacyCoins !== null) {
      defaults.totalCoins = clampInt(Number.parseInt(legacyCoins, 10), 0, 1e9, 0);
    }
    if (legacyQuality !== null) {
      defaults.quality = parseQuality(legacyQuality, 'medium');
    }

    return defaults;
  }

  public async saveAll(data: SaveData): Promise<void> {
    data.saveVersion = CURRENT_SAVE_VERSION;
    const serialized = JSON.stringify(data);
    await this.setItem(SAVE_KEY, serialized);
  }

  private sanitize(
    raw: Record<string, unknown>,
    defaults: SaveData,
    sourceVersion: number
  ): SaveData {
    const unlockedSet = new Set<CarId>(['viper']);
    if (Array.isArray(raw.unlockedCars)) {
      for (const id of raw.unlockedCars) {
        const mapped = migrateCarId(id);
        if (mapped) unlockedSet.add(mapped);
      }
    }

    const rawSel = migrateCarId(raw.selectedCarId);
    const selectedCarId = rawSel && unlockedSet.has(rawSel) ? rawSel : 'viper';

    const carUpgrades = { ...defaults.carUpgrades };
    const carCustomizations = { ...defaults.carCustomizations };
    const rawUpgMap = raw.carUpgrades as Record<string, Record<string, unknown>> | undefined;
    const rawCustMap = raw.carCustomizations as Record<string, Record<string, unknown>> | undefined;
    const rawPaintMap = raw.carPaints as Record<string, unknown> | undefined;
    const rawGlowMap = raw.carUnderglows as Record<string, unknown> | undefined;

    for (const car of CARS) {
      const upg = rawUpgMap?.[car.id];
      if (upg) {
        carUpgrades[car.id] = {
          speed: clampInt(upg.speed, 1, MAX_UPGRADE_LEVEL, 1),
          drift: clampInt(upg.drift ?? upg.handling, 1, MAX_UPGRADE_LEVEL, 1),
          shield: clampInt(upg.shield ?? upg.nitro, 1, MAX_UPGRADE_LEVEL, 1),
        };
      }

      const defCust = createDefaultCustomization(car);
      const cust = rawCustMap?.[car.id];
      if (cust) {
        carCustomizations[car.id] = {
          paintHex: typeof cust.paintHex === 'number' && Number.isFinite(cust.paintHex) ? cust.paintHex : defCust.paintHex,
          finish: parseFinish(cust.finish, defCust.finish),
          spoiler: parseSpoiler(cust.spoiler, defCust.spoiler),
          underglowHex:
            typeof cust.underglowHex === 'number' && Number.isFinite(cust.underglowHex)
              ? cust.underglowHex
              : defCust.underglowHex,
          nitroFlameHex:
            typeof cust.nitroFlameHex === 'number' && Number.isFinite(cust.nitroFlameHex)
              ? cust.nitroFlameHex
              : defCust.nitroFlameHex,
          rimGlowHex:
            typeof cust.rimGlowHex === 'number' && Number.isFinite(cust.rimGlowHex)
              ? cust.rimGlowHex
              : defCust.rimGlowHex,
        };
      } else {
        const legacyPaint = rawPaintMap?.[car.id];
        const legacyGlow = rawGlowMap?.[car.id];
        carCustomizations[car.id] = {
          ...defCust,
          paintHex: typeof legacyPaint === 'number' && Number.isFinite(legacyPaint) ? legacyPaint : defCust.paintHex,
          underglowHex: typeof legacyGlow === 'number' && Number.isFinite(legacyGlow) ? legacyGlow : defCust.underglowHex,
        };
      }
    }

    const missions: SavedMissionSlot[] = [];
    if (Array.isArray(raw.missions)) {
      for (const slot of raw.missions) {
        if (
          slot &&
          typeof (slot as { id?: unknown }).id === 'string' &&
          typeof (slot as { progress?: unknown }).progress === 'number' &&
          Number.isFinite((slot as { progress: number }).progress)
        ) {
          missions.push({
            id: (slot as { id: string }).id,
            progress: Math.max(0, (slot as { progress: number }).progress),
          });
        }
      }
    }

    const stageStars: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const rawStars = raw.stageStars as Record<string, unknown> | undefined;
    if (rawStars) {
      for (let i = 1; i <= 5; i++) {
        stageStars[i] = clampInt(rawStars[String(i)], 0, 3, 0);
      }
    }

    const rawDaily = raw.daily as Record<string, unknown> | undefined;
    const rawSettings = raw.settings as Record<string, unknown> | undefined;

    const ghostSamples: number[] = [];
    if (Array.isArray(raw.ghostSamples)) {
      const len = Math.min(360, Math.floor(raw.ghostSamples.length / 3) * 3);
      for (let i = 0; i < len; i++) {
        const val = raw.ghostSamples[i];
        if (typeof val === 'number' && Number.isFinite(val)) {
          ghostSamples.push(Math.round(val * 100) / 100);
        }
      }
      // Ensure triplet alignment
      ghostSamples.length = Math.floor(ghostSamples.length / 3) * 3;
    }

    return {
      saveVersion: CURRENT_SAVE_VERSION,
      highScore: clampInt(raw.highScore, 0, 1e9, 0),
      blitzBestScore: clampInt(raw.blitzBestScore, 0, 1e9, 0),
      ghostSamples,
      totalCoins: clampInt(raw.totalCoins, 0, 1e9, 0),
      quality: parseQuality(raw.quality, 'medium'),
      selectedCarId,
      unlockedCars: Array.from(unlockedSet),
      carUpgrades,
      carCustomizations,
      missions,
      unlockedStage: clampInt(raw.unlockedStage, 1, 5, 1),
      stageStars,
      daily: {
        streakDay: clampInt(rawDaily?.streakDay, 1, 7, 1),
        lastClaimDate: typeof rawDaily?.lastClaimDate === 'string' ? rawDaily.lastClaimDate : '',
        pendingBoost: parseDailyBoost(rawDaily?.pendingBoost),
      },
      settings: {
        sfxVolume: clampUnit(rawSettings?.sfxVolume, defaults.settings.sfxVolume),
        musicVolume: clampUnit(rawSettings?.musicVolume, defaults.settings.musicVolume),
        steeringMode: parseSteeringMode(rawSettings?.steeringMode, sourceVersion),
        steeringSensitivity: parseSensitivity(rawSettings?.steeringSensitivity),
        haptics:
          typeof rawSettings?.haptics === 'boolean'
            ? rawSettings.haptics
            : defaults.settings.haptics,
      },
      tutorialSeen: typeof raw.tutorialSeen === 'boolean' ? raw.tutorialSeen : false,
    };
  }

  private async getItem(key: string): Promise<string | null> {
    try {
      const result = await Preferences.get({ key });
      if (result.value !== null) return result.value;
    } catch {
      // Fallback to localStorage below
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private async setItem(key: string, value: string): Promise<void> {
    try {
      await Preferences.set({ key, value });
    } catch {
      // Fallback to localStorage below
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota errors
    }
  }
}

import { Preferences } from '@capacitor/preferences';
import {
  CARS,
  MAX_UPGRADE_LEVEL,
  type CarId,
  type CarUpgrades,
} from '../config/cars';
import type { QualityPreset, SteeringMode } from '../config/constants';

export interface SavedMissionSlot {
  id: string;
  progress: number;
}

export interface GameSettings {
  sfxVolume: number;
  musicVolume: number;
  steeringMode: SteeringMode;
  haptics: boolean;
}

export interface SaveData {
  highScore: number;
  totalCoins: number;
  quality: QualityPreset;
  selectedCarId: CarId;
  unlockedCars: CarId[];
  carUpgrades: Record<CarId, CarUpgrades>;
  carPaints: Record<CarId, number>;
  carUnderglows: Record<CarId, number>;
  missions: SavedMissionSlot[];
  settings: GameSettings;
  tutorialSeen: boolean;
}

const SAVE_KEY = 'cyberdrift_save_v2';
const LEGACY_KEYS = {
  highScore: 'cyberdrift_high_score',
  totalCoins: 'cyberdrift_total_coins',
  quality: 'cyberdrift_quality',
} as const;

const VALID_CAR_IDS = new Set<CarId>(CARS.map((c) => c.id));

function isCarId(value: unknown): value is CarId {
  return typeof value === 'string' && VALID_CAR_IDS.has(value as CarId);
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

function parseSteeringMode(value: unknown, fallback: SteeringMode): SteeringMode {
  if (value === 'touch' || value === 'two-thumb') return 'two-thumb';
  if (value === 'swipe' || value === 'split-edge' || value === 'gyro') return value;
  return fallback;
}

export function createDefaultSaveData(): SaveData {
  const carUpgrades = {} as Record<CarId, CarUpgrades>;
  const carPaints = {} as Record<CarId, number>;
  const carUnderglows = {} as Record<CarId, number>;

  for (const car of CARS) {
    carUpgrades[car.id] = { speed: 1, handling: 1, nitro: 1 };
    carPaints[car.id] = car.defaultPaint;
    carUnderglows[car.id] = car.defaultUnderglow;
  }

  return {
    highScore: 0,
    totalCoins: 0,
    quality: 'medium',
    selectedCarId: 'viper',
    unlockedCars: ['viper'],
    carUpgrades,
    carPaints,
    carUnderglows,
    missions: [],
    settings: {
      sfxVolume: 0.85,
      musicVolume: 0.55,
      steeringMode: 'two-thumb',
      haptics: true,
    },
    tutorialSeen: false,
  };
}

/**
 * Offline save adapter using @capacitor/preferences with automatic localStorage fallback.
 */
export class StorageService {
  public async load(): Promise<SaveData> {
    const defaults = createDefaultSaveData();
    const raw = await this.getItem(SAVE_KEY);

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<SaveData>;
        return this.sanitize(parsed, defaults);
      } catch {
        // Fall through to legacy migration / defaults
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
    const serialized = JSON.stringify(data);
    await this.setItem(SAVE_KEY, serialized);
  }

  private sanitize(raw: Partial<SaveData>, defaults: SaveData): SaveData {
    const unlockedSet = new Set<CarId>(['viper']);
    if (Array.isArray(raw.unlockedCars)) {
      for (const id of raw.unlockedCars) {
        if (isCarId(id)) {
          unlockedSet.add(id);
        }
      }
    }

    const selectedCarId =
      isCarId(raw.selectedCarId) && unlockedSet.has(raw.selectedCarId)
        ? raw.selectedCarId
        : 'viper';

    const carUpgrades = { ...defaults.carUpgrades };
    const carPaints = { ...defaults.carPaints };
    const carUnderglows = { ...defaults.carUnderglows };

    for (const car of CARS) {
      const upg = raw.carUpgrades?.[car.id];
      if (upg) {
        carUpgrades[car.id] = {
          speed: clampInt(upg.speed, 1, MAX_UPGRADE_LEVEL, 1),
          handling: clampInt(upg.handling, 1, MAX_UPGRADE_LEVEL, 1),
          nitro: clampInt(upg.nitro, 1, MAX_UPGRADE_LEVEL, 1),
        };
      }
      const paint = raw.carPaints?.[car.id];
      if (typeof paint === 'number' && Number.isFinite(paint)) {
        carPaints[car.id] = paint;
      }
      const glow = raw.carUnderglows?.[car.id];
      if (typeof glow === 'number' && Number.isFinite(glow)) {
        carUnderglows[car.id] = glow;
      }
    }

    const missions: SavedMissionSlot[] = [];
    if (Array.isArray(raw.missions)) {
      for (const slot of raw.missions) {
        if (
          slot &&
          typeof slot.id === 'string' &&
          typeof slot.progress === 'number' &&
          Number.isFinite(slot.progress)
        ) {
          missions.push({ id: slot.id, progress: Math.max(0, slot.progress) });
        }
      }
    }

    return {
      highScore: clampInt(raw.highScore, 0, 1e9, 0),
      totalCoins: clampInt(raw.totalCoins, 0, 1e9, 0),
      quality: parseQuality(raw.quality, 'medium'),
      selectedCarId,
      unlockedCars: Array.from(unlockedSet),
      carUpgrades,
      carPaints,
      carUnderglows,
      missions,
      settings: {
        sfxVolume: clampUnit(raw.settings?.sfxVolume, defaults.settings.sfxVolume),
        musicVolume: clampUnit(raw.settings?.musicVolume, defaults.settings.musicVolume),
        steeringMode: parseSteeringMode(raw.settings?.steeringMode, 'two-thumb'),
        haptics:
          typeof raw.settings?.haptics === 'boolean'
            ? raw.settings.haptics
            : defaults.settings.haptics,
      },
      tutorialSeen: typeof raw.tutorialSeen === 'boolean' ? raw.tutorialSeen : false,
    };
  }

  private async getItem(key: string): Promise<string | null> {
    try {
      const result = await Preferences.get({ key });
      if (result.value !== null) {
        return result.value;
      }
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
      // Ignore storage quota / private mode errors
    }
  }
}

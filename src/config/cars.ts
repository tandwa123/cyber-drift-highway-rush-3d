export type CarId = 'viper' | 'kitsune' | 'titan' | 'phantom' | 'nova';

export type CarStatKey = 'speed' | 'drift' | 'shield';
export type PaintFinish = 'matte' | 'metallic' | 'neon';
export type SpoilerStyle = 'none' | 'sport' | 'gt';

export interface CarUpgrades {
  speed: number;
  drift: number;
  shield: number;
}

export interface CarCustomization {
  paintHex: number;
  finish: PaintFinish;
  spoiler: SpoilerStyle;
  underglowHex: number;
  nitroFlameHex: number;
  rimGlowHex: number;
}

export interface CarDef {
  id: CarId;
  name: string;
  archetype: string;
  price: number;
  unlockStageId?: number;
  baseSpeed: number;
  baseDrift: number;
  baseShield: number;
  defaultPaint: number;
  defaultFinish: PaintFinish;
  defaultSpoiler: SpoilerStyle;
  defaultUnderglow: number;
  defaultNitroFlame: number;
  defaultRimGlow: number;
  silhouetteSvg: string;
}

export const MAX_UPGRADE_LEVEL = 5;

const UPGRADE_COSTS: readonly number[] = [0, 250, 500, 900, 1500];

export const CARS: readonly CarDef[] = [
  {
    id: 'viper',
    name: 'Viper Pulse',
    archetype: 'Sport Coupe',
    price: 0,
    baseSpeed: 64,
    baseDrift: 72,
    baseShield: 60,
    defaultPaint: 0xdc2626,
    defaultFinish: 'metallic',
    defaultSpoiler: 'sport',
    defaultUnderglow: 0x00f0ff,
    defaultNitroFlame: 0x00f0ff,
    defaultRimGlow: 0x00f0ff,
    silhouetteSvg:
      '<svg viewBox="0 0 80 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 20L12 13L27 11L36 6H54L66 12L74 14L75 20H6Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.18"/><circle cx="20" cy="20" r="4.5" fill="#070312" stroke="currentColor" stroke-width="2"/><circle cx="60" cy="20" r="4.5" fill="#070312" stroke="currentColor" stroke-width="2"/></svg>',
  },
  {
    id: 'kitsune',
    name: 'Kitsune GT',
    archetype: 'Widebody Drift',
    price: 1500,
    baseSpeed: 72,
    baseDrift: 92,
    baseShield: 68,
    defaultPaint: 0x2563eb,
    defaultFinish: 'metallic',
    defaultSpoiler: 'gt',
    defaultUnderglow: 0xff2a85,
    defaultNitroFlame: 0xff2a85,
    defaultRimGlow: 0xff2a85,
    silhouetteSvg:
      '<svg viewBox="0 0 80 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 20L11 14L24 12L35 6H53L63 11L72 11L73 6H76V12L75 20H5Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.2"/><path d="M68 6H77" stroke="currentColor" stroke-width="2.2"/><circle cx="20" cy="20" r="4.8" fill="#070312" stroke="currentColor" stroke-width="2"/><circle cx="60" cy="20" r="4.8" fill="#070312" stroke="currentColor" stroke-width="2"/></svg>',
  },
  {
    id: 'titan',
    name: 'Titan Cyber-SUV',
    archetype: 'Heavy Shield Rig',
    price: 3500,
    unlockStageId: 2,
    baseSpeed: 76,
    baseDrift: 66,
    baseShield: 94,
    defaultPaint: 0x1e293b,
    defaultFinish: 'matte',
    defaultSpoiler: 'none',
    defaultUnderglow: 0xf59e0b,
    defaultNitroFlame: 0xffb703,
    defaultRimGlow: 0xffd166,
    silhouetteSvg:
      '<svg viewBox="0 0 80 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 20L9 11L23 9L31 4H66L72 10L74 20H6Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.2"/><rect x="38" y="2" width="16" height="2.2" fill="currentColor"/><circle cx="20" cy="20" r="5.5" fill="#070312" stroke="currentColor" stroke-width="2"/><circle cx="60" cy="20" r="5.5" fill="#070312" stroke="currentColor" stroke-width="2"/></svg>',
  },
  {
    id: 'phantom',
    name: 'Phantom F1',
    archetype: 'Open-Wheel Racer',
    price: 6500,
    unlockStageId: 3,
    baseSpeed: 90,
    baseDrift: 88,
    baseShield: 74,
    defaultPaint: 0x059669,
    defaultFinish: 'neon',
    defaultSpoiler: 'gt',
    defaultUnderglow: 0x00f5d4,
    defaultNitroFlame: 0x00f5d4,
    defaultRimGlow: 0x00f5d4,
    silhouetteSvg:
      '<svg viewBox="0 0 80 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 19L16 15L32 14L40 8L46 8L54 13L72 12L74 7H77V19H4Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.2"/><path d="M3 16H14" stroke="currentColor" stroke-width="2"/><circle cx="19" cy="20" r="5.2" fill="#070312" stroke="currentColor" stroke-width="2.2"/><circle cx="61" cy="20" r="5.6" fill="#070312" stroke="currentColor" stroke-width="2.2"/></svg>',
  },
  {
    id: 'nova',
    name: 'Nova Hypercar',
    archetype: 'Ultimate Neon Wedge',
    price: 11000,
    unlockStageId: 4,
    baseSpeed: 98,
    baseDrift: 95,
    baseShield: 90,
    defaultPaint: 0xa855f7,
    defaultFinish: 'neon',
    defaultSpoiler: 'gt',
    defaultUnderglow: 0x00f0ff,
    defaultNitroFlame: 0xffd166,
    defaultRimGlow: 0xff2a85,
    silhouetteSvg:
      '<svg viewBox="0 0 80 28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 20L15 14L33 8L47 7L57 10L66 12L74 9L76 20H4Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.22"/><path d="M48 7L64 11" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="20" r="4.8" fill="#070312" stroke="currentColor" stroke-width="2"/><circle cx="61" cy="20" r="4.8" fill="#070312" stroke="currentColor" stroke-width="2"/></svg>',
  },
] as const;

export const PAINT_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Crimson', hex: 0xdc2626 },
  { name: 'Obsidian', hex: 0x1e293b },
  { name: 'Cobalt', hex: 0x2563eb },
  { name: 'Titanium', hex: 0xcbd5e1 },
  { name: 'Solar Gold', hex: 0xd97706 },
  { name: 'Emerald', hex: 0x059669 },
  { name: 'Neon Violet', hex: 0xa855f7 },
  { name: 'Cyber Cyan', hex: 0x00b8d9 },
];

export const FINISH_OPTIONS: ReadonlyArray<{ id: PaintFinish; label: string }> = [
  { id: 'matte', label: 'MATTE' },
  { id: 'metallic', label: 'METAL' },
  { id: 'neon', label: 'NEON' },
];

export const SPOILER_OPTIONS: ReadonlyArray<{ id: SpoilerStyle; label: string }> = [
  { id: 'none', label: 'NONE' },
  { id: 'sport', label: 'SPORT' },
  { id: 'gt', label: 'GT WING' },
];

export const UNDERGLOW_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Off', hex: 0x000000 },
  { name: 'Cyber Cyan', hex: 0x00f0ff },
  { name: 'Hot Magenta', hex: 0xff2a85 },
  { name: 'Violet', hex: 0xa855f7 },
  { name: 'Emerald', hex: 0x00f5d4 },
  { name: 'Amber', hex: 0xffb703 },
];

export const NITRO_FLAME_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Cyan', hex: 0x00f0ff },
  { name: 'Magenta', hex: 0xff2a85 },
  { name: 'Gold', hex: 0xffd166 },
  { name: 'Emerald', hex: 0x00f5d4 },
  { name: 'Crimson', hex: 0xff3b5c },
];

export const RIM_GLOW_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Off', hex: 0x000000 },
  { name: 'Cyan', hex: 0x00f0ff },
  { name: 'Magenta', hex: 0xff2a85 },
  { name: 'Gold', hex: 0xffd166 },
  { name: 'Emerald', hex: 0x00f5d4 },
  { name: 'Violet', hex: 0xa855f7 },
];

export function createDefaultCustomization(car: CarDef): CarCustomization {
  return {
    paintHex: car.defaultPaint,
    finish: car.defaultFinish,
    spoiler: car.defaultSpoiler,
    underglowHex: car.defaultUnderglow,
    nitroFlameHex: car.defaultNitroFlame,
    rimGlowHex: car.defaultRimGlow,
  };
}

export function getCarDef(id: CarId): CarDef {
  for (let i = 0; i < CARS.length; i++) {
    const car = CARS[i]!;
    if (car.id === id) return car;
  }
  return CARS[0]!;
}

export function getUpgradeCost(currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL || currentLevel < 1) return 0;
  return UPGRADE_COSTS[currentLevel] ?? 0;
}

export interface EffectiveCarStats {
  speedStat: number;
  driftStat: number;
  shieldStat: number;
  maxSpeedMult: number;
  steerMult: number;
  nitroMult: number;
}

export function getEffectiveCarStats(
  carId: CarId,
  upgrades: CarUpgrades
): EffectiveCarStats {
  const car = getCarDef(carId);
  const speedLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, Math.floor(upgrades.speed)));
  const driftLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, Math.floor(upgrades.drift)));
  const shieldLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, Math.floor(upgrades.shield)));

  const speedStat = Math.min(100, car.baseSpeed + (speedLvl - 1) * 3);
  const driftStat = Math.min(100, car.baseDrift + (driftLvl - 1) * 3);
  const shieldStat = Math.min(100, car.baseShield + (shieldLvl - 1) * 3);

  const maxSpeedMult = 0.94 + ((car.baseSpeed - 60) / 40) * 0.18 + (speedLvl - 1) * 0.03;
  const steerMult = 0.92 + ((car.baseDrift - 65) / 35) * 0.18 + (driftLvl - 1) * 0.035;
  const nitroMult = 0.95 + ((car.baseShield - 60) / 40) * 0.22 + (shieldLvl - 1) * 0.05;

  return {
    speedStat,
    driftStat,
    shieldStat,
    maxSpeedMult,
    steerMult,
    nitroMult,
  };
}

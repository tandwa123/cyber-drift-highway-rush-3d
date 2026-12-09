export type CarId = 'viper' | 'kitsune' | 'titan' | 'spectre' | 'rhino' | 'apex';

export type CarStatKey = 'speed' | 'handling' | 'nitro';

export interface CarUpgrades {
  speed: number;
  handling: number;
  nitro: number;
}

export interface CarDef {
  id: CarId;
  name: string;
  archetype: string;
  price: number;
  baseSpeed: number;
  baseHandling: number;
  baseNitro: number;
  defaultPaint: number;
  defaultUnderglow: number;
}

export const MAX_UPGRADE_LEVEL = 5;

const UPGRADE_COSTS: readonly number[] = [0, 250, 500, 900, 1500];

export const CARS: readonly CarDef[] = [
  {
    id: 'viper',
    name: 'Viper-01 Pulse',
    archetype: 'Starter Sport Coupe',
    price: 0,
    baseSpeed: 60,
    baseHandling: 70,
    baseNitro: 60,
    defaultPaint: 0xc81e2b,
    defaultUnderglow: 0x00f0ff,
  },
  {
    id: 'kitsune',
    name: 'Kitsune Drift GT',
    archetype: 'Widebody Drift Tuner',
    price: 1500,
    baseSpeed: 68,
    baseHandling: 90,
    baseNitro: 72,
    defaultPaint: 0x1d4ed8,
    defaultUnderglow: 0xff2a85,
  },
  {
    id: 'titan',
    name: 'Titan V8 Cyber',
    archetype: 'Heavy Neon Muscle',
    price: 3500,
    baseSpeed: 76,
    baseHandling: 65,
    baseNitro: 82,
    defaultPaint: 0x1e2430,
    defaultUnderglow: 0xf59e0b,
  },
  {
    id: 'spectre',
    name: 'Spectre Blade',
    archetype: 'Low-Slung Interceptor',
    price: 7000,
    baseSpeed: 85,
    baseHandling: 82,
    baseNitro: 80,
    defaultPaint: 0xcbd5e1,
    defaultUnderglow: 0x00f0ff,
  },
  {
    id: 'rhino',
    name: 'Rhino Enforcer',
    archetype: 'Armored Cyber SUV',
    price: 11000,
    baseSpeed: 78,
    baseHandling: 68,
    baseNitro: 95,
    defaultPaint: 0x059669,
    defaultUnderglow: 0x10b981,
  },
  {
    id: 'apex',
    name: 'Apex Hypernova',
    archetype: 'Prototype Hypercar',
    price: 18000,
    baseSpeed: 96,
    baseHandling: 92,
    baseNitro: 95,
    defaultPaint: 0xd97706,
    defaultUnderglow: 0xa855f7,
  },
] as const;

export const PAINT_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Crimson Chrome', hex: 0xc81e2b },
  { name: 'Matte Obsidian', hex: 0x1e2430 },
  { name: 'Cobalt Blue', hex: 0x1d4ed8 },
  { name: 'Titanium Silver', hex: 0xcbd5e1 },
  { name: 'Solar Gold', hex: 0xd97706 },
  { name: 'Emerald Jade', hex: 0x059669 },
];

export const UNDERGLOW_SWATCHES: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Off', hex: 0x000000 },
  { name: 'Cyber Cyan', hex: 0x00f0ff },
  { name: 'Hot Magenta', hex: 0xff2a85 },
  { name: 'Electric Violet', hex: 0xa855f7 },
  { name: 'Emerald', hex: 0x10b981 },
  { name: 'Solar Amber', hex: 0xf59e0b },
];

export function getCarDef(id: CarId): CarDef {
  for (let i = 0; i < CARS.length; i++) {
    const car = CARS[i]!;
    if (car.id === id) {
      return car;
    }
  }
  return CARS[0]!;
}

export function getUpgradeCost(currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL || currentLevel < 1) {
    return 0;
  }
  return UPGRADE_COSTS[currentLevel] ?? 0;
}

export interface EffectiveCarStats {
  speedStat: number;
  handlingStat: number;
  nitroStat: number;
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
  const handlingLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, Math.floor(upgrades.handling)));
  const nitroLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, Math.floor(upgrades.nitro)));

  const speedStat = Math.min(100, car.baseSpeed + (speedLvl - 1) * 3);
  const handlingStat = Math.min(100, car.baseHandling + (handlingLvl - 1) * 3);
  const nitroStat = Math.min(100, car.baseNitro + (nitroLvl - 1) * 3);

  const maxSpeedMult = 0.94 + ((car.baseSpeed - 60) / 40) * 0.16 + (speedLvl - 1) * 0.03;
  const steerMult = 0.92 + ((car.baseHandling - 65) / 35) * 0.18 + (handlingLvl - 1) * 0.035;
  const nitroMult = 0.95 + ((car.baseNitro - 60) / 40) * 0.2 + (nitroLvl - 1) * 0.05;

  return {
    speedStat,
    handlingStat,
    nitroStat,
    maxSpeedMult,
    steerMult,
    nitroMult,
  };
}

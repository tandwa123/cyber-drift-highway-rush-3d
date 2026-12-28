import type { ZoneId } from './zones';

export interface StageStarGoal {
  label: string;
  metric: 'finish' | 'nearMisses' | 'driftMeters' | 'coins' | 'nitroUses' | 'bossDodges';
  target: number;
}

export interface StageDef {
  id: number;
  title: string;
  zoneId: ZoneId;
  zoneStartDist: number;
  targetDist: number;
  clearRewardCr: number;
  starBonusCr: number;
  accentHex: string;
  stars: readonly [StageStarGoal, StageStarGoal, StageStarGoal];
}

export const STAGES: readonly StageDef[] = [
  {
    id: 1,
    title: 'Neon Night City',
    zoneId: 'night_city',
    zoneStartDist: 0,
    targetDist: 650,
    clearRewardCr: 180,
    starBonusCr: 60,
    accentHex: '#00f0ff',
    stars: [
      { label: 'Reach 650m', metric: 'finish', target: 650 },
      { label: '3 Near Misses', metric: 'nearMisses', target: 3 },
      { label: 'Collect 20 CR', metric: 'coins', target: 20 },
    ],
  },
  {
    id: 2,
    title: 'Rainy Cyber Highway',
    zoneId: 'rainy_highway',
    zoneStartDist: 800,
    targetDist: 850,
    clearRewardCr: 260,
    starBonusCr: 80,
    accentHex: '#38bdf8',
    stars: [
      { label: 'Reach 850m', metric: 'finish', target: 850 },
      { label: '5 Near Misses', metric: 'nearMisses', target: 5 },
      { label: 'Drift 120m', metric: 'driftMeters', target: 120 },
    ],
  },
  {
    id: 3,
    title: 'Hyperlight Neon Tunnel',
    zoneId: 'neon_tunnel',
    zoneStartDist: 1600,
    targetDist: 950,
    clearRewardCr: 340,
    starBonusCr: 100,
    accentHex: '#d946ef',
    stars: [
      { label: 'Reach 950m', metric: 'finish', target: 950 },
      { label: '6 Near Misses', metric: 'nearMisses', target: 6 },
      { label: 'Use Nitro 3×', metric: 'nitroUses', target: 3 },
    ],
  },
  {
    id: 4,
    title: 'Sunset Cyber Bridge',
    zoneId: 'sunset_bridge',
    zoneStartDist: 2400,
    targetDist: 1100,
    clearRewardCr: 450,
    starBonusCr: 120,
    accentHex: '#ff9e44',
    stars: [
      { label: 'Reach 1,100m', metric: 'finish', target: 1100 },
      { label: '8 Near Misses', metric: 'nearMisses', target: 8 },
      { label: 'Collect 35 CR', metric: 'coins', target: 35 },
    ],
  },
  {
    id: 5,
    title: 'Boss Interceptor Chase',
    zoneId: 'cyber_boss',
    zoneStartDist: 3200,
    targetDist: 1200,
    clearRewardCr: 650,
    starBonusCr: 160,
    accentHex: '#ff2e55',
    stars: [
      { label: 'Survive 1,200m', metric: 'finish', target: 1200 },
      { label: 'Dodge 2 Lasers', metric: 'bossDodges', target: 2 },
      { label: 'Dodge 4 Lasers', metric: 'bossDodges', target: 4 },
    ],
  },
] as const;

export function getStageDef(id: number): StageDef | undefined {
  for (let i = 0; i < STAGES.length; i++) {
    const s = STAGES[i]!;
    if (s.id === id) return s;
  }
  return undefined;
}

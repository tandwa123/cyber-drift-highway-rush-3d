export type MissionMetric =
  | 'distance'
  | 'coins'
  | 'closeCalls'
  | 'driftMeters'
  | 'nitroUses';

export interface MissionDef {
  id: string;
  title: string;
  metric: MissionMetric;
  target: number;
  rewardCoins: number;
}

export const MISSIONS_POOL: readonly MissionDef[] = [
  {
    id: 'dist_1500',
    title: 'Travel 1,500m',
    metric: 'distance',
    target: 1500,
    rewardCoins: 250,
  },
  {
    id: 'coins_50',
    title: 'Collect 50 Coins',
    metric: 'coins',
    target: 50,
    rewardCoins: 200,
  },
  {
    id: 'close_5',
    title: 'Score 5 Close Calls',
    metric: 'closeCalls',
    target: 5,
    rewardCoins: 300,
  },
  {
    id: 'drift_300',
    title: 'Drift 300m',
    metric: 'driftMeters',
    target: 300,
    rewardCoins: 300,
  },
  {
    id: 'nitro_5',
    title: 'Use Nitro 5 Times',
    metric: 'nitroUses',
    target: 5,
    rewardCoins: 250,
  },
  {
    id: 'dist_3500',
    title: 'Travel 3,500m',
    metric: 'distance',
    target: 3500,
    rewardCoins: 450,
  },
  {
    id: 'coins_120',
    title: 'Collect 120 Coins',
    metric: 'coins',
    target: 120,
    rewardCoins: 400,
  },
  {
    id: 'close_12',
    title: 'Score 12 Close Calls',
    metric: 'closeCalls',
    target: 12,
    rewardCoins: 550,
  },
  {
    id: 'drift_750',
    title: 'Drift 750m',
    metric: 'driftMeters',
    target: 750,
    rewardCoins: 600,
  },
  {
    id: 'nitro_12',
    title: 'Use Nitro 12 Times',
    metric: 'nitroUses',
    target: 12,
    rewardCoins: 500,
  },
  {
    id: 'dist_6000',
    title: 'Travel 6,000m',
    metric: 'distance',
    target: 6000,
    rewardCoins: 800,
  },
  {
    id: 'close_25',
    title: 'Score 25 Close Calls',
    metric: 'closeCalls',
    target: 25,
    rewardCoins: 950,
  },
] as const;

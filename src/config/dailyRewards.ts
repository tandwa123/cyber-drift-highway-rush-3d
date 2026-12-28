export type DailyBoostType = 'none' | 'shield' | 'magnet' | 'mega_turbo';

export interface DailyRewardDef {
  day: number;
  coins: number;
  boost: DailyBoostType;
  label: string;
}

export const DAILY_REWARDS: readonly DailyRewardDef[] = [
  { day: 1, coins: 150, boost: 'none', label: '150 CR' },
  { day: 2, coins: 250, boost: 'none', label: '250 CR' },
  { day: 3, coins: 400, boost: 'shield', label: '400 CR + Shield' },
  { day: 4, coins: 600, boost: 'none', label: '600 CR' },
  { day: 5, coins: 850, boost: 'magnet', label: '850 CR + Magnet' },
  { day: 6, coins: 1200, boost: 'none', label: '1,200 CR' },
  { day: 7, coins: 2000, boost: 'mega_turbo', label: '2,000 CR + Turbo' },
] as const;

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

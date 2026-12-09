export type ZoneId = 'sunset' | 'midnight' | 'bridge' | 'desert' | 'forest';

export interface ZonePalette {
  id: ZoneId;
  name: string;
  startDist: number;
  endDist: number;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  roadColor: number;
  gridColor: number;
  accentPrimary: number;
  accentSecondary: number;
}

export const ZONE_CYCLE_LENGTH = 4000;
const ZONE_TRANSITION_SPAN = 120;

export const ZONES: readonly ZonePalette[] = [
  {
    id: 'sunset',
    name: 'SUNSET GOLDEN HIGHWAY',
    startDist: 0,
    endDist: 800,
    skyColor: 0xd46b42,
    fogColor: 0x9b5138,
    fogDensity: 0.004,
    roadColor: 0x26282e,
    gridColor: 0x6a3c2f,
    accentPrimary: 0xffb74d,
    accentSecondary: 0xffe082,
  },
  {
    id: 'midnight',
    name: 'MIDNIGHT EXPRESS CITY',
    startDist: 800,
    endDist: 1600,
    skyColor: 0x060b18,
    fogColor: 0x081124,
    fogDensity: 0.0054,
    roadColor: 0x1b1e26,
    gridColor: 0x162447,
    accentPrimary: 0x60a5fa,
    accentSecondary: 0xfbbf24,
  },
  {
    id: 'bridge',
    name: 'COASTAL SEA BRIDGE',
    startDist: 1600,
    endDist: 2400,
    skyColor: 0x102a43,
    fogColor: 0x153552,
    fogDensity: 0.0042,
    roadColor: 0x20252d,
    gridColor: 0x144568,
    accentPrimary: 0x38bdf8,
    accentSecondary: 0xfef08a,
  },
  {
    id: 'desert',
    name: 'GOLDEN DESERT CANYON',
    startDist: 2400,
    endDist: 3200,
    skyColor: 0xe29246,
    fogColor: 0xc27a3e,
    fogDensity: 0.0038,
    roadColor: 0x2b241f,
    gridColor: 0x8f562b,
    accentPrimary: 0xfbbf24,
    accentSecondary: 0xf97316,
  },
  {
    id: 'forest',
    name: 'EMERALD LAKE & FOREST',
    startDist: 3200,
    endDist: 4000,
    skyColor: 0x286da8,
    fogColor: 0x3b7da8,
    fogDensity: 0.004,
    roadColor: 0x22292d,
    gridColor: 0x1e4d3b,
    accentPrimary: 0x34d399,
    accentSecondary: 0x38bdf8,
  },
] as const;

export interface ZoneTransitionState {
  current: ZonePalette;
  next: ZonePalette;
  blend: number;
}

export function getZoneAtDistance(distanceMeters: number): ZoneTransitionState {
  const wrapped =
    ((distanceMeters % ZONE_CYCLE_LENGTH) + ZONE_CYCLE_LENGTH) % ZONE_CYCLE_LENGTH;

  let currentIndex = 0;
  for (let i = 0; i < ZONES.length; i++) {
    const zone = ZONES[i]!;
    if (wrapped >= zone.startDist && wrapped < zone.endDist) {
      currentIndex = i;
      break;
    }
  }

  const current = ZONES[currentIndex]!;
  const next = ZONES[(currentIndex + 1) % ZONES.length]!;
  const transitionStart = current.endDist - ZONE_TRANSITION_SPAN;

  let blend = 0;
  if (wrapped > transitionStart) {
    const t = Math.min(1, Math.max(0, (wrapped - transitionStart) / ZONE_TRANSITION_SPAN));
    blend = t * t * (3 - 2 * t);
  }

  return { current, next, blend };
}

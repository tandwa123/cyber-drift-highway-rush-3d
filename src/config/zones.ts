export type ZoneId = 'night_city' | 'rainy_highway' | 'neon_tunnel' | 'sunset_bridge' | 'cyber_boss';

export interface ZonePalette {
  id: ZoneId;
  index: number;
  name: string;
  subtitle: string;
  startDist: number;
  endDist: number;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  roadTint: number;
  roadShininess: number;
  roadSpecular: number;
  accentPrimary: number;
  accentSecondary: number;
  // Dynamic scene lighting (zero warm sun bleeding into night / tunnel)
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
  rimIntensity: number;
  sunY: number;
  sunColorDisc: number;
  rainIntensity: number;
  bossActive: boolean;
}

export const ZONE_CYCLE_LENGTH = 4000;
const ZONE_TRANSITION_SPAN = 110;

export const ZONES: readonly ZonePalette[] = [
  {
    id: 'night_city',
    index: 1,
    name: 'NEON NIGHT CITY',
    subtitle: 'CYAN METROPOLIS • ARCH SECTOR',
    startDist: 0,
    endDist: 800,
    skyColor: 0x050816,
    fogColor: 0x09112a,
    fogDensity: 0.0046,
    roadTint: 0x8ea4c8,
    roadShininess: 28,
    roadSpecular: 0x2a5a99,
    accentPrimary: 0x00f0ff,
    accentSecondary: 0xff2a85,
    hemiSky: 0x3b82f6,
    hemiGround: 0x0d0b24,
    hemiIntensity: 1.05,
    sunColor: 0x38bdf8,
    sunIntensity: 0.65,
    rimColor: 0xff2a85,
    rimIntensity: 1.35,
    sunY: -72,
    sunColorDisc: 0xff2a85,
    rainIntensity: 0,
    bossActive: false,
  },
  {
    id: 'rainy_highway',
    index: 2,
    name: 'RAINY CYBER HIGHWAY',
    subtitle: 'STORM DRIFT • WET ASPHALT',
    startDist: 800,
    endDist: 1600,
    skyColor: 0x071521,
    fogColor: 0x0c2130,
    fogDensity: 0.0058,
    roadTint: 0xb0d2e8,
    roadShininess: 92,
    roadSpecular: 0x7dd3fc,
    accentPrimary: 0x38bdf8,
    accentSecondary: 0x00f5d4,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0a1929,
    hemiIntensity: 0.92,
    sunColor: 0x7dd3fc,
    sunIntensity: 0.55,
    rimColor: 0x00f5d4,
    rimIntensity: 1.45,
    sunY: -72,
    sunColorDisc: 0x38bdf8,
    rainIntensity: 1,
    bossActive: false,
  },
  {
    id: 'neon_tunnel',
    index: 3,
    name: 'HYPERLIGHT NEON TUNNEL',
    subtitle: 'LASER RINGS • HIGH VELOCITY',
    startDist: 1600,
    endDist: 2400,
    skyColor: 0x080314,
    fogColor: 0x100626,
    fogDensity: 0.0054,
    roadTint: 0xa78bfa,
    roadShininess: 70,
    roadSpecular: 0xc084fc,
    accentPrimary: 0xd946ef,
    accentSecondary: 0x00f0ff,
    hemiSky: 0xa855f7,
    hemiGround: 0x0a041a,
    hemiIntensity: 1.0,
    sunColor: 0xe879f9,
    sunIntensity: 0.45,
    rimColor: 0x00f0ff,
    rimIntensity: 1.55,
    sunY: -80,
    sunColorDisc: 0xd946ef,
    rainIntensity: 0,
    bossActive: false,
  },
  {
    id: 'sunset_bridge',
    index: 4,
    name: 'SUNSET CYBER BRIDGE',
    subtitle: 'HORIZON DECK • OCEAN REFLECTION',
    startDist: 2400,
    endDist: 3200,
    skyColor: 0x2b123b,
    fogColor: 0x6b274d,
    fogDensity: 0.0038,
    roadTint: 0xffd1b8,
    roadShininess: 65,
    roadSpecular: 0xff8c66,
    accentPrimary: 0xff9e44,
    accentSecondary: 0xff2a85,
    hemiSky: 0xffb38a,
    hemiGround: 0x1f1233,
    hemiIntensity: 1.12,
    sunColor: 0xffae52,
    sunIntensity: 1.75,
    rimColor: 0xff2a85,
    rimIntensity: 1.15,
    sunY: 22,
    sunColorDisc: 0xffb74d,
    rainIntensity: 0,
    bossActive: false,
  },
  {
    id: 'cyber_boss',
    index: 5,
    name: 'CYBER BOSS INTERCEPTOR',
    subtitle: 'DODGE LASER LANES • +200 BONUS',
    startDist: 3200,
    endDist: 4000,
    skyColor: 0x16030b,
    fogColor: 0x2a0614,
    fogDensity: 0.0046,
    roadTint: 0xc9899d,
    roadShininess: 55,
    roadSpecular: 0xff3b5c,
    accentPrimary: 0xff2e55,
    accentSecondary: 0x00f0ff,
    hemiSky: 0xff4d6d,
    hemiGround: 0x120309,
    hemiIntensity: 1.0,
    sunColor: 0xff2e55,
    sunIntensity: 0.85,
    rimColor: 0x00f0ff,
    rimIntensity: 1.5,
    sunY: -68,
    sunColorDisc: 0xff2e55,
    rainIntensity: 0.25,
    bossActive: true,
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

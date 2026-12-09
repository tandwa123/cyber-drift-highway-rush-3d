import * as THREE from 'three';
import { CHUNK_COUNT, CHUNK_LENGTH } from '../config/constants';
import { ZONES, getZoneAtDistance, type ZoneId } from '../config/zones';
import {
  createHorizonSun,
  createRoadChunkMeshes,
  type RoadChunkMeshes,
} from '../engine/ProceduralMeshes';

export interface HighwayUpdateResult {
  zoneId: string;
  zoneName: string;
  zoneChanged: boolean;
}

const ROAD_TINT_BY_ZONE: Record<ZoneId, number> = {
  sunset: 0xffeedd,
  midnight: 0xdbeafe,
  bridge: 0xe0f2fe,
  desert: 0xffe4c4,
  forest: 0xe2f4ea,
};

const SUN_Y_BY_ZONE: Record<ZoneId, number> = {
  sunset: 22,
  midnight: -64,
  bridge: -18,
  desert: 26,
  forest: 16,
};

export class HighwayManager {
  private readonly _scene: THREE.Scene;
  private readonly _fog: THREE.FogExp2;
  private readonly _chunks: RoadChunkMeshes[] = [];
  private readonly _sun: THREE.Group;
  private readonly _waterTex: THREE.Texture | null;

  // Pre-allocated colors (zero allocations in update loop)
  private readonly _colorA = new THREE.Color();
  private readonly _colorB = new THREE.Color();
  private readonly _skyColor = new THREE.Color();
  private readonly _fogColor = new THREE.Color();
  private readonly _roadColor = new THREE.Color();
  private readonly _accentColor = new THREE.Color();

  private _elapsed = 0;
  private _lastZoneId: string = ZONES[0]!.id;
  private readonly _result: HighwayUpdateResult = {
    zoneId: ZONES[0]!.id,
    zoneName: ZONES[0]!.name,
    zoneChanged: false,
  };

  constructor(scene: THREE.Scene, fog: THREE.FogExp2) {
    this._scene = scene;
    this._fog = fog;

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = createRoadChunkMeshes();
      scene.add(chunk.group);
      this._chunks.push(chunk);
    }

    this._waterTex = this._chunks[0]?.waterMat.map ?? null;
    this._sun = createHorizonSun();
    scene.add(this._sun);

    this.reset();
  }

  reset(): void {
    this._elapsed = 0;
    for (let i = 0; i < this._chunks.length; i++) {
      const chunk = this._chunks[i]!;
      const z = -i * CHUNK_LENGTH;
      chunk.group.position.z = z;
      this.applyChunkPropsForDistance(chunk, Math.max(0, -z));
    }

    if (this._waterTex) {
      this._waterTex.offset.set(0, 0);
    }

    this._lastZoneId = ZONES[0]!.id;
    this.applyPalette(0);
  }

  update(dt: number, speed: number, totalDistanceMeters: number): HighwayUpdateResult {
    const clampedDt = dt > 0 ? dt : 0;
    this._elapsed += clampedDt;
    const dz = speed * clampedDt;

    let minZ = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this._chunks.length; i++) {
      const chunk = this._chunks[i]!;
      chunk.group.position.z += dz;
      if (chunk.group.position.z < minZ) {
        minZ = chunk.group.position.z;
      }
    }

    for (let i = 0; i < this._chunks.length; i++) {
      const chunk = this._chunks[i]!;
      if (chunk.group.position.z > CHUNK_LENGTH) {
        minZ -= CHUNK_LENGTH;
        chunk.group.position.z = minZ;
        const projectedDist = totalDistanceMeters + Math.max(0, -minZ);
        this.applyChunkPropsForDistance(chunk, projectedDist);
      }
    }

    // Subtle coastal / lake water shimmer (shared CanvasTexture updated once per frame)
    if (this._waterTex) {
      this._waterTex.offset.y = (this._waterTex.offset.y + clampedDt * 0.14) % 1;
      this._waterTex.offset.x = Math.sin(this._elapsed * 0.45) * 0.05;
    }

    const zoneState = this.applyPalette(totalDistanceMeters);
    const zoneChanged = zoneState.current.id !== this._lastZoneId;
    this._lastZoneId = zoneState.current.id;

    this._result.zoneId = zoneState.current.id;
    this._result.zoneName = zoneState.current.name;
    this._result.zoneChanged = zoneChanged;
    return this._result;
  }

  private applyChunkPropsForDistance(chunk: RoadChunkMeshes, worldDistance: number): void {
    const zone = getZoneAtDistance(worldDistance).current.id;
    chunk.sunsetProps.visible = zone === 'sunset';
    chunk.midnightProps.visible = zone === 'midnight';
    chunk.bridgeProps.visible = zone === 'bridge';
    chunk.desertProps.visible = zone === 'desert';
    chunk.forestProps.visible = zone === 'forest';
  }

  private applyPalette(distanceMeters: number) {
    const zoneState = getZoneAtDistance(distanceMeters);
    const { current, next, blend } = zoneState;

    this._colorA.setHex(current.skyColor);
    this._colorB.setHex(next.skyColor);
    this._skyColor.copy(this._colorA).lerp(this._colorB, blend);
    if (this._scene.background instanceof THREE.Color) {
      this._scene.background.copy(this._skyColor);
    }

    this._colorA.setHex(current.fogColor);
    this._colorB.setHex(next.fogColor);
    this._fogColor.copy(this._colorA).lerp(this._colorB, blend);
    this._fog.color.copy(this._fogColor);
    this._fog.density = current.fogDensity + (next.fogDensity - current.fogDensity) * blend;

    // Keep textured asphalt bright enough to read tire wear and lane edges clearly
    this._colorA.setHex(ROAD_TINT_BY_ZONE[current.id]);
    this._colorB.setHex(ROAD_TINT_BY_ZONE[next.id]);
    this._roadColor.copy(this._colorA).lerp(this._colorB, blend);

    this._colorA.setHex(current.accentPrimary);
    this._colorB.setHex(next.accentPrimary);
    this._accentColor.copy(this._colorA).lerp(this._colorB, blend);

    const sunY =
      SUN_Y_BY_ZONE[current.id] +
      (SUN_Y_BY_ZONE[next.id] - SUN_Y_BY_ZONE[current.id]) * blend;
    this._sun.position.y = sunY;
    this._sun.visible = sunY > -55;

    for (let i = 0; i < this._chunks.length; i++) {
      const chunk = this._chunks[i]!;
      chunk.roadMat.color.copy(this._roadColor);
      chunk.accentMat.color.copy(this._accentColor);
    }

    return zoneState;
  }
}

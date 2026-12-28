import * as THREE from 'three';
import { CHUNK_COUNT, CHUNK_LENGTH } from '../config/constants';
import { ZONES, getZoneAtDistance, type ZonePalette } from '../config/zones';
import type { GameEngine } from '../engine/GameEngine';
import {
  createHorizonSun,
  createRoadChunkMeshes,
  type RoadChunkMeshes,
} from '../engine/ProceduralMeshes';

export interface HighwayUpdateResult {
  zoneIndex: number;
  zoneId: string;
  zoneName: string;
  zoneSubtitle: string;
  zoneChanged: boolean;
  rainIntensity: number;
  bossActive: boolean;
}

export class HighwayManager {
  private readonly _scene: THREE.Scene;
  private readonly _fog: THREE.FogExp2;
  private readonly _engine: GameEngine | null;
  private readonly _chunks: RoadChunkMeshes[] = [];
  private readonly _sun: THREE.Group;
  private readonly _waterTex: THREE.Texture | null;

  // Shared singleton materials (1 road, 1 primary accent, 1 secondary accent, 1 water)
  private readonly _roadMat: THREE.MeshPhongMaterial;
  private readonly _accentMat: THREE.MeshBasicMaterial;
  private readonly _accentSecondaryMat: THREE.MeshBasicMaterial;

  // Pre-allocated colors (zero allocations in update loop)
  private readonly _colorA = new THREE.Color();
  private readonly _colorB = new THREE.Color();
  private readonly _skyColor = new THREE.Color();
  private readonly _fogColor = new THREE.Color();
  private readonly _roadColor = new THREE.Color();
  private readonly _roadSpec = new THREE.Color();
  private readonly _accentColor = new THREE.Color();
  private readonly _accentSecColor = new THREE.Color();

  private _elapsed = 0;
  private _lastZoneId: string = ZONES[0]!.id;
  private readonly _result: HighwayUpdateResult = {
    zoneIndex: ZONES[0]!.index,
    zoneId: ZONES[0]!.id,
    zoneName: ZONES[0]!.name,
    zoneSubtitle: ZONES[0]!.subtitle,
    zoneChanged: false,
    rainIntensity: ZONES[0]!.rainIntensity,
    bossActive: ZONES[0]!.bossActive,
  };

  constructor(scene: THREE.Scene, fog: THREE.FogExp2, engine: GameEngine | null = null) {
    this._scene = scene;
    this._fog = fog;
    this._engine = engine;

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = createRoadChunkMeshes();
      scene.add(chunk.group);
      this._chunks.push(chunk);
    }

    const first = this._chunks[0]!;
    this._roadMat = first.roadMat;
    this._accentMat = first.accentMat;
    this._accentSecondaryMat = first.accentSecondaryMat;
    this._waterTex = first.waterMat.map ?? null;

    this._sun = createHorizonSun();
    scene.add(this._sun);

    this.reset();
  }

  reset(startDistanceMeters = 0): void {
    this._elapsed = 0;
    for (let i = 0; i < this._chunks.length; i++) {
      const chunk = this._chunks[i]!;
      const z = -i * CHUNK_LENGTH;
      chunk.group.position.z = z;
      this.applyChunkPropsForDistance(chunk, startDistanceMeters + Math.max(0, -z));
    }

    if (this._waterTex) {
      this._waterTex.offset.set(0, 0);
    }

    const startZone = getZoneAtDistance(startDistanceMeters).current;
    this._lastZoneId = startZone.id;
    this.applyPalette(startDistanceMeters);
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

    // Subtle ocean water shimmer on Sunset Cyber Bridge
    if (this._waterTex) {
      this._waterTex.offset.y = (this._waterTex.offset.y + clampedDt * 0.16) % 1;
      this._waterTex.offset.x = Math.sin(this._elapsed * 0.5) * 0.05;
    }

    const zoneState = this.applyPalette(totalDistanceMeters);
    const current = zoneState.current;
    const next = zoneState.next;
    const blend = zoneState.blend;
    const zoneChanged = current.id !== this._lastZoneId;
    this._lastZoneId = current.id;

    this._result.zoneIndex = current.index;
    this._result.zoneId = current.id;
    this._result.zoneName = current.name;
    this._result.zoneSubtitle = current.subtitle;
    this._result.zoneChanged = zoneChanged;
    this._result.rainIntensity =
      current.rainIntensity + (next.rainIntensity - current.rainIntensity) * blend;
    this._result.bossActive = current.bossActive;
    return this._result;
  }

  private applyChunkPropsForDistance(chunk: RoadChunkMeshes, worldDistance: number): void {
    const zone = getZoneAtDistance(worldDistance).current.id;
    chunk.nightCityProps.visible = zone === 'night_city';
    chunk.rainyProps.visible = zone === 'rainy_highway';
    chunk.tunnelProps.visible = zone === 'neon_tunnel';
    chunk.bridgeProps.visible = zone === 'sunset_bridge';
    chunk.bossProps.visible = zone === 'cyber_boss';
  }

  private applyPalette(distanceMeters: number): {
    current: ZonePalette;
    next: ZonePalette;
    blend: number;
  } {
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

    // Update the SINGLE shared road, primary accent, and secondary accent materials once per frame!
    this._colorA.setHex(current.roadTint);
    this._colorB.setHex(next.roadTint);
    this._roadColor.copy(this._colorA).lerp(this._colorB, blend);
    this._roadMat.color.copy(this._roadColor);

    this._colorA.setHex(current.roadSpecular);
    this._colorB.setHex(next.roadSpecular);
    this._roadSpec.copy(this._colorA).lerp(this._colorB, blend);
    this._roadMat.specular.copy(this._roadSpec);
    this._roadMat.shininess =
      current.roadShininess + (next.roadShininess - current.roadShininess) * blend;

    this._colorA.setHex(current.accentPrimary);
    this._colorB.setHex(next.accentPrimary);
    this._accentColor.copy(this._colorA).lerp(this._colorB, blend);
    // Subtle pulse inside Neon Tunnel & Boss Arena
    if (current.id === 'neon_tunnel' || current.id === 'cyber_boss') {
      const pulse = 0.85 + Math.sin(this._elapsed * (current.id === 'cyber_boss' ? 10 : 7)) * 0.15;
      this._accentColor.multiplyScalar(pulse);
    }
    this._accentMat.color.copy(this._accentColor);

    this._colorA.setHex(current.accentSecondary);
    this._colorB.setHex(next.accentSecondary);
    this._accentSecColor.copy(this._colorA).lerp(this._colorB, blend);
    this._accentSecondaryMat.color.copy(this._accentSecColor);

    const sunY = current.sunY + (next.sunY - current.sunY) * blend;
    this._sun.position.y = sunY;
    this._sun.visible = sunY > -55;

    // Dynamic GameEngine lighting (no warm sunset light bleeding into night/tunnel!)
    this._engine?.applyZoneLighting(current, next, blend);

    return zoneState;
  }
}

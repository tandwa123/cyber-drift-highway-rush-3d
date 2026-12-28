import * as THREE from 'three';
import { LANE_CENTERS, PLAYER_Z } from '../config/constants';

const SAMPLE_INTERVAL = 0.5;
const MAX_SAMPLES = 120; // 60s of play @ 2 Hz = 360 floats (~2 KB JSON)

/**
 * Lightweight Rival Ghost Car (2 draw calls, zero allocations inside rAF).
 * Replays the player's recorded Personal Best trajectory `[t, x, dist, ...]`,
 * or runs a smooth weaving Cyber Rival when no personal best ghost exists yet.
 */
export class GhostCar {
  private readonly group: THREE.Group;
  private readonly bodyMat: THREE.MeshBasicMaterial;
  private readonly wireMat: THREE.MeshBasicMaterial;
  private readonly markerMesh: THREE.Mesh;

  private playbackSamples: number[] = [];
  private isSynthetic = true;
  private recordSamples: number[] = [];
  private recordTimer = 0;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.visible = false;

    this.bodyMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0xff2a85,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Sleek low-poly ghost coupe hull (1 draw call solid + 1 wireframe = 2 draw calls!)
    const hullGeo = new THREE.BoxGeometry(1.92, 0.58, 4.35);
    const hull = new THREE.Mesh(hullGeo, this.bodyMat);
    hull.position.set(0, 0.52, 0);
    const hullWire = new THREE.Mesh(hullGeo, this.wireMat);
    hullWire.position.set(0, 0.52, 0);

    const cabinGeo = new THREE.BoxGeometry(1.42, 0.42, 1.95);
    const cabin = new THREE.Mesh(cabinGeo, this.bodyMat);
    cabin.position.set(0, 0.96, 0.25);

    // Floating diamond rival beacon above roof so ghost is easy to read in traffic
    const markerGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.markerMesh = new THREE.Mesh(
      markerGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.markerMesh.position.set(0, 1.92, 0);

    this.group.add(hull, hullWire, cabin, this.markerMesh);
    scene.add(this.group);
  }

  public startRun(savedSamples: readonly number[]): void {
    this.recordSamples.length = 0;
    this.recordTimer = 0;

    if (savedSamples.length >= 6) {
      this.playbackSamples = savedSamples.slice(0, MAX_SAMPLES * 3);
      this.isSynthetic = false;
      this.bodyMat.color.setHex(0x00f0ff);
      this.wireMat.color.setHex(0x38bdf8);
    } else {
      this.playbackSamples = [];
      this.isSynthetic = true;
      this.bodyMat.color.setHex(0xff2a85);
      this.wireMat.color.setHex(0xffd166);
    }

    // Record initial origin sample
    this.recordSamples.push(0, 0, 0);
    this.group.visible = false;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public getRecordedSamples(): number[] {
    return this.recordSamples.slice();
  }

  public update(
    dt: number,
    runTimeSec: number,
    playerX: number,
    playerDistMeters: number
  ): void {
    // 1. Record compact samples for future PB ghost
    this.recordTimer += dt;
    if (this.recordTimer >= SAMPLE_INTERVAL && this.recordSamples.length < MAX_SAMPLES * 3) {
      this.recordTimer = 0;
      this.recordSamples.push(
        Math.round(runTimeSec * 100) / 100,
        Math.round(playerX * 100) / 100,
        Math.round(playerDistMeters * 10) / 10
      );
    }

    // 2. Compute rival ghost target position (real PB or smooth synthetic Cyber Rival)
    let ghostX = 0;
    let ghostDist = 0;

    if (!this.isSynthetic && this.playbackSamples.length >= 6) {
      const count = this.playbackSamples.length / 3;
      const lastT = this.playbackSamples[(count - 1) * 3]!;
      const lastX = this.playbackSamples[(count - 1) * 3 + 1]!;
      const lastD = this.playbackSamples[(count - 1) * 3 + 2]!;

      if (runTimeSec >= lastT) {
        const extra = runTimeSec - lastT;
        ghostX = lastX;
        ghostDist = lastD + extra * 76;
      } else {
        let i = 0;
        while (i < count - 2 && this.playbackSamples[(i + 1) * 3]! < runTimeSec) {
          i++;
        }
        const t0 = this.playbackSamples[i * 3]!;
        const x0 = this.playbackSamples[i * 3 + 1]!;
        const d0 = this.playbackSamples[i * 3 + 2]!;
        const t1 = this.playbackSamples[(i + 1) * 3]!;
        const x1 = this.playbackSamples[(i + 1) * 3 + 1]!;
        const d1 = this.playbackSamples[(i + 1) * 3 + 2]!;
        const span = Math.max(0.001, t1 - t0);
        const alpha = Math.max(0, Math.min(1, (runTimeSec - t0) / span));
        ghostX = x0 + (x1 - x0) * alpha;
        ghostDist = d0 + (d1 - d0) * alpha;
      }
    } else {
      // Smooth synthetic Cyber Rival pacing at ~74 m/s so players always have a rival to chase
      ghostDist = 14 + runTimeSec * 74 + Math.sin(runTimeSec * 0.4) * 6;
      const laneWave = Math.sin(runTimeSec * 0.65) * 1.45;
      const idx = Math.max(0, Math.min(LANE_CENTERS.length - 1, Math.round(1.5 + laneWave)));
      ghostX = LANE_CENTERS[idx]! * 0.55 + Math.sin(runTimeSec * 1.3) * 1.65;
    }

    const relZ = PLAYER_Z - (ghostDist - playerDistMeters);
    const inRange = relZ >= -190 && relZ <= 24;
    this.group.visible = inRange;
    if (!inRange) return;

    this.group.position.set(ghostX, 0, relZ);
    this.markerMesh.rotation.y += dt * 3.5;
    this.markerMesh.position.y = 1.92 + Math.sin(runTimeSec * 6) * 0.14;

    // Gentle pulse fade if overlapping player car
    const overlap = Math.abs(ghostX - playerX) < 1.8 && Math.abs(relZ - PLAYER_Z) < 4.5;
    this.bodyMat.opacity = overlap ? 0.12 : 0.24;
  }
}

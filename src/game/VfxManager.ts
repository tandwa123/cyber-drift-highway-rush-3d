import * as THREE from 'three';
import { POOL_SIZES, type QualityPreset } from '../config/constants';

interface RainSlot {
  x: number;
  y: number;
  z: number;
  speed: number;
}

interface SpeedLineSlot {
  x: number;
  y: number;
  z: number;
  len: number;
  speed: number;
}

interface SparkSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

/**
 * Zero-GC InstancedMesh VFX manager delivering:
 * - Rain streaks (active in Rainy Cyber Highway & lightly in Boss Chase)
 * - Hyper-speed lines (scale up with velocity & burst intensely during Nitro)
 * - Neon sparks (drift tire sparks, near-miss bursts, boss dodge bursts)
 * Total cost: only 3 draw calls!
 */
export class VfxManager {
  private readonly _rainMesh: THREE.InstancedMesh;
  private readonly _speedMesh: THREE.InstancedMesh;
  private readonly _sparkMesh: THREE.InstancedMesh;
  private readonly _rainMat: THREE.MeshBasicMaterial;
  private readonly _speedMat: THREE.MeshBasicMaterial;
  private readonly _sparkMat: THREE.MeshBasicMaterial;

  private readonly _rainSlots: RainSlot[] = [];
  private readonly _speedSlots: SpeedLineSlot[] = [];
  private readonly _sparkSlots: SparkSlot[] = [];
  private readonly _dummy = new THREE.Object3D();

  private _sparkCursor = 0;
  private _qualityScale = 1;
  private _elapsed = 0;

  constructor(scene: THREE.Scene) {
    // 1. Rain streaks (1 draw call)
    const rainGeo = new THREE.BoxGeometry(0.035, 1.85, 0.035);
    this._rainMat = new THREE.MeshBasicMaterial({
      color: 0x93e5ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._rainMesh = new THREE.InstancedMesh(rainGeo, this._rainMat, POOL_SIZES.rainDrops);
    this._rainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._rainMesh.frustumCulled = false;
    this._rainMesh.visible = false;
    scene.add(this._rainMesh);

    for (let i = 0; i < POOL_SIZES.rainDrops; i++) {
      this._rainSlots.push({
        x: (Math.random() - 0.5) * 32,
        y: Math.random() * 18,
        z: -Math.random() * 75 + 6,
        speed: 30 + Math.random() * 14,
      });
    }

    // 2. Speed lines (1 draw call)
    const speedGeo = new THREE.BoxGeometry(0.075, 0.075, 1.0);
    this._speedMat = new THREE.MeshBasicMaterial({
      color: 0x7df9ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._speedMesh = new THREE.InstancedMesh(speedGeo, this._speedMat, POOL_SIZES.speedLines);
    this._speedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._speedMesh.frustumCulled = false;
    this._speedMesh.visible = false;
    scene.add(this._speedMesh);

    for (let i = 0; i < POOL_SIZES.speedLines; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this._speedSlots.push({
        x: side * (5.2 + Math.random() * 8.5),
        y: 0.7 + Math.random() * 6.5,
        z: -Math.random() * 90 + 10,
        len: 4 + Math.random() * 6,
        speed: 1.0 + Math.random() * 0.45,
      });
    }

    // 3. Neon sparks (1 draw call)
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.42);
    this._sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._sparkMesh = new THREE.InstancedMesh(sparkGeo, this._sparkMat, POOL_SIZES.sparks);
    this._sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._sparkMesh.frustumCulled = false;
    scene.add(this._sparkMesh);

    for (let i = 0; i < POOL_SIZES.sparks; i++) {
      this._sparkSlots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.35,
      });
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.set(0, 0, 0);
      this._dummy.updateMatrix();
      this._sparkMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this._sparkMesh.instanceMatrix.needsUpdate = true;
  }

  setQuality(preset: QualityPreset): void {
    this._qualityScale = preset === 'low' ? 0.45 : preset === 'medium' ? 0.75 : 1.0;
  }

  reset(): void {
    this._elapsed = 0;
    this._rainMesh.visible = false;
    this._speedMesh.visible = false;
    for (let i = 0; i < this._sparkSlots.length; i++) {
      const s = this._sparkSlots[i]!;
      s.active = false;
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.set(0, 0, 0);
      this._dummy.updateMatrix();
      this._sparkMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this._sparkMesh.instanceMatrix.needsUpdate = true;
  }

  emitSparks(x: number, y: number, z: number, count: number, spread = 4.2, colorHex = 0xffd166): void {
    this._sparkMat.color.setHex(colorHex);
    const n = Math.max(1, Math.round(count * this._qualityScale));
    for (let i = 0; i < n; i++) {
      const slot = this._sparkSlots[this._sparkCursor]!;
      this._sparkCursor = (this._sparkCursor + 1) % this._sparkSlots.length;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.6;
      slot.y = y + Math.random() * 0.25;
      slot.z = z + (Math.random() - 0.5) * 0.5;
      slot.vx = (Math.random() - 0.5) * spread * 2;
      slot.vy = 2.0 + Math.random() * 4.5;
      slot.vz = 6 + Math.random() * 14;
      slot.age = 0;
      slot.maxAge = 0.22 + Math.random() * 0.22;
    }
  }

  update(
    dt: number,
    playerX: number,
    playerSpeed: number,
    speedRatio: number,
    isNitro: boolean,
    isDrifting: boolean,
    rainIntensity: number,
    isMegaTurbo = false
  ): void {
    const clampedDt = dt > 0 ? dt : 0;
    this._elapsed += clampedDt;

    // 1. Update InstancedMesh rain
    if (rainIntensity > 0.02) {
      this._rainMesh.visible = true;
      this._rainMat.opacity = Math.min(0.62, rainIntensity * 0.58);
      const count = Math.floor(POOL_SIZES.rainDrops * this._qualityScale);
      for (let i = 0; i < POOL_SIZES.rainDrops; i++) {
        if (i >= count) {
          this._dummy.scale.set(0, 0, 0);
          this._dummy.updateMatrix();
          this._rainMesh.setMatrixAt(i, this._dummy.matrix);
          continue;
        }
        const r = this._rainSlots[i]!;
        r.y -= r.speed * clampedDt;
        r.z += playerSpeed * clampedDt * 0.55;
        if (r.y < 0 || r.z > 10) {
          r.x = playerX + (Math.random() - 0.5) * 32;
          r.y = 14 + Math.random() * 8;
          r.z = -Math.random() * 72 - 4;
        }
        this._dummy.position.set(r.x, r.y, r.z);
        this._dummy.rotation.set(0.28, 0, 0.06);
        this._dummy.scale.set(1, 0.9 + rainIntensity * 0.45, 1);
        this._dummy.updateMatrix();
        this._rainMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this._rainMesh.instanceMatrix.needsUpdate = true;
    } else {
      this._rainMesh.visible = false;
    }

    // 2. Update InstancedMesh speed lines (smoothly kick in on fast speed / Nitro / Mega Turbo)
    const speedIntensity = isNitro || isMegaTurbo
      ? 1.0
      : Math.max(0, Math.min(0.65, (speedRatio - 0.58) * 1.4));
    if (speedIntensity > 0.05) {
      this._speedMesh.visible = true;
      this._speedMat.opacity = isMegaTurbo ? 0.9 : isNitro ? 0.72 : speedIntensity * 0.42;
      this._speedMat.color.setHex(isMegaTurbo ? 0xffd166 : isNitro ? 0x00f0ff : 0xe0f2fe);
      const count = Math.floor(POOL_SIZES.speedLines * this._qualityScale);
      for (let i = 0; i < POOL_SIZES.speedLines; i++) {
        if (i >= count) {
          this._dummy.scale.set(0, 0, 0);
          this._dummy.updateMatrix();
          this._speedMesh.setMatrixAt(i, this._dummy.matrix);
          continue;
        }
        const l = this._speedSlots[i]!;
        l.z += playerSpeed * clampedDt * l.speed * (isNitro ? 1.85 : 1.15);
        if (l.z > 14) {
          const side = i % 2 === 0 ? -1 : 1;
          l.x = playerX * 0.4 + side * (5.2 + Math.random() * 8.5);
          l.y = 0.8 + Math.random() * 6.5;
          l.z = -60 - Math.random() * 45;
        }
        this._dummy.position.set(l.x, l.y, l.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, l.len * (isNitro ? 1.65 : 0.85));
        this._dummy.updateMatrix();
        this._speedMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this._speedMesh.instanceMatrix.needsUpdate = true;
    } else {
      this._speedMesh.visible = false;
    }

    // 3. Emit continuous rear tire sparks while drifting
    if (isDrifting && Math.sin(this._elapsed * 45) > 0.25) {
      this.emitSparks(playerX - 0.9, 0.14, 1.3, 1, 2.8, 0xff2a85);
      this.emitSparks(playerX + 0.9, 0.14, 1.3, 1, 2.8, 0x00f0ff);
    }

    // Update active spark instances
    let anySparkUpdated = false;
    for (let i = 0; i < this._sparkSlots.length; i++) {
      const s = this._sparkSlots[i]!;
      if (!s.active) continue;
      anySparkUpdated = true;
      s.age += clampedDt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this._sparkMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      s.x += s.vx * clampedDt;
      s.y += s.vy * clampedDt;
      s.vy -= 14 * clampedDt;
      s.z += (s.vz + playerSpeed * 0.28) * clampedDt;
      const life = 1 - s.age / s.maxAge;
      this._dummy.position.set(s.x, Math.max(0.05, s.y), s.z);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(life, life, life * (1.2 + life * 1.4));
      this._dummy.updateMatrix();
      this._sparkMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (anySparkUpdated) {
      this._sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }
}

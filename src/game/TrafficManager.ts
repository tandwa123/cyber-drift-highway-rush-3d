import * as THREE from 'three';
import {
  DESPAWN_Z,
  LANE_CENTERS,
  PHYSICS,
  PLAYER_Z,
  POOL_SIZES,
  SPAWN_Z,
} from '../config/constants';
import { ObjectPool } from '../engine/ObjectPool';
import {
  TRAFFIC_SPECS,
  createTrafficMesh,
  getSharedTrafficPaintMaterial,
  type TrafficKind,
  type TrafficMeshRig,
} from '../engine/ProceduralMeshes';

type LaneChangeState = 'steady' | 'blinking' | 'gliding';

interface TrafficVehicle {
  group: THREE.Group;
  rigs: Record<TrafficKind, TrafficMeshRig>;
  activeRig: TrafficMeshRig;
  kind: TrafficKind;
  laneIndex: number;
  targetLane: number;
  laneState: LaneChangeState;
  laneTimer: number;
  blinkDir: -1 | 1;
  startX: number;
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfL: number;
  forwardSpeed: number;
  nearMissed: boolean;
  hornFlashed: boolean;
  highBeamTimer: number;
  isLaunched: boolean;
  launchVx: number;
  launchVy: number;
  launchVz: number;
  launchRotX: number;
  launchRotY: number;
  launchRotZ: number;
}

export interface TrafficUpdateResult {
  crashed: boolean;
  nearMissCount: number;
  closeCallCombo: number;
  hornTriggered: boolean;
  knockedOutCount: number;
  takedownCount: number;
  takedownX: number;
  takedownZ: number;
}

const LANE_COUNT = LANE_CENTERS.length;
const BASE_TRAFFIC_CRUISE = 44;
const MIN_SAME_LANE_Z_GAP = 34;

const BLINK_DURATION = 0.85;
const GLIDE_DURATION = 0.72;
const LANE_CHANGE_INTERVAL = 2.6;
const CLOSE_CALL_COMBO_WINDOW = 3.5;

const CAR_PAINTS = [
  0xe5e7eb,
  0x9ca3af,
  0x334155,
  0x18181b,
  0x991b1b,
  0x1e3a8a,
  0x115e59,
  0x9a3412,
] as const;

const HEAVY_PAINTS = [
  0xe2e8f0,
  0x475569,
  0x1e3a8a,
  0x7f1d1d,
  0xa16207,
] as const;

export class TrafficManager {
  private readonly _pool: ObjectPool<TrafficVehicle>;
  private _safeLaneIndex = 1;
  private _distSinceLastWave = 0;
  private _laneChangeCooldown = 1.8;
  private _blinkClock = 0;
  private _closeCallCombo = 0;
  private _closeCallWindow = 0;

  // Pre-allocated scratch buffers for zero-GC wave & AI updates
  private readonly _otherLanes: [number, number, number] = [0, 2, 3];
  private readonly _laneMinZ: [number, number, number, number] = [0, 0, 0, 0];
  private readonly _corridorBlocked: [boolean, boolean, boolean, boolean] = [
    false,
    false,
    false,
    false,
  ];
  private readonly _result: TrafficUpdateResult = {
    crashed: false,
    nearMissCount: 0,
    closeCallCombo: 0,
    hornTriggered: false,
    knockedOutCount: 0,
    takedownCount: 0,
    takedownX: 0,
    takedownZ: 0,
  };

  constructor(scene: THREE.Scene) {
    this._pool = new ObjectPool<TrafficVehicle>(
      () => {
        const group = new THREE.Group();
        group.visible = false;
        const sedan = createTrafficMesh('sedan');
        const suv = createTrafficMesh('suv');
        const truck = createTrafficMesh('truck');
        const bus = createTrafficMesh('bus');
        suv.group.visible = false;
        truck.group.visible = false;
        bus.group.visible = false;
        group.add(sedan.group, suv.group, truck.group, bus.group);
        scene.add(group);

        return {
          group,
          rigs: { sedan, suv, truck, bus },
          activeRig: sedan,
          kind: 'sedan',
          laneIndex: 0,
          targetLane: 0,
          laneState: 'steady',
          laneTimer: 0,
          blinkDir: 1,
          startX: 0,
          x: 0,
          y: 0,
          z: SPAWN_Z,
          halfW: TRAFFIC_SPECS.sedan.halfWidth,
          halfL: TRAFFIC_SPECS.sedan.halfLength,
          forwardSpeed: 28,
          nearMissed: false,
          hornFlashed: false,
          highBeamTimer: 0,
          isLaunched: false,
          launchVx: 0,
          launchVy: 0,
          launchVz: 0,
          launchRotX: 0,
          launchRotY: 0,
          launchRotZ: 0,
        };
      },
      (item) => {
        item.group.visible = false;
        item.group.rotation.set(0, 0, 0);
        item.group.position.set(0, 0, SPAWN_Z);
        item.activeRig.leftBlinker.visible = false;
        item.activeRig.rightBlinker.visible = false;
        item.activeRig.highBeamCones.visible = false;
        item.laneState = 'steady';
        item.laneTimer = 0;
        item.nearMissed = false;
        item.hornFlashed = false;
        item.highBeamTimer = 0;
        item.isLaunched = false;
        item.y = 0;
        item.z = SPAWN_Z;
      },
      POOL_SIZES.traffic
    );

    this.reset();
  }

  reset(): void {
    this._pool.releaseAll();
    this._safeLaneIndex = 1;
    this._distSinceLastWave = 24;
    this._laneChangeCooldown = 1.8;
    this._blinkClock = 0;
    this._closeCallCombo = 0;
    this._closeCallWindow = 0;
  }

  getSafeLaneIndex(): number {
    return this._safeLaneIndex;
  }

  clearNearPlayer(minZ = -55, maxZ = 18): void {
    const active = this._pool.getActive();
    for (let i = active.length - 1; i >= 0; i--) {
      const v = active[i]!;
      if (v.z >= minZ && v.z <= maxZ) {
        this._pool.release(v);
      }
    }
  }

  update(
    dt: number,
    playerSpeed: number,
    playerX: number,
    playerHalfW: number,
    playerHalfL: number,
    distanceMeters: number,
    invulnerable = false,
    canRamSmall = false
  ): TrafficUpdateResult {
    const clampedDt = dt > 0 ? dt : 0;
    this._blinkClock += clampedDt;

    if (this._closeCallWindow > 0) {
      this._closeCallWindow = Math.max(0, this._closeCallWindow - clampedDt);
      if (this._closeCallWindow === 0) {
        this._closeCallCombo = 0;
      }
    }

    let crashed = false;
    let nearMissCount = 0;
    let hornTriggered = false;
    let knockedOutCount = 0;
    let takedownCount = 0;
    let takedownX = 0;
    let takedownZ = 0;

    for (let l = 0; l < LANE_COUNT; l++) {
      this._laneMinZ[l] = DESPAWN_Z;
    }

    const blinkOn = Math.floor(this._blinkClock * 6.5) % 2 === 0;
    const active = this._pool.getActive();

    for (let i = active.length - 1; i >= 0; i--) {
      const v = active[i]!;

      // Animate vehicles launched into the air by Nitro Takedown / Cyber Ram!
      if (v.isLaunched) {
        v.x += v.launchVx * clampedDt;
        v.y += v.launchVy * clampedDt;
        v.z += (v.launchVz + playerSpeed * 0.45) * clampedDt;
        v.launchVy -= 28 * clampedDt;
        v.group.position.set(v.x, v.y, v.z);
        v.group.rotation.x += v.launchRotX * clampedDt;
        v.group.rotation.y += v.launchRotY * clampedDt;
        v.group.rotation.z += v.launchRotZ * clampedDt;
        if (v.y < -3 || v.z > DESPAWN_Z + 12 || Math.abs(v.x) > 36) {
          this._pool.release(v);
        }
        continue;
      }

      v.z += (playerSpeed - v.forwardSpeed) * clampedDt;

      this.updateVehicleLaneAI(v, clampedDt, blinkOn);

      if (v.highBeamTimer > 0) {
        v.highBeamTimer = Math.max(0, v.highBeamTimer - clampedDt);
        const flashPulse = Math.floor(v.highBeamTimer * 14) % 2 === 0;
        v.activeRig.highBeamCones.visible = v.highBeamTimer > 0 && flashPulse;
      } else {
        v.activeRig.highBeamCones.visible = false;
      }

      v.group.position.set(v.x, 0, v.z);

      if (v.z < this._laneMinZ[v.laneIndex]!) {
        this._laneMinZ[v.laneIndex] = v.z;
      }

      if (v.z > DESPAWN_Z) {
        this._pool.release(v);
        continue;
      }

      // Check AABB collision with small arcade forgiveness margin
      const dx = Math.abs(v.x - playerX);
      const dz = Math.abs(v.z - PLAYER_Z);
      const hitX = dx < v.halfW + playerHalfW - 0.14;
      const hitZ = dz < v.halfL + playerHalfL - 0.18;

      if (hitX && hitZ) {
        const isSmallVehicle = v.kind === 'sedan' || v.kind === 'suv';
        if (invulnerable || (canRamSmall && isSmallVehicle)) {
          const dir = v.x >= playerX ? 1 : -1;
          v.isLaunched = true;
          v.launchVx = dir * (16 + Math.random() * 8);
          v.launchVy = 11 + Math.random() * 5;
          v.launchVz = -26 - Math.random() * 14;
          v.launchRotX = (Math.random() - 0.5) * 8;
          v.launchRotY = dir * (6 + Math.random() * 5);
          v.launchRotZ = -dir * (7 + Math.random() * 5);
          v.activeRig.leftBlinker.visible = false;
          v.activeRig.rightBlinker.visible = false;
          v.activeRig.highBeamCones.visible = false;
          knockedOutCount += 1;
          takedownCount += 1;
          takedownX = v.x;
          takedownZ = v.z;
        } else {
          crashed = true;
        }
        continue;
      }

      // Headlight flash & horn when player closes in rapidly behind a vehicle
      if (
        !v.hornFlashed &&
        v.z >= -42 &&
        v.z <= -14 &&
        dx < 2.3 &&
        playerSpeed > v.forwardSpeed + 8
      ) {
        v.hornFlashed = true;
        v.highBeamTimer = 0.45;
        hornTriggered = true;
      }

      // Close call / near-miss pass detection
      if (
        !v.nearMissed &&
        v.z >= PLAYER_Z - (v.halfL + playerHalfL + 1.2) &&
        v.z <= PLAYER_Z + v.halfL + playerHalfL + PHYSICS.nearMissPadZ
      ) {
        if (dx < v.halfW + playerHalfW + PHYSICS.nearMissPadX) {
          v.nearMissed = true;
          nearMissCount += 1;
        }
      }
    }

    if (nearMissCount > 0) {
      this._closeCallCombo += nearMissCount;
      this._closeCallWindow = CLOSE_CALL_COMBO_WINDOW;
    }

    // Periodically trigger human-like blinker + lane change on a vehicle ahead
    this._laneChangeCooldown -= clampedDt;
    if (!crashed && this._laneChangeCooldown <= 0) {
      this._laneChangeCooldown = LANE_CHANGE_INTERVAL + Math.random() * 1.4;
      this.tryInitiateLaneChange();
    }

    // Spawn waves with anti-wall open corridor guarantee
    const difficulty = Math.min(1, Math.max(0, distanceMeters / 2800));
    const waveGap = 54 - difficulty * 18;
    this._distSinceLastWave += playerSpeed * clampedDt;

    if (!crashed && this._distSinceLastWave >= waveGap) {
      this._distSinceLastWave = 0;
      this.spawnWave(difficulty);
    }

    this._result.crashed = crashed;
    this._result.nearMissCount = nearMissCount;
    this._result.closeCallCombo = this._closeCallCombo;
    this._result.hornTriggered = hornTriggered;
    this._result.knockedOutCount = knockedOutCount;
    this._result.takedownCount = takedownCount;
    this._result.takedownX = takedownX;
    this._result.takedownZ = takedownZ;
    return this._result;
  }

  private updateVehicleLaneAI(v: TrafficVehicle, dt: number, blinkOn: boolean): void {
    if (v.laneState === 'steady') {
      return;
    }

    v.laneTimer += dt;

    if (v.laneState === 'blinking') {
      v.activeRig.leftBlinker.visible = v.blinkDir < 0 && blinkOn;
      v.activeRig.rightBlinker.visible = v.blinkDir > 0 && blinkOn;

      if (v.laneTimer >= BLINK_DURATION) {
        if (this.canSafelyMoveToLane(v, v.targetLane)) {
          v.laneState = 'gliding';
          v.laneTimer = 0;
          v.startX = v.x;
        } else {
          v.laneState = 'steady';
          v.laneTimer = 0;
          v.activeRig.leftBlinker.visible = false;
          v.activeRig.rightBlinker.visible = false;
        }
      }
      return;
    }

    v.activeRig.leftBlinker.visible = v.blinkDir < 0 && blinkOn;
    v.activeRig.rightBlinker.visible = v.blinkDir > 0 && blinkOn;

    const rawT = Math.min(1, v.laneTimer / GLIDE_DURATION);
    const smoothT = rawT * rawT * (3 - 2 * rawT);
    const targetX = LANE_CENTERS[v.targetLane]!;
    v.x = v.startX + (targetX - v.startX) * smoothT;
    v.group.rotation.y = -v.blinkDir * 0.065 * Math.sin(rawT * Math.PI);

    if (rawT >= 1) {
      v.laneIndex = v.targetLane;
      v.x = targetX;
      v.laneState = 'steady';
      v.laneTimer = 0;
      v.group.rotation.y = 0;
      v.activeRig.leftBlinker.visible = false;
      v.activeRig.rightBlinker.visible = false;
    }
  }

  private tryInitiateLaneChange(): void {
    const active = this._pool.getActive();
    let chosen: TrafficVehicle | null = null;
    let bestScore = -1;

    for (let i = 0; i < active.length; i++) {
      const v = active[i]!;
      if (v.laneState !== 'steady') continue;
      if (v.z > -90 || v.z < SPAWN_Z + 25) continue;

      const score = Math.random();
      if (score > bestScore) {
        bestScore = score;
        chosen = v;
      }
    }

    if (!chosen) return;

    const firstDir: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
    for (let attempt = 0; attempt < 2; attempt++) {
      const dir: -1 | 1 = attempt === 0 ? firstDir : firstDir === 1 ? -1 : 1;
      const targetLane = chosen.laneIndex + dir;
      if (targetLane < 0 || targetLane >= LANE_COUNT) continue;
      if (!this.canSafelyMoveToLane(chosen, targetLane)) continue;

      chosen.laneState = 'blinking';
      chosen.targetLane = targetLane;
      chosen.laneTimer = 0;
      chosen.blinkDir = dir;
      chosen.startX = chosen.x;
      return;
    }
  }

  private canSafelyMoveToLane(vehicle: TrafficVehicle, targetLane: number): boolean {
    const active = this._pool.getActive();

    for (let l = 0; l < LANE_COUNT; l++) {
      this._corridorBlocked[l] = false;
    }
    this._corridorBlocked[targetLane] = true;

    for (let i = 0; i < active.length; i++) {
      const other = active[i]!;
      if (other === vehicle) continue;

      const zDiff = Math.abs(other.z - vehicle.z);
      const minClear = other.halfL + vehicle.halfL + 16;
      if (
        zDiff < minClear &&
        (other.laneIndex === targetLane ||
          (other.laneState !== 'steady' && other.targetLane === targetLane))
      ) {
        return false;
      }

      if (zDiff < 28) {
        this._corridorBlocked[other.laneIndex] = true;
        if (other.laneState !== 'steady') {
          this._corridorBlocked[other.targetLane] = true;
        }
      }
    }

    for (let l = 0; l < LANE_COUNT; l++) {
      if (!this._corridorBlocked[l]) {
        return true;
      }
    }
    return false;
  }

  private spawnWave(difficulty: number): void {
    const shift = Math.floor(Math.random() * 3) - 1;
    this._safeLaneIndex = Math.max(0, Math.min(LANE_COUNT - 1, this._safeLaneIndex + shift));

    let idx = 0;
    for (let l = 0; l < LANE_COUNT; l++) {
      if (l !== this._safeLaneIndex) {
        this._otherLanes[idx++] = l;
      }
    }
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = this._otherLanes[i]!;
      this._otherLanes[i] = this._otherLanes[j]!;
      this._otherLanes[j] = tmp;
    }

    const roll = Math.random();
    let spawnCount = 1;
    if (difficulty < 0.2) {
      spawnCount = roll < 0.55 ? 1 : 2;
    } else if (difficulty < 0.6) {
      spawnCount = roll < 0.2 ? 1 : roll < 0.78 ? 2 : 3;
    } else {
      spawnCount = roll < 0.45 ? 2 : 3;
    }

    for (let i = 0; i < spawnCount; i++) {
      if (this._pool.activeCount >= POOL_SIZES.traffic) {
        break;
      }

      const laneIndex = this._otherLanes[i]!;
      const laneNearestSpawn = this._laneMinZ[laneIndex]!;
      if (laneNearestSpawn < SPAWN_Z + MIN_SAME_LANE_Z_GAP) {
        continue;
      }

      const kind = this.pickKind(difficulty);
      const spec = TRAFFIC_SPECS[kind];
      const v = this._pool.acquire();

      v.kind = kind;
      v.rigs.sedan.group.visible = kind === 'sedan';
      v.rigs.suv.group.visible = kind === 'suv';
      v.rigs.truck.group.visible = kind === 'truck';
      v.rigs.bus.group.visible = kind === 'bus';
      v.activeRig = v.rigs[kind];

      if (kind === 'truck' || kind === 'bus') {
        const hex = HEAVY_PAINTS[Math.floor(Math.random() * HEAVY_PAINTS.length)]!;
        v.activeRig.bodyMesh.material = getSharedTrafficPaintMaterial(hex);
      } else {
        const hex = CAR_PAINTS[Math.floor(Math.random() * CAR_PAINTS.length)]!;
        v.activeRig.bodyMesh.material = getSharedTrafficPaintMaterial(hex);
      }

      v.laneIndex = laneIndex;
      v.targetLane = laneIndex;
      v.laneState = 'steady';
      v.laneTimer = 0;
      v.x = LANE_CENTERS[laneIndex]!;
      v.z = SPAWN_Z - Math.random() * 8;
      v.halfW = spec.halfWidth;
      v.halfL = spec.halfLength;
      v.forwardSpeed = Math.max(
        10,
        BASE_TRAFFIC_CRUISE + spec.baseSpeedOffset + (Math.random() - 0.5) * 4
      );
      v.nearMissed = false;
      v.hornFlashed = false;
      v.highBeamTimer = 0;

      v.activeRig.leftBlinker.visible = false;
      v.activeRig.rightBlinker.visible = false;
      v.activeRig.highBeamCones.visible = false;
      v.group.rotation.y = 0;
      v.group.position.set(v.x, 0, v.z);
      v.group.visible = true;
    }
  }

  private pickKind(difficulty: number): TrafficKind {
    const r = Math.random();
    const busChance = 0.08 + difficulty * 0.1;
    const truckChance = 0.14 + difficulty * 0.1;
    const suvChance = 0.28;
    if (r < busChance) return 'bus';
    if (r < busChance + truckChance) return 'truck';
    if (r < busChance + truckChance + suvChance) return 'suv';
    return 'sedan';
  }
}

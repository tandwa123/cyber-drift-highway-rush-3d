import * as THREE from 'three';
import {
  DESPAWN_Z,
  LANE_CENTERS,
  PLAYER_Z,
  POOL_SIZES,
  SPAWN_Z,
} from '../config/constants';
import { ObjectPool } from '../engine/ObjectPool';
import {
  createCoinMesh,
  createJumpRampMesh,
  createMagnetMesh,
  createNitroCellMesh,
  createShieldMesh,
} from '../engine/ProceduralMeshes';

interface PickupItem {
  mesh: THREE.Group;
  x: number;
  z: number;
  phase: number;
  triggered: boolean;
}

export interface PickupUpdateResult {
  coinsCollected: number;
  nitroCollected: number;
  magnetCollected: number;
  shieldCollected: number;
  rampHit: boolean;
}

const COIN_LINE_INTERVAL = 54;
const NITRO_CELL_INTERVAL = 155;
const MAGNET_INTERVAL = 290;
const SHIELD_INTERVAL = 340;
const RAMP_INTERVAL = 240;

const PICKUP_HIT_PAD_X = 0.75;
const PICKUP_HIT_PAD_Z = 0.9;
const MAGNET_PULL_RANGE_Z = 40;

export class PickupManager {
  private readonly _coinPool: ObjectPool<PickupItem>;
  private readonly _nitroPool: ObjectPool<PickupItem>;
  private readonly _magnetPool: ObjectPool<PickupItem>;
  private readonly _shieldPool: ObjectPool<PickupItem>;
  private readonly _rampPool: ObjectPool<PickupItem>;

  private _distSinceCoinLine = 0;
  private _distSinceNitro = 0;
  private _distSinceMagnet = 0;
  private _distSinceShield = 0;
  private _distSinceRamp = 0;
  private _animTime = 0;

  private readonly _result: PickupUpdateResult = {
    coinsCollected: 0,
    nitroCollected: 0,
    magnetCollected: 0,
    shieldCollected: 0,
    rampHit: false,
  };

  constructor(scene: THREE.Scene) {
    this._coinPool = new ObjectPool<PickupItem>(
      () => {
        const mesh = createCoinMesh();
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, x: 0, z: SPAWN_Z, phase: 0, triggered: false };
      },
      (item) => {
        item.mesh.visible = false;
        item.z = SPAWN_Z;
        item.triggered = false;
      },
      POOL_SIZES.coins
    );

    this._nitroPool = new ObjectPool<PickupItem>(
      () => {
        const mesh = createNitroCellMesh();
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, x: 0, z: SPAWN_Z, phase: 0, triggered: false };
      },
      (item) => {
        item.mesh.visible = false;
        item.z = SPAWN_Z;
        item.triggered = false;
      },
      POOL_SIZES.nitroCells
    );

    this._magnetPool = new ObjectPool<PickupItem>(
      () => {
        const mesh = createMagnetMesh();
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, x: 0, z: SPAWN_Z, phase: 0, triggered: false };
      },
      (item) => {
        item.mesh.visible = false;
        item.z = SPAWN_Z;
        item.triggered = false;
      },
      POOL_SIZES.magnets
    );

    this._shieldPool = new ObjectPool<PickupItem>(
      () => {
        const mesh = createShieldMesh();
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, x: 0, z: SPAWN_Z, phase: 0, triggered: false };
      },
      (item) => {
        item.mesh.visible = false;
        item.z = SPAWN_Z;
        item.triggered = false;
      },
      POOL_SIZES.shields
    );

    this._rampPool = new ObjectPool<PickupItem>(
      () => {
        const mesh = createJumpRampMesh();
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, x: 0, z: SPAWN_Z, phase: 0, triggered: false };
      },
      (item) => {
        item.mesh.visible = false;
        item.z = SPAWN_Z;
        item.triggered = false;
      },
      POOL_SIZES.ramps
    );

    this.reset();
  }

  reset(): void {
    this._coinPool.releaseAll();
    this._nitroPool.releaseAll();
    this._magnetPool.releaseAll();
    this._shieldPool.releaseAll();
    this._rampPool.releaseAll();
    this._distSinceCoinLine = 26;
    this._distSinceNitro = 70;
    this._distSinceMagnet = 140;
    this._distSinceShield = 60;
    this._distSinceRamp = 130;
    this._animTime = 0;
  }

  update(
    dt: number,
    playerSpeed: number,
    playerX: number,
    playerHalfW: number,
    playerHalfL: number,
    preferredLaneIndex: number,
    magnetActive = false
  ): PickupUpdateResult {
    const clampedDt = dt > 0 ? dt : 0;
    this._animTime += clampedDt;
    const dz = playerSpeed * clampedDt;

    let coinsCollected = 0;
    let nitroCollected = 0;
    let magnetCollected = 0;
    let shieldCollected = 0;
    let rampHit = false;

    // Update active coins (with optional magnet attraction)
    const activeCoins = this._coinPool.getActive();
    const coinPadX = magnetActive ? PICKUP_HIT_PAD_X + 0.45 : PICKUP_HIT_PAD_X;
    const pullAlphaX = 1 - Math.exp(-12 * clampedDt);
    const pullAlphaZ = 1 - Math.exp(-9 * clampedDt);

    for (let i = activeCoins.length - 1; i >= 0; i--) {
      const coin = activeCoins[i]!;
      coin.z += dz;

      if (magnetActive && Math.abs(coin.z - PLAYER_Z) < MAGNET_PULL_RANGE_Z && coin.z <= PLAYER_Z + 4) {
        coin.x += (playerX - coin.x) * pullAlphaX;
        coin.z += (PLAYER_Z - coin.z) * pullAlphaZ;
      }

      coin.mesh.position.set(
        coin.x,
        Math.sin(this._animTime * 4.5 + coin.phase) * 0.12,
        coin.z
      );
      coin.mesh.rotation.y += 2.8 * clampedDt;

      if (coin.z > DESPAWN_Z) {
        this._coinPool.release(coin);
        continue;
      }

      if (
        Math.abs(coin.x - playerX) < playerHalfW + coinPadX &&
        Math.abs(coin.z - PLAYER_Z) < playerHalfL + PICKUP_HIT_PAD_Z
      ) {
        coinsCollected += 1;
        this._coinPool.release(coin);
      }
    }

    // Update active nitro cells, magnets, shields
    nitroCollected = this.updatePowerupPool(
      this._nitroPool,
      dz,
      clampedDt,
      2.2,
      0.16,
      playerX,
      playerHalfW + 0.1,
      playerHalfL
    );

    magnetCollected = this.updatePowerupPool(
      this._magnetPool,
      dz,
      clampedDt,
      2.5,
      0.16,
      playerX,
      playerHalfW + 0.15,
      playerHalfL
    );

    shieldCollected = this.updatePowerupPool(
      this._shieldPool,
      dz,
      clampedDt,
      2.0,
      0.16,
      playerX,
      playerHalfW + 0.15,
      playerHalfL
    );

    // Update active jump ramps (stay flat on asphalt; trigger launch once per pass)
    const activeRamps = this._rampPool.getActive();
    for (let i = activeRamps.length - 1; i >= 0; i--) {
      const ramp = activeRamps[i]!;
      ramp.z += dz;
      ramp.mesh.position.set(ramp.x, 0, ramp.z);

      if (ramp.z > DESPAWN_Z) {
        this._rampPool.release(ramp);
        continue;
      }

      if (
        !ramp.triggered &&
        Math.abs(ramp.x - playerX) < 1.5 &&
        Math.abs(ramp.z - PLAYER_Z) < 2.3
      ) {
        ramp.triggered = true;
        rampHit = true;
      }
    }

    // Spawn coin lines / arcs
    this._distSinceCoinLine += dz;
    if (this._distSinceCoinLine >= COIN_LINE_INTERVAL) {
      this._distSinceCoinLine = 0;
      this.spawnCoinLine(preferredLaneIndex);
    }

    // Spawn nitro cells periodically
    this._distSinceNitro += dz;
    if (this._distSinceNitro >= NITRO_CELL_INTERVAL) {
      this._distSinceNitro = 0;
      this.spawnSingleInOpenLane(this._nitroPool, POOL_SIZES.nitroCells, preferredLaneIndex, -14);
    }

    // Spawn magnet power-ups periodically
    this._distSinceMagnet += dz;
    if (this._distSinceMagnet >= MAGNET_INTERVAL) {
      this._distSinceMagnet = 0;
      this.spawnSingleInOpenLane(this._magnetPool, POOL_SIZES.magnets, preferredLaneIndex, -22);
    }

    // Spawn shield power-ups periodically
    this._distSinceShield += dz;
    if (this._distSinceShield >= SHIELD_INTERVAL) {
      this._distSinceShield = 0;
      this.spawnSingleInOpenLane(this._shieldPool, POOL_SIZES.shields, preferredLaneIndex, -28);
    }

    // Spawn jump ramps strictly in the open corridor lane (preferredLaneIndex)
    this._distSinceRamp += dz;
    if (this._distSinceRamp >= RAMP_INTERVAL) {
      this._distSinceRamp = 0;
      this.spawnJumpRamp(preferredLaneIndex);
    }

    this._result.coinsCollected = coinsCollected;
    this._result.nitroCollected = nitroCollected;
    this._result.magnetCollected = magnetCollected;
    this._result.shieldCollected = shieldCollected;
    this._result.rampHit = rampHit;
    return this._result;
  }

  private updatePowerupPool(
    pool: ObjectPool<PickupItem>,
    dz: number,
    dt: number,
    rotSpeed: number,
    bobAmp: number,
    playerX: number,
    hitW: number,
    playerHalfL: number
  ): number {
    let collected = 0;
    const active = pool.getActive();
    for (let i = active.length - 1; i >= 0; i--) {
      const item = active[i]!;
      item.z += dz;
      item.mesh.position.set(
        item.x,
        Math.sin(this._animTime * 3.8 + item.phase) * bobAmp,
        item.z
      );
      item.mesh.rotation.y += rotSpeed * dt;

      if (item.z > DESPAWN_Z) {
        pool.release(item);
        continue;
      }

      if (
        Math.abs(item.x - playerX) < hitW + PICKUP_HIT_PAD_X &&
        Math.abs(item.z - PLAYER_Z) < playerHalfL + PICKUP_HIT_PAD_Z
      ) {
        collected += 1;
        pool.release(item);
      }
    }
    return collected;
  }

  private spawnCoinLine(preferredLaneIndex: number): void {
    const count = 4 + Math.floor(Math.random() * 3);
    if (POOL_SIZES.coins - this._coinPool.activeCount < count) {
      return;
    }

    const laneCount = LANE_CENTERS.length;
    const baseLane = Math.max(0, Math.min(laneCount - 1, preferredLaneIndex));
    const offset = Math.floor(Math.random() * 3) - 1;
    const startLane = Math.max(0, Math.min(laneCount - 1, baseLane + offset));
    const arcShift = Math.random() < 0.35 ? (startLane < laneCount - 1 ? 1 : -1) : 0;

    for (let i = 0; i < count; i++) {
      const coin = this._coinPool.acquire();
      const t = count > 1 ? i / (count - 1) : 0;
      const laneA = LANE_CENTERS[startLane]!;
      const laneB = LANE_CENTERS[Math.max(0, Math.min(laneCount - 1, startLane + arcShift))]!;

      coin.x = laneA + (laneB - laneA) * t;
      coin.z = SPAWN_Z - i * 5.2;
      coin.phase = i * 0.45;
      coin.triggered = false;
      coin.mesh.position.set(coin.x, 0, coin.z);
      coin.mesh.rotation.y = i * 0.35;
      coin.mesh.visible = true;
    }
  }

  private spawnSingleInOpenLane(
    pool: ObjectPool<PickupItem>,
    maxPoolSize: number,
    preferredLaneIndex: number,
    zOffset: number
  ): void {
    if (pool.activeCount >= maxPoolSize) {
      return;
    }

    const laneCount = LANE_CENTERS.length;
    let lane = Math.floor(Math.random() * laneCount);
    if (lane === preferredLaneIndex && Math.random() < 0.5) {
      lane = (lane + 1) % laneCount;
    }

    const item = pool.acquire();
    item.x = LANE_CENTERS[lane]!;
    item.z = SPAWN_Z + zOffset;
    item.phase = Math.random() * Math.PI * 2;
    item.triggered = false;
    item.mesh.position.set(item.x, 0, item.z);
    item.mesh.rotation.y = 0;
    item.mesh.visible = true;
  }

  private spawnJumpRamp(safeLaneIndex: number): void {
    if (this._rampPool.activeCount >= POOL_SIZES.ramps) {
      return;
    }

    const lane = Math.max(0, Math.min(LANE_CENTERS.length - 1, safeLaneIndex));
    const ramp = this._rampPool.acquire();
    ramp.x = LANE_CENTERS[lane]!;
    ramp.z = SPAWN_Z - 6;
    ramp.phase = 0;
    ramp.triggered = false;
    ramp.mesh.position.set(ramp.x, 0, ramp.z);
    ramp.mesh.rotation.set(0, 0, 0);
    ramp.mesh.visible = true;
  }
}

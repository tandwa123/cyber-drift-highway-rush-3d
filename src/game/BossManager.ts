import * as THREE from 'three';
import { LANE_CENTERS } from '../config/constants';
import { createBossInterceptorMesh, type BossInterceptorRig } from '../engine/ProceduralMeshes';

export interface BossUpdateResult {
  active: boolean;
  hitPlayer: boolean;
  dodged: boolean;
  warningLane: number; // -1 when idle
  firing: boolean;
  bonusPoints: number;
}

type BossPhase = 'idle' | 'tracking' | 'warning' | 'firing' | 'cooldown';

const BOSS_Z = -48;
const WARNING_DURATION = 1.15;
const FIRE_DURATION = 0.42;
const TRACK_DURATION = 1.05;
const COOLDOWN_DURATION = 0.9;
const DODGE_BONUS_POINTS = 200;

/**
 * Manages the Final Cyber Boss / Interceptor Chase (Zone 5: 3200–4000m).
 * The Boss cruises ahead, sweeps lanes, locks a glowing red warning beam on ONE lane,
 * fires a high-speed laser beam, and rewards the player with +200 DODGE BONUS & Nitro on evade!
 */
export class BossManager {
  private readonly _rig: BossInterceptorRig;
  private _active = false;
  private _phase: BossPhase = 'idle';
  private _phaseTimer = 0;
  private _targetLane = 1;
  private _bossX = 0;
  private _elapsed = 0;
  private _hitThisBurst = false;
  private _dodgeAwarded = false;

  private readonly _result: BossUpdateResult = {
    active: false,
    hitPlayer: false,
    dodged: false,
    warningLane: -1,
    firing: false,
    bonusPoints: 0,
  };

  constructor(scene: THREE.Scene) {
    this._rig = createBossInterceptorMesh();
    this._rig.group.position.set(0, 1.4, -140);
    this._rig.group.visible = false;
    scene.add(this._rig.group, this._rig.warningBeam, this._rig.laserBeam);
  }

  reset(): void {
    this._active = false;
    this._phase = 'idle';
    this._phaseTimer = 0;
    this._bossX = 0;
    this._elapsed = 0;
    this._hitThisBurst = false;
    this._dodgeAwarded = false;
    this._rig.group.visible = false;
    this._rig.group.position.set(0, 1.4, -140);
    this._rig.warningBeam.visible = false;
    this._rig.laserBeam.visible = false;
  }

  update(
    dt: number,
    zoneBossActive: boolean,
    playerX: number,
    invulnerable = false
  ): BossUpdateResult {
    const clampedDt = dt > 0 ? dt : 0;
    this._elapsed += clampedDt;

    this._result.hitPlayer = false;
    this._result.dodged = false;
    this._result.warningLane = -1;
    this._result.firing = false;
    this._result.bonusPoints = 0;

    if (!zoneBossActive) {
      if (this._active) {
        this._rig.group.position.z -= 75 * clampedDt;
        this._rig.warningBeam.visible = false;
        this._rig.laserBeam.visible = false;
        if (this._rig.group.position.z < -160) {
          this.reset();
        }
      }
      this._result.active = false;
      return this._result;
    }

    if (!this._active) {
      this._active = true;
      this._phase = 'tracking';
      this._phaseTimer = 0.8;
      this._bossX = playerX;
      this._rig.group.position.set(this._bossX, 1.6, -120);
      this._rig.group.visible = true;
    }

    // Smooth entry & hovering motion
    const zAlpha = 1 - Math.exp(-3.5 * clampedDt);
    this._rig.group.position.z += (BOSS_Z - this._rig.group.position.z) * zAlpha;
    this._rig.group.position.y = 0.8 + Math.sin(this._elapsed * 3.8) * 0.25;

    const targetX = LANE_CENTERS[this._targetLane]!;
    const xAlpha = 1 - Math.exp(-5.5 * clampedDt);
    this._bossX += (targetX - this._bossX) * xAlpha;
    this._rig.group.position.x = this._bossX;
    this._rig.group.rotation.z = (this._bossX - targetX) * 0.05;

    const pulse = 0.75 + Math.sin(this._elapsed * 18) * 0.25;
    this._rig.coreLeft.scale.set(1, pulse, 1);
    this._rig.coreRight.scale.set(1, pulse, 1);

    this._phaseTimer -= clampedDt;
    const laneX = LANE_CENTERS[this._targetLane]!;

    if (this._phase === 'tracking') {
      this._rig.warningBeam.visible = false;
      this._rig.laserBeam.visible = false;
      if (this._phaseTimer <= 0) {
        // Pick lane closest to player so every volley is exciting but fair (3 other lanes stay open!)
        let bestLane = 0;
        let bestDist = Infinity;
        for (let i = 0; i < LANE_CENTERS.length; i++) {
          const d = Math.abs(LANE_CENTERS[i]! - playerX);
          if (d < bestDist) {
            bestDist = d;
            bestLane = i;
          }
        }
        this._targetLane = bestLane;
        this._phase = 'warning';
        this._phaseTimer = WARNING_DURATION;
        this._hitThisBurst = false;
        this._dodgeAwarded = false;
      }
    } else if (this._phase === 'warning') {
      this._rig.warningBeam.visible = true;
      this._rig.warningBeam.position.set(laneX, 0.06, -12);
      this._rig.warningMat.opacity = 0.22 + Math.abs(Math.sin(this._elapsed * 18)) * 0.4;
      this._rig.laserBeam.visible = false;
      this._result.warningLane = this._targetLane;

      if (this._phaseTimer <= 0) {
        this._phase = 'firing';
        this._phaseTimer = FIRE_DURATION;
        this._rig.warningBeam.visible = false;
        this._rig.laserBeam.visible = true;
        this._rig.laserBeam.position.set(laneX, 0.85, -12);
      }
    } else if (this._phase === 'firing') {
      this._rig.laserBeam.visible = true;
      this._rig.laserBeam.position.set(laneX, 0.85, -12);
      this._rig.laserMat.opacity = 0.72 + Math.sin(this._elapsed * 55) * 0.25;
      this._result.warningLane = this._targetLane;
      this._result.firing = true;

      const inLaserLane = Math.abs(playerX - laneX) < 1.65;
      if (inLaserLane && !invulnerable && !this._hitThisBurst) {
        this._hitThisBurst = true;
        this._result.hitPlayer = true;
      }

      if (this._phaseTimer <= 0) {
        this._rig.laserBeam.visible = false;
        if (!this._hitThisBurst && !this._dodgeAwarded) {
          this._dodgeAwarded = true;
          this._result.dodged = true;
          this._result.bonusPoints = DODGE_BONUS_POINTS;
        }
        this._phase = 'cooldown';
        this._phaseTimer = COOLDOWN_DURATION;
      }
    } else if (this._phase === 'cooldown') {
      this._rig.warningBeam.visible = false;
      this._rig.laserBeam.visible = false;
      if (this._phaseTimer <= 0) {
        this._phase = 'tracking';
        this._phaseTimer = TRACK_DURATION;
      }
    }

    this._result.active = true;
    return this._result;
  }
}

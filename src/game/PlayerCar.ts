import * as THREE from 'three';
import {
  createDefaultCustomization,
  getCarDef,
  getEffectiveCarStats,
  type CarCustomization,
  type CarId,
  type CarUpgrades,
} from '../config/cars';
import { DESPAWN_Z, PHYSICS, PLAYER_Z, POOL_SIZES } from '../config/constants';
import {
  applyPlayerCarAppearance,
  createPlayerCarRig,
  getSkidMarkInstancedAssets,
  getTireSmokeInstancedAssets,
  type PlayerCarRig,
} from '../engine/ProceduralMeshes';
import type { InputState } from './GameState';

const ROAD_BOUNDS_X = 6.6;
const WHEEL_RADIUS = 0.35;
const REAR_WHEEL_X = 0.95;
const REAR_WHEEL_Z = 1.3;
const SPEED_TO_KMH = 3.1;

const SKID_MAX_AGE = 0.95;
const SKID_SPAWN_DIST = 1.05;
const SMOKE_MAX_AGE = 0.55;

interface SkidMarkSlot {
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  age: number;
}

interface TireSmokeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  age: number;
}

export interface PlayerCarStep {
  distanceDelta: number;
  speedKmh: number;
  speedRatio: number;
  isDrifting: boolean;
  isNitroActive: boolean;
  isMegaTurbo: boolean;
  isBraking: boolean;
  driftAngle: number;
  nitroJustStarted: boolean;
  justLanded: boolean;
}

export class PlayerCar {
  rig: PlayerCarRig;

  x = 0;
  y = 0;
  verticalVel = 0;
  isAirborne = false;
  speed: number = PHYSICS.baseSpeed;
  nitro = 50;
  isNitroActive = false;
  isDrifting = false;
  isBraking = false;
  driftAngle = 0;
  crashShake = 0;

  magnetTimer = 0;
  megaTurboTimer = 0;
  hasShield = false;
  invulnTimer = 0;
  nitroUsesCount = 0;

  private readonly _scene: THREE.Scene;
  private readonly _rigCache = new Map<CarId, PlayerCarRig>();
  private _carId: CarId = 'viper';
  private _maxSpeedMult = 1;
  private _steerMult = 1;
  private _nitroMult = 1;

  private _lateralVel = 0;
  private _bodyRoll = 0;
  private _bodyYaw = 0;
  private _pitchAngle = 0;
  private _frontWheelSteer = 0;
  private _brakeIntensity = 1.5;
  private _landingBounceY = 0;
  private _landingBounceVel = 0;
  private _launchedFromRamp = false;

  private _skidDistAccum = 0;
  private _smokeTimer = 0;
  private _skidCursor = 0;
  private _smokeCursor = 0;
  private readonly _skidMesh: THREE.InstancedMesh;
  private readonly _smokeMesh: THREE.InstancedMesh;
  private readonly _skidSlots: SkidMarkSlot[] = [];
  private readonly _smokeSlots: TireSmokeSlot[] = [];
  private readonly _dummy = new THREE.Object3D();

  private readonly _halfExtents = { halfW: 0.95, halfL: 2.12 };
  private readonly _stepResult: PlayerCarStep = {
    distanceDelta: 0,
    speedKmh: 0,
    speedRatio: 0,
    isDrifting: false,
    isNitroActive: false,
    isMegaTurbo: false,
    isBraking: false,
    driftAngle: 0,
    nitroJustStarted: false,
    justLanded: false,
  };

  constructor(scene: THREE.Scene) {
    this._scene = scene;
    const starter = getCarDef('viper');
    const defaultCust = createDefaultCustomization(starter);
    this.rig = createPlayerCarRig('viper', defaultCust);
    this._rigCache.set('viper', this.rig);
    this.rig.group.position.set(0, 0, PLAYER_Z);
    scene.add(this.rig.group);

    // 2 InstancedMeshes instead of 138 separate meshes & materials!
    const skidAssets = getSkidMarkInstancedAssets();
    this._skidMesh = new THREE.InstancedMesh(skidAssets.geo, skidAssets.mat, POOL_SIZES.skidMarks);
    this._skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._skidMesh.frustumCulled = false;
    scene.add(this._skidMesh);

    const smokeAssets = getTireSmokeInstancedAssets();
    this._smokeMesh = new THREE.InstancedMesh(smokeAssets.geo, smokeAssets.mat, POOL_SIZES.tireSmoke);
    this._smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._smokeMesh.frustumCulled = false;
    scene.add(this._smokeMesh);

    for (let i = 0; i < POOL_SIZES.skidMarks; i++) {
      this._skidSlots.push({ active: false, x: 0, z: 0, yaw: 0, age: 0 });
    }
    for (let i = 0; i < POOL_SIZES.tireSmoke; i++) {
      this._smokeSlots.push({ active: false, x: 0, y: 0.24, z: 0, vx: 0, vy: 0, age: 0 });
    }

    this.setCarConfig('viper', { speed: 1, drift: 1, shield: 1 }, defaultCust);
    this.reset();
  }

  setCarConfig(carId: CarId, upgrades: CarUpgrades, customization: CarCustomization): void {
    if (carId !== this._carId) {
      this._scene.remove(this.rig.group);
      let nextRig = this._rigCache.get(carId);
      if (!nextRig) {
        nextRig = createPlayerCarRig(carId, customization);
        this._rigCache.set(carId, nextRig);
      }
      nextRig.group.position.copy(this.rig.group.position);
      nextRig.group.rotation.copy(this.rig.group.rotation);
      nextRig.bodyGroup.rotation.copy(this.rig.bodyGroup.rotation);
      this.rig = nextRig;
      this._carId = carId;
      this._scene.add(this.rig.group);
    }

    applyPlayerCarAppearance(this.rig, customization);

    const stats = getEffectiveCarStats(carId, upgrades);
    this._maxSpeedMult = stats.maxSpeedMult;
    this._steerMult = stats.steerMult;
    this._nitroMult = stats.nitroMult;
  }

  activateMegaTurbo(seconds: number = PHYSICS.megaTurboDuration): void {
    this.megaTurboTimer = Math.max(this.megaTurboTimer, seconds);
    this.invulnTimer = Math.max(this.invulnTimer, seconds + 0.5);
  }

  grantReviveShield(seconds = 2.6): void {
    this.invulnTimer = Math.max(this.invulnTimer, seconds);
    this.crashShake = 0;
    this.rig.shieldMesh.visible = true;
  }

  consumeShield(): boolean {
    if (!this.hasShield) {
      return false;
    }
    this.hasShield = false;
    this.invulnTimer = Math.max(this.invulnTimer, 1.4);
    return true;
  }

  triggerJump(): boolean {
    if (this.y > 0.15) {
      return false;
    }
    this.verticalVel = 15.2;
    this.isAirborne = true;
    this._launchedFromRamp = true;
    return true;
  }

  reset(): void {
    this.x = 0;
    this.y = 0;
    this.verticalVel = 0;
    this.isAirborne = false;
    this.speed = PHYSICS.baseSpeed * this._maxSpeedMult;
    this.nitro = 50;
    this.isNitroActive = false;
    this.isDrifting = false;
    this.isBraking = false;
    this.driftAngle = 0;
    this.crashShake = 0;

    this.magnetTimer = 0;
    this.megaTurboTimer = 0;
    this.hasShield = false;
    this.invulnTimer = 0;
    this.nitroUsesCount = 0;

    this._lateralVel = 0;
    this._bodyRoll = 0;
    this._bodyYaw = 0;
    this._pitchAngle = 0;
    this._frontWheelSteer = 0;
    this._brakeIntensity = 1.5;
    this._landingBounceY = 0;
    this._landingBounceVel = 0;
    this._launchedFromRamp = false;
    this._skidDistAccum = 0;
    this._smokeTimer = 0;

    this._dummy.position.set(0, -50, 0);
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();
    for (let i = 0; i < this._skidSlots.length; i++) {
      this._skidSlots[i]!.active = false;
      this._skidMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this._skidMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this._smokeSlots.length; i++) {
      this._smokeSlots[i]!.active = false;
      this._smokeMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this._smokeMesh.instanceMatrix.needsUpdate = true;
    this._skidCursor = 0;
    this._smokeCursor = 0;

    this.rig.group.position.set(0, 0, PLAYER_Z);
    this.rig.group.rotation.set(0, 0, 0);
    this.rig.bodyGroup.position.y = 0;
    this.rig.bodyGroup.rotation.set(0, 0, 0);
    this.rig.brakeLightMat.emissiveIntensity = 1.5;
    this.rig.shieldMesh.visible = false;
    this.rig.leftFlame.visible = false;
    this.rig.rightFlame.visible = false;
    this.rig.leftFlame.scale.set(1, 1, 1);
    this.rig.rightFlame.scale.set(1, 1, 1);

    for (let i = 0; i < this.rig.frontWheels.length; i++) {
      this.rig.frontWheels[i]!.rotation.y = 0;
    }
  }

  update(dt: number, input: InputState, elapsedTime: number): PlayerCarStep {
    const clampedDt = dt > 0 ? dt : 0;
    const steerInput = Math.max(-1, Math.min(1, input.steer));
    const isSteering = Math.abs(steerInput) > 0.1;

    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - clampedDt);
    }
    if (this.megaTurboTimer > 0) {
      this.megaTurboTimer = Math.max(0, this.megaTurboTimer - clampedDt);
    }
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - clampedDt);
    }
    const isMegaTurbo = this.megaTurboTimer > 0;

    // Brake & Nitro activation (braking takes priority so dodging tight traffic feels crisp)
    this.isBraking = !isMegaTurbo && input.brake;
    const wasNitroActive = this.isNitroActive;
    if (isMegaTurbo) {
      this.isNitroActive = true;
    } else if (input.nitro && !this.isBraking) {
      if (wasNitroActive && this.nitro > 0) {
        this.isNitroActive = true;
      } else if (!wasNitroActive && this.nitro >= PHYSICS.nitroMinThreshold) {
        this.isNitroActive = true;
      } else {
        this.isNitroActive = false;
      }
    } else {
      this.isNitroActive = false;
    }

    if (this.isNitroActive && !isMegaTurbo) {
      const drainRate = PHYSICS.nitroDrainRate / this._nitroMult;
      this.nitro = Math.max(0, this.nitro - drainRate * clampedDt);
      if (this.nitro <= 0) {
        this.isNitroActive = false;
      }
    }

    const nitroJustStarted = !wasNitroActive && this.isNitroActive && !isMegaTurbo;
    if (nitroJustStarted) {
      this.nitroUsesCount += 1;
    }

    // Drift state & Nitro charging
    this.isDrifting = input.drift && isSteering;
    if (this.isDrifting) {
      const chargeRate = PHYSICS.driftChargeRate * this._nitroMult;
      this.nitro = Math.min(100, this.nitro + chargeRate * clampedDt);
    }

    // Forward speed progression (scaled by car top speed stat, Brake & Mega Turbo)
    const maxNormal = PHYSICS.maxNormalSpeed * this._maxSpeedMult;
    const targetSpeed = isMegaTurbo
      ? maxNormal * PHYSICS.megaTurboMultiplier
      : this.isBraking
        ? PHYSICS.minBrakeSpeed
        : this.isNitroActive
          ? maxNormal * PHYSICS.nitroMultiplier
          : maxNormal;

    const isSlowing = this.isBraking || this.speed > targetSpeed + 0.6;
    if (this.speed < targetSpeed) {
      const accelRate = isMegaTurbo
        ? PHYSICS.acceleration * 4.5
        : this.isNitroActive
          ? PHYSICS.acceleration * 2.4
          : PHYSICS.acceleration;
      this.speed = Math.min(targetSpeed, this.speed + accelRate * clampedDt);
    } else if (this.speed > targetSpeed) {
      const decelRate = this.isBraking ? PHYSICS.brakeDecel : PHYSICS.acceleration * 1.4;
      this.speed = Math.max(targetSpeed, this.speed - decelRate * clampedDt);
    }

    // Smooth lateral steering with handling stat, drift & slight brake-turn agility boost
    const steerBoost = this.isDrifting ? PHYSICS.driftSteerBoost : this.isBraking ? 1.12 : 1.0;
    const targetLatVel = steerInput * PHYSICS.steerSpeed * this._steerMult * steerBoost;
    const latAlpha = 1 - Math.exp(-PHYSICS.lateralDamping * clampedDt);
    this._lateralVel += (targetLatVel - this._lateralVel) * latAlpha;
    this.x += this._lateralVel * clampedDt;

    if (this.x < -ROAD_BOUNDS_X) {
      this.x = -ROAD_BOUNDS_X;
      if (this._lateralVel < 0) this._lateralVel = 0;
    } else if (this.x > ROAD_BOUNDS_X) {
      this.x = ROAD_BOUNDS_X;
      if (this._lateralVel > 0) this._lateralVel = 0;
    }

    this.rig.group.position.x = this.x;

    // Vertical parabolic jump physics + crisp suspension landing bounce
    let justLanded = false;
    if (this.isAirborne || this.y > 0 || this.verticalVel > 0) {
      this.y += this.verticalVel * clampedDt;
      this.verticalVel -= 30 * clampedDt;
      if (this.y <= 0) {
        this.y = 0;
        this.verticalVel = 0;
        this.isAirborne = false;
        if (this._launchedFromRamp) {
          this._launchedFromRamp = false;
          justLanded = true;
          this._landingBounceVel = -3.8;
          this.nitro = 100;
        }
      }
    }
    if (Math.abs(this._landingBounceY) > 0.001 || Math.abs(this._landingBounceVel) > 0.01) {
      this._landingBounceVel += (-this._landingBounceY * 140 - this._landingBounceVel * 14) * clampedDt;
      this._landingBounceY = Math.max(-0.26, Math.min(0.18, this._landingBounceY + this._landingBounceVel * clampedDt));
    } else {
      this._landingBounceY = 0;
      this._landingBounceVel = 0;
    }
    this.rig.group.position.y = this.y;
    this.rig.bodyGroup.position.y = this._landingBounceY;

    // Drift angle, body roll, body yaw, and jump/brake pitch
    const targetDriftAngle = this.isDrifting ? -steerInput * 0.34 : 0;
    const driftAlpha = 1 - Math.exp(-12 * clampedDt);
    this.driftAngle += (targetDriftAngle - this.driftAngle) * driftAlpha;

    const targetYaw = this.isDrifting ? -steerInput * 0.24 : -steerInput * 0.07;
    const targetRoll = this.isDrifting ? steerInput * 0.11 : steerInput * 0.045;
    const bodyAlpha = 1 - Math.exp(-14 * clampedDt);
    this._bodyYaw += (targetYaw - this._bodyYaw) * bodyAlpha;
    this._bodyRoll += (targetRoll - this._bodyRoll) * bodyAlpha;

    const targetPitch = this.isAirborne
      ? Math.max(-0.18, Math.min(0.28, this.verticalVel * 0.022))
      : this.isBraking
        ? -0.045
        : this.isNitroActive || isMegaTurbo
          ? 0.03
          : 0;
    this._pitchAngle += (targetPitch - this._pitchAngle) * bodyAlpha;

    this.rig.bodyGroup.rotation.x = this._pitchAngle;
    this.rig.bodyGroup.rotation.y = this._bodyYaw;
    this.rig.bodyGroup.rotation.z = this._bodyRoll;

    // Spin all 4 wheels around X, steer front wheels around Y
    const wheelSpin = (this.speed * clampedDt) / WHEEL_RADIUS;
    for (let i = 0; i < this.rig.wheels.length; i++) {
      this.rig.wheels[i]!.rotation.x -= wheelSpin;
    }

    const targetWheelSteer = -steerInput * 0.36;
    this._frontWheelSteer += (targetWheelSteer - this._frontWheelSteer) * bodyAlpha;
    for (let i = 0; i < this.rig.frontWheels.length; i++) {
      this.rig.frontWheels[i]!.rotation.y = this._frontWheelSteer;
    }

    // Pulse LED brake lights brightest while actively braking or drifting
    const targetBrakeIntensity = this.isBraking
      ? 5.6
      : this.isDrifting || isSlowing
        ? 4.2 + Math.sin(elapsedTime * 18) * 0.65
        : 1.5;
    this._brakeIntensity += (targetBrakeIntensity - this._brakeIntensity) * bodyAlpha;
    this.rig.brakeLightMat.emissiveIntensity = this._brakeIntensity;

    // Twin Nitro / Mega Turbo exhaust flames
    const showFlames = this.isNitroActive || isMegaTurbo;
    this.rig.leftFlame.visible = showFlames;
    this.rig.rightFlame.visible = showFlames;
    if (showFlames) {
      const turboScale = isMegaTurbo ? 1.55 : 1.0;
      const flickerL = (0.88 + Math.sin(elapsedTime * 50) * 0.26) * turboScale;
      const flickerR = (0.88 + Math.cos(elapsedTime * 54) * 0.26) * turboScale;
      this.rig.leftFlame.scale.set(isMegaTurbo ? 1.3 : 1, isMegaTurbo ? 1.3 : 1, flickerL);
      this.rig.rightFlame.scale.set(isMegaTurbo ? 1.3 : 1, isMegaTurbo ? 1.3 : 1, flickerR);
    }

    // Energy shield dome visibility & pulse
    const showShield = this.hasShield || this.invulnTimer > 0 || isMegaTurbo;
    this.rig.shieldMesh.visible = showShield;
    if (showShield) {
      const shieldMat = this.rig.shieldMesh.material as THREE.MeshBasicMaterial;
      shieldMat.color.setHex(isMegaTurbo ? 0xffd166 : 0x38bdf8);
      shieldMat.opacity = isMegaTurbo
        ? 0.28 + Math.sin(elapsedTime * 14) * 0.08
        : this.invulnTimer > 0 && !this.hasShield
          ? 0.14 + Math.abs(Math.sin(elapsedTime * 18)) * 0.22
          : 0.24 + Math.sin(elapsedTime * 5) * 0.06;
      this.rig.shieldMesh.rotation.y += clampedDt * (isMegaTurbo ? 2.4 : 1.1);
    }

    // Subtle underglow & Nova hypercar aura pulse
    if (this.rig.underglow.visible) {
      this.rig.underglowMat.opacity = isMegaTurbo
        ? 1.0
        : this.isNitroActive
          ? 0.92
          : this.isDrifting
            ? 0.82
            : 0.62;
    }
    if (this.rig.auraMesh) {
      const auraMat = this.rig.auraMesh.material as THREE.MeshBasicMaterial;
      const s = 1 + Math.sin(elapsedTime * (isMegaTurbo ? 12 : 4)) * (isMegaTurbo ? 0.12 : 0.05);
      this.rig.auraMesh.scale.set(0.86 * s, 1, 1.34 * s);
      auraMat.opacity = (isMegaTurbo ? 0.72 : this.isNitroActive ? 0.58 : 0.34) + Math.sin(elapsedTime * 6) * 0.08;
    }

    // Update & emit rear tire skid marks + tire smoke puffs (grounded only)
    const hardTurn = Math.abs(this._lateralVel) > 13.5 && this.speed > 56;
    const hardBrake = this.isBraking && this.speed > 32;
    const tireSlipActive = !this.isAirborne && (this.isDrifting || hardTurn || hardBrake);
    this.updateSkidMarks(clampedDt, tireSlipActive);
    this.updateTireSmoke(clampedDt, tireSlipActive);

    const distanceDelta = this.speed * clampedDt;
    const speedKmh = Math.round(this.speed * SPEED_TO_KMH);
    const speedRatio = Math.min(
      1.35,
      Math.max(0, this.speed / (PHYSICS.maxNormalSpeed * PHYSICS.nitroMultiplier))
    );

    this._stepResult.distanceDelta = distanceDelta;
    this._stepResult.speedKmh = speedKmh;
    this._stepResult.speedRatio = speedRatio;
    this._stepResult.isDrifting = this.isDrifting;
    this._stepResult.isNitroActive = this.isNitroActive;
    this._stepResult.isMegaTurbo = isMegaTurbo;
    this._stepResult.isBraking = this.isBraking;
    this._stepResult.driftAngle = this.driftAngle;
    this._stepResult.nitroJustStarted = nitroJustStarted;
    this._stepResult.justLanded = justLanded;
    return this._stepResult;
  }

  getHalfExtents(): { halfW: number; halfL: number } {
    return this._halfExtents;
  }

  private updateSkidMarks(dt: number, emitting: boolean): void {
    const dz = this.speed * dt;
    let dirty = false;

    for (let i = 0; i < this._skidSlots.length; i++) {
      const s = this._skidSlots[i]!;
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      s.z += dz;
      if (s.age >= SKID_MAX_AGE || s.z > DESPAWN_Z) {
        s.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this._skidMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      const life = 1 - s.age / SKID_MAX_AGE;
      this._dummy.position.set(s.x, 0.026, s.z);
      this._dummy.rotation.set(0, s.yaw, 0);
      this._dummy.scale.set(life * 0.9 + 0.1, 1, 1);
      this._dummy.updateMatrix();
      this._skidMesh.setMatrixAt(i, this._dummy.matrix);
    }

    if (emitting) {
      this._skidDistAccum += dz;
      if (this._skidDistAccum >= SKID_SPAWN_DIST) {
        this._skidDistAccum = 0;
        const cosY = Math.cos(this._bodyYaw);
        const sinY = Math.sin(this._bodyYaw);
        const baseZ = PLAYER_Z + REAR_WHEEL_Z * cosY;
        const offsetX = REAR_WHEEL_Z * sinY;

        for (const side of [-1, 1] as const) {
          const idx = this._skidCursor;
          this._skidCursor = (this._skidCursor + 1) % this._skidSlots.length;
          const s = this._skidSlots[idx]!;
          s.active = true;
          s.x = this.x + side * REAR_WHEEL_X * cosY + offsetX;
          s.z = baseZ - side * REAR_WHEEL_X * sinY;
          s.yaw = this._bodyYaw;
          s.age = 0;
          this._dummy.position.set(s.x, 0.026, s.z);
          this._dummy.rotation.set(0, s.yaw, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this._skidMesh.setMatrixAt(idx, this._dummy.matrix);
          dirty = true;
        }
      }
    } else {
      this._skidDistAccum = SKID_SPAWN_DIST;
    }

    if (dirty) {
      this._skidMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateTireSmoke(dt: number, emitting: boolean): void {
    const dz = this.speed * dt * 0.72;
    let dirty = false;

    for (let i = 0; i < this._smokeSlots.length; i++) {
      const p = this._smokeSlots[i]!;
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= SMOKE_MAX_AGE || p.z > DESPAWN_Z) {
        p.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this._smokeMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += dz;
      const t = p.age / SMOKE_MAX_AGE;
      const scale = (0.55 + t * 1.15) * (1 - t * 0.65);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(scale, scale, 1);
      this._dummy.updateMatrix();
      this._smokeMesh.setMatrixAt(i, this._dummy.matrix);
    }

    if (emitting) {
      this._smokeTimer -= dt;
      if (this._smokeTimer <= 0) {
        this._smokeTimer = this.isDrifting ? 0.042 : 0.085;
        const cosY = Math.cos(this._bodyYaw);
        const sinY = Math.sin(this._bodyYaw);
        for (const side of [-1, 1] as const) {
          const idx = this._smokeCursor;
          this._smokeCursor = (this._smokeCursor + 1) % this._smokeSlots.length;
          const p = this._smokeSlots[idx]!;
          p.active = true;
          p.x = this.x + side * REAR_WHEEL_X * cosY + REAR_WHEEL_Z * sinY;
          p.y = 0.24;
          p.z = PLAYER_Z + REAR_WHEEL_Z * cosY - side * REAR_WHEEL_X * sinY;
          p.vx = side * 0.9 - this._lateralVel * 0.14;
          p.vy = 1.15 + Math.random() * 0.55;
          p.age = 0;
          this._dummy.position.set(p.x, p.y, p.z);
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.set(0.55, 0.55, 1);
          this._dummy.updateMatrix();
          this._smokeMesh.setMatrixAt(idx, this._dummy.matrix);
          dirty = true;
        }
      }
    } else {
      this._smokeTimer = 0;
    }

    if (dirty) {
      this._smokeMesh.instanceMatrix.needsUpdate = true;
    }
  }
}

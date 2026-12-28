import * as THREE from 'three';
import type { CameraMode } from '../config/constants';

const CHASE_BASE_FOV = 60;
const CHASE_MAX_NORMAL_FOV = 68;
const CHASE_NITRO_FOV = 80;

const HOOD_BASE_FOV = 64;
const HOOD_MAX_NORMAL_FOV = 72;
const HOOD_NITRO_FOV = 82;

export class CameraRig {
  private readonly _camera: THREE.PerspectiveCamera;
  private _mode: CameraMode = 'chase';
  private _currentX = 0;
  private _currentY = 0;
  private _currentFov = CHASE_BASE_FOV;
  private _currentRoll = 0;
  private _shakeTimer = 0;
  private _speedVibTimer = 0;

  constructor(camera: THREE.PerspectiveCamera) {
    this._camera = camera;
    this.reset();
  }

  setMode(mode: CameraMode): void {
    this._mode = mode;
  }

  getMode(): CameraMode {
    return this._mode;
  }

  reset(): void {
    this._currentX = 0;
    this._currentY = 0;
    this._currentFov = this._mode === 'hood' ? HOOD_BASE_FOV : CHASE_BASE_FOV;
    this._currentRoll = 0;
    this._shakeTimer = 0;
    this._speedVibTimer = 0;

    this._camera.fov = this._currentFov;
    if (this._mode === 'hood') {
      this._camera.position.set(0, 1.18, -0.15);
      this._camera.lookAt(0, 0.92, -32);
    } else {
      this._camera.position.set(0, 3.45, 7.6);
      this._camera.lookAt(0, 1.15, -24);
    }
    this._camera.rotation.z = 0;
    this._camera.updateProjectionMatrix();
  }

  /**
   * Smooth cinematic sweep from front-quarter showroom angle to chase view during 3-2-1-GO countdown.
   */
  updateCountdown(progress01: number, playerX: number): void {
    const t = Math.max(0, Math.min(1, progress01));
    const ease = t * t * (3 - 2 * t);
    const angle = (1 - ease) * Math.PI * 0.62;
    const radius = 6.2 + ease * 1.4;
    const camX = playerX * 0.68 + Math.sin(angle) * radius * (1 - ease * 0.65);
    const camZ = 1.6 + Math.cos(angle) * radius * (1 - ease * 0.35) + ease * 2.1;
    const targetCamX = camX * (1 - ease) + playerX * 0.68 * ease;
    const targetCamZ = camZ * (1 - ease) + 7.6 * ease;
    const camY = (2.35 + Math.sin(t * Math.PI) * 0.6) * (1 - ease) + 3.45 * ease;
    const lookZ = -2 * (1 - ease) + -24 * ease;

    this._camera.fov = CHASE_BASE_FOV + 4 * (1 - ease);
    this._camera.updateProjectionMatrix();
    this._camera.position.set(targetCamX, camY, targetCamZ);
    this._camera.lookAt(playerX * (1 - ease * 0.32), 1.05 + 0.1 * ease, lookZ);
    this._camera.rotation.z = 0;
  }

  update(
    dt: number,
    playerX: number,
    speedRatio: number,
    driftAngle: number,
    isNitro: boolean,
    crashShake: number,
    playerY = 0,
    isMegaTurbo = false
  ): void {
    const clampedDt = dt > 0 ? dt : 0;
    const clampedSpeed = Math.max(0, Math.min(1.5, speedRatio));
    const isAirborne = playerY > 0.05;
    const targetY = isAirborne ? playerY * 0.6 : 0;
    const yAlpha = 1 - Math.exp(-12 * clampedDt);
    this._currentY += (targetY - this._currentY) * yAlpha;
    const airFovKick = isAirborne ? Math.min(5, playerY * 2.5) : 0;
    const turboFovKick = isMegaTurbo ? 6.5 : 0;

    // Subtle road/engine vibration at high speeds
    this._speedVibTimer += clampedDt;
    const vibStrength =
      (clampedSpeed > 0.55 ? (clampedSpeed - 0.55) * 0.028 : 0) + (isMegaTurbo ? 0.026 : 0);
    const vibX = Math.sin(this._speedVibTimer * 39) * vibStrength;
    const vibY = Math.cos(this._speedVibTimer * 51) * vibStrength * 0.7;

    // Damped close-call / crash shake (zero allocations)
    let shakeX = 0;
    let shakeY = 0;
    if (crashShake > 0.001) {
      this._shakeTimer += clampedDt;
      const amp = crashShake * 0.42;
      shakeX = Math.sin(this._shakeTimer * 57) * amp;
      shakeY = Math.cos(this._shakeTimer * 43) * amp * 0.7;
    } else {
      this._shakeTimer = 0;
    }

    if (this._mode === 'hood') {
      // Tight hood-mounted follow right above the sculpted hood
      const followAlpha = 1 - Math.exp(-32 * clampedDt);
      this._currentX += (playerX - this._currentX) * followAlpha;

      const targetFov =
        (isNitro
          ? HOOD_NITRO_FOV
          : HOOD_BASE_FOV + Math.min(1, clampedSpeed) * (HOOD_MAX_NORMAL_FOV - HOOD_BASE_FOV)) +
        airFovKick +
        turboFovKick;
      const fovAlpha = 1 - Math.exp(-7 * clampedDt);
      this._currentFov += (targetFov - this._currentFov) * fovAlpha;
      if (Math.abs(this._camera.fov - this._currentFov) > 0.01) {
        this._camera.fov = this._currentFov;
        this._camera.updateProjectionMatrix();
      }

      const targetRoll = Math.max(-0.08, Math.min(0.08, -driftAngle * 0.11));
      const rollAlpha = 1 - Math.exp(-11 * clampedDt);
      this._currentRoll += (targetRoll - this._currentRoll) * rollAlpha;

      this._camera.position.set(
        this._currentX + shakeX + vibX * 0.7,
        1.16 + this._currentY + shakeY + vibY,
        -0.16
      );
      this._camera.lookAt(
        this._currentX - driftAngle * 2.2 + shakeX * 0.35,
        0.9 + this._currentY * 0.55,
        -32
      );
      this._camera.rotation.z += this._currentRoll;
      return;
    }

    // Cinematic low-slung chase camera
    const targetX = playerX * 0.68;
    const followAlpha = 1 - Math.exp(-10 * clampedDt);
    this._currentX += (targetX - this._currentX) * followAlpha;

    const targetFov =
      (isNitro
        ? CHASE_NITRO_FOV
        : CHASE_BASE_FOV + Math.min(1, clampedSpeed) * (CHASE_MAX_NORMAL_FOV - CHASE_BASE_FOV)) +
      airFovKick +
      turboFovKick;
    const fovAlpha = 1 - Math.exp(-6.5 * clampedDt);
    this._currentFov += (targetFov - this._currentFov) * fovAlpha;
    if (Math.abs(this._camera.fov - this._currentFov) > 0.01) {
      this._camera.fov = this._currentFov;
      this._camera.updateProjectionMatrix();
    }

    const targetRoll = Math.max(-0.12, Math.min(0.12, -driftAngle * 0.16));
    const rollAlpha = 1 - Math.exp(-9 * clampedDt);
    this._currentRoll += (targetRoll - this._currentRoll) * rollAlpha;

    const camY = 3.45 - Math.min(1, clampedSpeed) * 0.24 + this._currentY + shakeY + vibY;
    const camZ = 7.6 - Math.min(1, clampedSpeed) * 0.36;

    this._camera.position.set(this._currentX + shakeX + vibX, camY, camZ);
    this._camera.lookAt(this._currentX * 0.85, 1.15 + this._currentY * 0.45, -24);
    this._camera.rotation.z += this._currentRoll;
  }
}

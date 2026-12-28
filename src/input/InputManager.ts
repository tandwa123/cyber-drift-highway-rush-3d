import {
  SENSITIVITY_MULT,
  type SteeringMode,
  type SteeringSensitivity,
} from '../config/constants';
import type { InputState } from '../game/GameState';
import { GyroControls } from './GyroControls';
import { KeyboardControls } from './KeyboardControls';
import { TouchControls } from './TouchControls';

/**
 * Combines keyboard, multi-touch, and optional gyroscope tilt controls into a single pre-allocated InputState.
 */
export class InputManager {
  private readonly keyboard: KeyboardControls;
  private readonly touch: TouchControls;
  private readonly gyro: GyroControls;
  private steeringMode: SteeringMode = 'split-edge';
  private sensitivity: SteeringSensitivity = 'normal';
  private gameplayActive = false;
  private readonly state: InputState = {
    steer: 0,
    drift: false,
    nitro: false,
    brake: false,
  };

  constructor(uiRoot: HTMLElement, onPauseToggle?: () => void) {
    this.keyboard = new KeyboardControls(onPauseToggle);
    this.touch = new TouchControls(uiRoot);
    this.gyro = new GyroControls();
  }

  public setPauseCallback(cb: () => void): void {
    this.keyboard.setPauseCallback(cb);
  }

  public setCameraCallback(cb: () => void): void {
    this.keyboard.setCameraCallback(cb);
  }

  public setSteeringMode(mode: SteeringMode): void {
    this.steeringMode = mode;
    this.touch.setSteeringMode(mode);
    this.gyro.setEnabled(this.gameplayActive && mode === 'gyro');
  }

  public getSteeringMode(): SteeringMode {
    return this.steeringMode;
  }

  public setSensitivity(mode: SteeringSensitivity): void {
    this.sensitivity = mode;
  }

  public getSensitivity(): SteeringSensitivity {
    return this.sensitivity;
  }

  public async requestGyroPermission(): Promise<boolean> {
    return this.gyro.requestPermissionIfNeeded();
  }

  public calibrateGyro(): void {
    this.gyro.calibrate();
  }

  public setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    this.keyboard.setGameplayActive(active);
    this.touch.setVisible(active);
    this.touch.setSteeringMode(this.steeringMode);
    this.gyro.setEnabled(active && this.steeringMode === 'gyro');
  }

  public reset(): void {
    this.keyboard.reset();
    this.touch.reset();
    this.gyro.reset();
    this.state.steer = 0;
    this.state.drift = false;
    this.state.nitro = false;
    this.state.brake = false;
  }

  public getState(): InputState {
    const kb = this.keyboard.getInput();
    const tc = this.touch.getInput();
    const gyroSteer = this.steeringMode === 'gyro' ? this.gyro.getSteer() : 0;
    const mult = SENSITIVITY_MULT[this.sensitivity];
    const combinedSteer = (kb.steer + tc.steer + gyroSteer) * mult;
    this.state.steer = combinedSteer < -1 ? -1 : combinedSteer > 1 ? 1 : combinedSteer;
    this.state.drift = kb.drift || tc.drift;
    this.state.nitro = kb.nitro || tc.nitro;
    this.state.brake = kb.brake || tc.brake;
    return this.state;
  }

  public dispose(): void {
    this.keyboard.dispose();
    this.touch.dispose();
    this.gyro.dispose();
  }
}

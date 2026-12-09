const DEADZONE_DEG = 3.5;
const MAX_TILT_DEG = 26;

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/**
 * Optional DeviceOrientation tilt steering with deadzone, landscape axis awareness,
 * and automatic center calibration.
 */
export class GyroControls {
  private enabled = false;
  private listening = false;
  private rawTilt = 0;
  private baselineTilt: number | null = null;
  private steerValue = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.startListening();
      this.calibrate();
    } else {
      this.stopListening();
      this.steerValue = 0;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public calibrate(): void {
    this.baselineTilt = null;
  }

  public async requestPermissionIfNeeded(): Promise<boolean> {
    try {
      const ctor = window.DeviceOrientationEvent as unknown as
        | DeviceOrientationEventWithPermission
        | undefined;
      if (ctor && typeof ctor.requestPermission === 'function') {
        const result = await ctor.requestPermission();
        return result === 'granted';
      }
      return true;
    } catch {
      return false;
    }
  }

  public getSteer(): number {
    return this.enabled ? this.steerValue : 0;
  }

  public reset(): void {
    this.steerValue = 0;
    this.baselineTilt = null;
  }

  public dispose(): void {
    this.stopListening();
    this.enabled = false;
    this.steerValue = 0;
  }

  private startListening(): void {
    if (this.listening) return;
    window.addEventListener('deviceorientation', this.handleOrientation);
    this.listening = true;
  }

  private stopListening(): void {
    if (!this.listening) return;
    window.removeEventListener('deviceorientation', this.handleOrientation);
    this.listening = false;
  }

  private readonly handleOrientation = (event: DeviceOrientationEvent): void => {
    if (!this.enabled) return;

    const beta = event.beta ?? 0;
    const gamma = event.gamma ?? 0;
    const angle = this.getScreenAngle();

    let tilt = 0;
    if (angle === 90) {
      tilt = beta;
    } else if (angle === 270 || angle === -90) {
      tilt = -beta;
    } else {
      tilt = gamma;
    }

    this.rawTilt = tilt;
    if (this.baselineTilt === null) {
      // Gently anchor around neutral flat-ish tilt without extreme initial offset
      this.baselineTilt = Math.max(-18, Math.min(18, this.rawTilt));
    }

    const delta = this.rawTilt - this.baselineTilt;
    const absDelta = Math.abs(delta);
    if (absDelta <= DEADZONE_DEG) {
      this.steerValue = 0;
      return;
    }

    const effective = (absDelta - DEADZONE_DEG) / (MAX_TILT_DEG - DEADZONE_DEG);
    const clamped = effective > 1 ? 1 : effective;
    this.steerValue = delta > 0 ? clamped : -clamped;
  };

  private getScreenAngle(): number {
    if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
      return window.screen.orientation.angle;
    }
    const legacy = (window as unknown as { orientation?: number }).orientation;
    return typeof legacy === 'number' ? legacy : 90;
  }
}

import { Haptics, ImpactStyle } from '@capacitor/haptics';

/**
 * Lightweight wrapper around @capacitor/haptics with safe browser no-ops.
 */
export class HapticsService {
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public light(): void {
    this.impact(ImpactStyle.Light);
  }

  public medium(): void {
    this.impact(ImpactStyle.Medium);
  }

  public heavy(): void {
    this.impact(ImpactStyle.Heavy);
  }

  private impact(style: ImpactStyle): void {
    if (!this.enabled) return;
    try {
      void Haptics.impact({ style }).catch(() => {
        // No-op when Haptics is unavailable (desktop browser / unsupported device)
      });
    } catch {
      // Ignore synchronous errors
    }
  }
}

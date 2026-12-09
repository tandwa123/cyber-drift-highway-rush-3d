export interface AdService {
  showBanner(): Promise<void>;
  hideBanner(): Promise<void>;
  showRewardedRevive(): Promise<boolean>;
  showRewardedDoubleCoins(): Promise<boolean>;
}

/**
 * Development & testing AdService provider with zero intrusive pop-ups.
 * Swap with a Capacitor AdMob provider before Play Store production release.
 */
export class MockAdProvider implements AdService {
  private bannerVisible = false;

  public async showBanner(): Promise<void> {
    this.bannerVisible = true;
  }

  public async hideBanner(): Promise<void> {
    this.bannerVisible = false;
  }

  public isBannerVisible(): boolean {
    return this.bannerVisible;
  }

  public async showRewardedRevive(): Promise<boolean> {
    return true;
  }

  public async showRewardedDoubleCoins(): Promise<boolean> {
    return true;
  }
}

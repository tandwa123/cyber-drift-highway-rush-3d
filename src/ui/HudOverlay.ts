import type { CameraMode } from '../config/constants';
import type { RunSnapshot } from '../game/GameState';

/**
 * In-race heads-up display showing live score, distance, speed, nitro gauge,
 * active Magnet/Shield pills, drift combo, close-call popup toast, mission toast,
 * camera toggle, zone badge, run coins, pause, and FPS.
 */
export class HudOverlay {
  private readonly root: HTMLDivElement;
  private readonly camBtn: HTMLButtonElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly distEl: HTMLDivElement;
  private readonly zoneEl: HTMLDivElement;
  private readonly nitroWrapEl: HTMLDivElement;
  private readonly nitroFillEl: HTMLDivElement;
  private readonly nitroPctEl: HTMLSpanElement;
  private readonly magnetPillEl: HTMLDivElement;
  private readonly shieldPillEl: HTMLDivElement;
  private readonly turboPillEl: HTMLDivElement;
  private readonly blitzTimerEl: HTMLDivElement;
  private readonly countdownEl: HTMLDivElement;
  private readonly coinsEl: HTMLDivElement;
  private readonly speedPillEl: HTMLDivElement;
  private readonly speedEl: HTMLDivElement;
  private readonly fpsEl: HTMLDivElement;
  private readonly driftBadgeEl: HTMLDivElement;
  private readonly closeCallToastEl: HTMLDivElement;
  private readonly airTimeToastEl: HTMLDivElement;
  private readonly missionToastEl: HTMLDivElement;
  private readonly zoneBannerEl: HTMLDivElement;
  private readonly zoneBannerTagEl: HTMLDivElement;
  private readonly zoneBannerTitleEl: HTMLDivElement;
  private readonly zoneBannerSubEl: HTMLDivElement;
  private readonly bossAlertEl: HTMLDivElement;

  private closeCallTimerId: number | null = null;
  private airTimeTimerId: number | null = null;
  private missionTimerId: number | null = null;
  private zoneBannerTimerId: number | null = null;
  private lastScore = -1;
  private lastDist = -1;
  private lastSpeed = -1;
  private lastNitro = -1;
  private lastNitroActive = false;
  private lastBraking = false;
  private lastCoins = -1;
  private lastFps = -1;
  private lastZoneName = '';
  private lastDriftCombo = -1;
  private lastCameraMode: CameraMode | '' = '';
  private lastMagnetSecs = -1;
  private lastTurboSecs = -1;
  private lastBlitzTenths = -1;
  private lastShieldActive = false;

  constructor(container: HTMLElement, onPause: () => void, onToggleCamera: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'hud-overlay hidden';

    // Top HUD bar
    const topBar = document.createElement('div');
    topBar.className = 'hud-top-bar';

    // Left: Pause + Camera Toggle + Score/Distance
    const leftCluster = document.createElement('div');
    leftCluster.className = 'hud-left-cluster';

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'hud-pause-btn';
    pauseBtn.textContent = '||';
    pauseBtn.setAttribute('aria-label', 'Pause Race');
    pauseBtn.addEventListener('click', () => {
      onPause();
    });

    this.camBtn = document.createElement('button');
    this.camBtn.type = 'button';
    this.camBtn.className = 'hud-cam-btn';
    this.camBtn.textContent = 'CAM: CHASE';
    this.camBtn.setAttribute('aria-label', 'Toggle Camera Mode');
    this.camBtn.addEventListener('click', () => {
      onToggleCamera();
    });

    const scorePill = document.createElement('div');
    scorePill.className = 'hud-pill hud-score-block';
    this.scoreEl = document.createElement('div');
    this.scoreEl.className = 'hud-score-val';
    this.scoreEl.textContent = '0';
    this.distEl = document.createElement('div');
    this.distEl.className = 'hud-dist-val';
    this.distEl.textContent = '0 m';
    scorePill.append(this.scoreEl, this.distEl);

    leftCluster.append(pauseBtn, this.camBtn, scorePill);

    // Center: Zone/Stage indicator + Nitro meter + Power-up pills
    const centerCluster = document.createElement('div');
    centerCluster.className = 'hud-center-cluster';

    this.zoneEl = document.createElement('div');
    this.zoneEl.className = 'hud-zone-badge';
    this.zoneEl.textContent = 'NEON NIGHT CITY';

    this.nitroWrapEl = document.createElement('div');
    this.nitroWrapEl.className = 'nitro-meter-wrap';
    const nitroLabel = document.createElement('span');
    nitroLabel.className = 'nitro-label';
    nitroLabel.textContent = 'NITRO';
    const nitroTrack = document.createElement('div');
    nitroTrack.className = 'nitro-track';
    this.nitroFillEl = document.createElement('div');
    this.nitroFillEl.className = 'nitro-fill';
    nitroTrack.appendChild(this.nitroFillEl);
    this.nitroPctEl = document.createElement('span');
    this.nitroPctEl.className = 'nitro-pct';
    this.nitroPctEl.textContent = '50%';
    this.nitroWrapEl.append(nitroLabel, nitroTrack, this.nitroPctEl);

    const powerupRow = document.createElement('div');
    powerupRow.className = 'hud-powerup-row';

    this.blitzTimerEl = document.createElement('div');
    this.blitzTimerEl.className = 'hud-powerup-pill blitz-timer hidden';
    this.blitzTimerEl.textContent = '⏱ 60.0s';

    this.magnetPillEl = document.createElement('div');
    this.magnetPillEl.className = 'hud-powerup-pill magnet hidden';
    this.magnetPillEl.textContent = 'MAGNET 0s';

    this.shieldPillEl = document.createElement('div');
    this.shieldPillEl.className = 'hud-powerup-pill shield hidden';
    this.shieldPillEl.textContent = 'SHIELD ACTIVE';

    this.turboPillEl = document.createElement('div');
    this.turboPillEl.className = 'hud-powerup-pill turbo hidden';
    this.turboPillEl.textContent = 'MEGA TURBO 0s';

    powerupRow.append(this.blitzTimerEl, this.magnetPillEl, this.shieldPillEl, this.turboPillEl);
    centerCluster.append(this.zoneEl, this.nitroWrapEl, powerupRow);

    // Right: Coins + Speed + FPS
    const rightCluster = document.createElement('div');
    rightCluster.className = 'hud-right-cluster';

    const coinsPill = document.createElement('div');
    coinsPill.className = 'hud-pill hud-coins';
    this.coinsEl = document.createElement('div');
    this.coinsEl.textContent = '0 CR';
    coinsPill.appendChild(this.coinsEl);

    this.speedPillEl = document.createElement('div');
    this.speedPillEl.className = 'hud-pill hud-speed';
    this.speedEl = document.createElement('div');
    this.speedEl.innerHTML = '0<span>KM/H</span>';
    this.speedPillEl.appendChild(this.speedEl);

    const fpsPill = document.createElement('div');
    fpsPill.className = 'hud-pill hud-fps';
    this.fpsEl = document.createElement('div');
    this.fpsEl.textContent = '60 FPS';
    fpsPill.appendChild(this.fpsEl);

    rightCluster.append(coinsPill, this.speedPillEl, fpsPill);

    topBar.append(leftCluster, centerCluster, rightCluster);

    // Centered 3-2-1-GO! Countdown display
    this.countdownEl = document.createElement('div');
    this.countdownEl.className = 'countdown-overlay hidden';
    this.countdownEl.textContent = '3';

    // Top-center Mission Complete Toast
    this.missionToastEl = document.createElement('div');
    this.missionToastEl.className = 'mission-toast';
    this.missionToastEl.textContent = 'MISSION COMPLETE! +250 CR';

    // Boss laser lane warning pill
    this.bossAlertEl = document.createElement('div');
    this.bossAlertEl.className = 'boss-alert-pill hidden';
    this.bossAlertEl.textContent = '⚠ LASER LOCK — LANE 2';

    // Cinematic Zone Entry Banner
    this.zoneBannerEl = document.createElement('div');
    this.zoneBannerEl.className = 'zone-entry-banner';
    this.zoneBannerTagEl = document.createElement('div');
    this.zoneBannerTagEl.className = 'zone-banner-tag';
    this.zoneBannerTagEl.textContent = 'ZONE 01 // SECTOR';
    this.zoneBannerTitleEl = document.createElement('div');
    this.zoneBannerTitleEl.className = 'zone-banner-title';
    this.zoneBannerTitleEl.textContent = 'NEON NIGHT CITY';
    this.zoneBannerSubEl = document.createElement('div');
    this.zoneBannerSubEl.className = 'zone-banner-sub';
    this.zoneBannerSubEl.textContent = 'CYAN METROPOLIS';
    this.zoneBannerEl.append(this.zoneBannerTagEl, this.zoneBannerTitleEl, this.zoneBannerSubEl);

    // Callouts (Drift combo + Air Time / Takedown + Near Miss popup)
    const callouts = document.createElement('div');
    callouts.className = 'hud-callouts';

    this.driftBadgeEl = document.createElement('div');
    this.driftBadgeEl.className = 'drift-badge hidden';
    this.driftBadgeEl.textContent = 'x2 DRIFT!';

    this.airTimeToastEl = document.createElement('div');
    this.airTimeToastEl.className = 'airtime-toast';
    this.airTimeToastEl.textContent = 'AIR TIME! +100% NITRO';

    this.closeCallToastEl = document.createElement('div');
    this.closeCallToastEl.className = 'nearmiss-toast';
    this.closeCallToastEl.textContent = 'NEAR MISS! +50';

    callouts.append(this.driftBadgeEl, this.airTimeToastEl, this.closeCallToastEl);

    this.root.append(
      topBar,
      this.countdownEl,
      this.missionToastEl,
      this.bossAlertEl,
      this.zoneBannerEl,
      callouts
    );
    container.appendChild(this.root);
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.driftBadgeEl.classList.add('hidden');
      this.airTimeToastEl.classList.remove('show');
      this.closeCallToastEl.classList.remove('show', 'adrenaline');
      this.missionToastEl.classList.remove('show');
      this.zoneBannerEl.classList.remove('show');
      this.bossAlertEl.classList.add('hidden');
      this.countdownEl.classList.add('hidden');
    }
  }

  public update(snapshot: RunSnapshot): void {
    const score = Math.floor(snapshot.score);
    if (score !== this.lastScore) {
      this.lastScore = score;
      this.scoreEl.textContent = score.toLocaleString();
    }

    const dist = Math.floor(snapshot.distanceMeters);
    if (dist !== this.lastDist) {
      this.lastDist = dist;
      this.distEl.textContent = `${dist.toLocaleString()} m`;
    }

    const speed = Math.round(snapshot.speedKmh);
    if (speed !== this.lastSpeed) {
      this.lastSpeed = speed;
      this.speedEl.innerHTML = `${speed}<span>KM/H</span>`;
    }

    const nitro = Math.max(0, Math.min(100, Math.round(snapshot.nitro)));
    if (nitro !== this.lastNitro) {
      this.lastNitro = nitro;
      this.nitroFillEl.style.width = `${nitro}%`;
      this.nitroPctEl.textContent = `${nitro}%`;
    }

    if (snapshot.isNitroActive !== this.lastNitroActive) {
      this.lastNitroActive = snapshot.isNitroActive;
      this.nitroWrapEl.classList.toggle('active', snapshot.isNitroActive);
    }

    if (snapshot.isBraking !== this.lastBraking) {
      this.lastBraking = snapshot.isBraking;
      this.speedPillEl.classList.toggle('braking', snapshot.isBraking);
    }

    const coins = Math.floor(snapshot.coinsRun);
    if (coins !== this.lastCoins) {
      this.lastCoins = coins;
      this.coinsEl.textContent = `${coins} CR`;
    }

    const fps = Math.max(0, Math.round(snapshot.fps));
    if (fps !== this.lastFps) {
      this.lastFps = fps;
      this.fpsEl.textContent = `${fps} FPS`;
    }

    const zoneLabel = snapshot.isBlitzMode
      ? `⚡ BLITZ • KO: ${snapshot.takedownsRun}`
      : snapshot.activeStageId && snapshot.stageTargetDist > 0
        ? `STAGE ${snapshot.activeStageId}: ${dist.toLocaleString()} / ${snapshot.stageTargetDist.toLocaleString()}m`
        : snapshot.zoneName;
    if (zoneLabel !== this.lastZoneName) {
      this.lastZoneName = zoneLabel;
      this.zoneEl.textContent = zoneLabel;
    }

    if (snapshot.cameraMode !== this.lastCameraMode) {
      this.lastCameraMode = snapshot.cameraMode;
      this.camBtn.textContent = snapshot.cameraMode === 'hood' ? 'CAM: HOOD' : 'CAM: CHASE';
      this.camBtn.classList.toggle('hood-active', snapshot.cameraMode === 'hood');
    }

    const blitzTenths = snapshot.isBlitzMode
      ? Math.max(0, Math.ceil(snapshot.blitzTimeRemaining * 10))
      : -1;
    if (blitzTenths !== this.lastBlitzTenths) {
      this.lastBlitzTenths = blitzTenths;
      if (blitzTenths >= 0) {
        this.blitzTimerEl.textContent = `⏱ ${(blitzTenths / 10).toFixed(1)}s`;
        this.blitzTimerEl.classList.remove('hidden');
        this.blitzTimerEl.classList.toggle('urgent', blitzTenths <= 100);
      } else {
        this.blitzTimerEl.classList.add('hidden');
        this.blitzTimerEl.classList.remove('urgent');
      }
    }

    const magnetSecs = snapshot.magnetRemaining > 0 ? Math.ceil(snapshot.magnetRemaining) : 0;
    if (magnetSecs !== this.lastMagnetSecs) {
      this.lastMagnetSecs = magnetSecs;
      if (magnetSecs > 0) {
        this.magnetPillEl.textContent = `MAGNET ${magnetSecs}s`;
        this.magnetPillEl.classList.remove('hidden');
      } else {
        this.magnetPillEl.classList.add('hidden');
      }
    }

    const turboSecs = snapshot.megaTurboRemaining > 0 ? Math.ceil(snapshot.megaTurboRemaining) : 0;
    if (turboSecs !== this.lastTurboSecs) {
      this.lastTurboSecs = turboSecs;
      if (turboSecs > 0) {
        this.turboPillEl.textContent = `TURBO ${turboSecs}s`;
        this.turboPillEl.classList.remove('hidden');
      } else {
        this.turboPillEl.classList.add('hidden');
      }
    }

    if (snapshot.shieldActive !== this.lastShieldActive) {
      this.lastShieldActive = snapshot.shieldActive;
      this.shieldPillEl.classList.toggle('hidden', !snapshot.shieldActive);
    }

    const comboDisplay = snapshot.isDrifting && snapshot.driftCombo >= 1 ? snapshot.driftCombo : 0;
    if (comboDisplay !== this.lastDriftCombo) {
      this.lastDriftCombo = comboDisplay;
      if (comboDisplay > 0) {
        this.driftBadgeEl.textContent = `x${comboDisplay} DRIFT!`;
        this.driftBadgeEl.classList.remove('hidden');
      } else {
        this.driftBadgeEl.classList.add('hidden');
      }
    }
  }

  public showCountdown(text: string | null, isGo = false): void {
    if (!text) {
      this.countdownEl.classList.add('hidden');
      return;
    }
    this.countdownEl.textContent = text;
    this.countdownEl.classList.remove('hidden', 'go', 'pop');
    void this.countdownEl.offsetWidth;
    this.countdownEl.classList.add('pop');
    if (isGo) {
      this.countdownEl.classList.add('go');
    }
  }

  public showCloseCallToast(combo: number, count = 1, bonusCr = 0): void {
    const safeCombo = Math.max(1, Math.floor(combo));
    const bonus = 50 * safeCombo * Math.max(1, count);
    const crSuffix = bonusCr > 0 ? ` • +${bonusCr} CR` : '';
    this.closeCallToastEl.textContent =
      safeCombo > 1
        ? `NEAR MISS! x${safeCombo} +${bonus}${crSuffix}`
        : `NEAR MISS! +${bonus}${crSuffix}`;

    this.closeCallToastEl.classList.remove('show', 'adrenaline');
    void this.closeCallToastEl.offsetWidth;
    this.closeCallToastEl.classList.add('show');
    if (safeCombo >= 2) {
      this.closeCallToastEl.classList.add('adrenaline');
    }

    if (this.closeCallTimerId !== null) {
      window.clearTimeout(this.closeCallTimerId);
    }
    this.closeCallTimerId = window.setTimeout(() => {
      this.closeCallToastEl.classList.remove('show', 'adrenaline');
      this.closeCallTimerId = null;
    }, 1150);
  }

  public showAirTimeToast(message = 'AIR TIME! +100% NITRO'): void {
    this.airTimeToastEl.textContent = message;
    this.airTimeToastEl.classList.remove('show', 'takedown');
    void this.airTimeToastEl.offsetWidth;
    this.airTimeToastEl.classList.add('show');

    if (this.airTimeTimerId !== null) {
      window.clearTimeout(this.airTimeTimerId);
    }
    this.airTimeTimerId = window.setTimeout(() => {
      this.airTimeToastEl.classList.remove('show', 'takedown');
      this.airTimeTimerId = null;
    }, 1350);
  }

  public showTakedownToast(bonusCr = 150, count = 1): void {
    const total = bonusCr * Math.max(1, count);
    this.airTimeToastEl.textContent =
      count > 1 ? `TAKEDOWN! x${count} +${total} CR` : `TAKEDOWN! +${total} CR`;
    this.airTimeToastEl.classList.remove('show', 'takedown');
    void this.airTimeToastEl.offsetWidth;
    this.airTimeToastEl.classList.add('show', 'takedown');

    if (this.airTimeTimerId !== null) {
      window.clearTimeout(this.airTimeTimerId);
    }
    this.airTimeTimerId = window.setTimeout(() => {
      this.airTimeToastEl.classList.remove('show', 'takedown');
      this.airTimeTimerId = null;
    }, 1350);
  }

  public showMissionToast(title: string, rewardCoins: number): void {
    this.missionToastEl.textContent = `MISSION COMPLETE: ${title.toUpperCase()} (+${rewardCoins} CR)`;
    this.missionToastEl.classList.remove('show');
    void this.missionToastEl.offsetWidth;
    this.missionToastEl.classList.add('show');

    if (this.missionTimerId !== null) {
      window.clearTimeout(this.missionTimerId);
    }
    this.missionTimerId = window.setTimeout(() => {
      this.missionToastEl.classList.remove('show');
      this.missionTimerId = null;
    }, 2600);
  }

  public showZoneBanner(zoneIndex: number, name: string, subtitle: string): void {
    const padded = zoneIndex < 10 ? `0${zoneIndex}` : `${zoneIndex}`;
    this.zoneBannerTagEl.textContent = `ZONE ${padded} // SECTOR`;
    this.zoneBannerTitleEl.textContent = name;
    this.zoneBannerSubEl.textContent = subtitle;
    this.zoneBannerEl.classList.remove('show');
    void this.zoneBannerEl.offsetWidth;
    this.zoneBannerEl.classList.add('show');

    if (this.zoneBannerTimerId !== null) {
      window.clearTimeout(this.zoneBannerTimerId);
    }
    this.zoneBannerTimerId = window.setTimeout(() => {
      this.zoneBannerEl.classList.remove('show');
      this.zoneBannerTimerId = null;
    }, 2500);
  }

  public setBossAlert(active: boolean, laneNumber = -1, firing = false): void {
    if (!active || laneNumber < 0) {
      this.bossAlertEl.classList.add('hidden');
      this.bossAlertEl.classList.remove('firing');
      return;
    }
    this.bossAlertEl.classList.remove('hidden');
    this.bossAlertEl.classList.toggle('firing', firing);
    this.bossAlertEl.textContent = firing
      ? `⚡ LASER FIRING — LANE ${laneNumber + 1}!`
      : `⚠ LASER LOCK — LANE ${laneNumber + 1}`;
  }

  public showBossDodgeToast(points = 200): void {
    this.airTimeToastEl.textContent = `BOSS DODGE! +${Math.floor(points)}`;
    this.airTimeToastEl.classList.remove('show');
    void this.airTimeToastEl.offsetWidth;
    this.airTimeToastEl.classList.add('show');

    if (this.airTimeTimerId !== null) {
      window.clearTimeout(this.airTimeTimerId);
    }
    this.airTimeTimerId = window.setTimeout(() => {
      this.airTimeToastEl.classList.remove('show');
      this.airTimeTimerId = null;
    }, 1350);
  }

  public dispose(): void {
    if (this.closeCallTimerId !== null) {
      window.clearTimeout(this.closeCallTimerId);
      this.closeCallTimerId = null;
    }
    if (this.airTimeTimerId !== null) {
      window.clearTimeout(this.airTimeTimerId);
      this.airTimeTimerId = null;
    }
    if (this.missionTimerId !== null) {
      window.clearTimeout(this.missionTimerId);
      this.missionTimerId = null;
    }
    if (this.zoneBannerTimerId !== null) {
      window.clearTimeout(this.zoneBannerTimerId);
      this.zoneBannerTimerId = null;
    }
    this.root.remove();
  }
}

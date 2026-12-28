import type { MissionSlotState } from '../game/MissionManager';

export interface MainMenuCallbacks {
  onStart: () => void;
  onStartBlitz: () => void;
  onOpenStages: () => void;
  onOpenDaily: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
}

interface MissionRowRefs {
  row: HTMLDivElement;
  titleEl: HTMLSpanElement;
  rewardEl: HTMLSpanElement;
  progressEl: HTMLSpanElement;
  fillEl: HTMLDivElement;
}

/**
 * Open, zero-blur Main Menu layout that keeps the entire center viewport clear so the
 * live cruising 3D player car and Neon Night City highway shine right on first launch!
 */
export class MainMenu {
  private readonly root: HTMLDivElement;
  private readonly selectedCarEl: HTMLSpanElement;
  private readonly highScoreEl: HTMLSpanElement;
  private readonly totalCoinsEl: HTMLSpanElement;
  private readonly dailyDotEl: HTMLSpanElement;
  private readonly missionRows: MissionRowRefs[] = [];

  constructor(container: HTMLElement, callbacks: MainMenuCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'open-menu-overlay';

    // Top showroom strip: Logo + active car on left, Stats + Daily/Stages/Garage/Settings on right
    const topBar = document.createElement('div');
    topBar.className = 'menu-top-bar';

    const brandCol = document.createElement('div');
    brandCol.className = 'menu-brand';
    const title = document.createElement('h1');
    title.className = 'cyber-title menu-logo';
    title.textContent = 'CYBER DRIFT';
    const subRow = document.createElement('div');
    subRow.className = 'menu-sub-row';
    const subtitle = document.createElement('span');
    subtitle.className = 'menu-logo-sub';
    subtitle.textContent = 'HIGHWAY RUSH 3D';
    this.selectedCarEl = document.createElement('span');
    this.selectedCarEl.className = 'menu-car-badge';
    this.selectedCarEl.textContent = 'VIPER PULSE';
    subRow.append(subtitle, this.selectedCarEl);
    brandCol.append(title, subRow);

    const topRight = document.createElement('div');
    topRight.className = 'menu-top-right';

    const bestPill = document.createElement('div');
    bestPill.className = 'hud-pill menu-stat-pill';
    const bestLabel = document.createElement('span');
    bestLabel.className = 'menu-stat-lbl';
    bestLabel.textContent = 'BEST';
    this.highScoreEl = document.createElement('span');
    this.highScoreEl.className = 'menu-stat-val cyan';
    this.highScoreEl.textContent = '0';
    bestPill.append(bestLabel, this.highScoreEl);

    const coinsPill = document.createElement('div');
    coinsPill.className = 'hud-pill menu-stat-pill';
    const coinsLabel = document.createElement('span');
    coinsLabel.className = 'menu-stat-lbl';
    coinsLabel.textContent = 'CR';
    this.totalCoinsEl = document.createElement('span');
    this.totalCoinsEl.className = 'menu-stat-val gold';
    this.totalCoinsEl.textContent = '0';
    coinsPill.append(coinsLabel, this.totalCoinsEl);

    const dailyBtn = document.createElement('button');
    dailyBtn.type = 'button';
    dailyBtn.className = 'btn-secondary menu-nav-btn menu-daily-btn';
    dailyBtn.textContent = 'DAILY';
    this.dailyDotEl = document.createElement('span');
    this.dailyDotEl.className = 'daily-dot hidden';
    dailyBtn.appendChild(this.dailyDotEl);
    dailyBtn.addEventListener('click', () => callbacks.onOpenDaily());

    const stagesBtn = document.createElement('button');
    stagesBtn.type = 'button';
    stagesBtn.className = 'btn-secondary menu-nav-btn';
    stagesBtn.textContent = 'STAGES';
    stagesBtn.addEventListener('click', () => callbacks.onOpenStages());

    const garageBtn = document.createElement('button');
    garageBtn.type = 'button';
    garageBtn.className = 'btn-secondary menu-nav-btn';
    garageBtn.textContent = 'GARAGE';
    garageBtn.addEventListener('click', () => callbacks.onOpenGarage());

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn-secondary menu-nav-btn';
    settingsBtn.textContent = '⚙';
    settingsBtn.setAttribute('aria-label', 'Settings');
    settingsBtn.addEventListener('click', () => callbacks.onOpenSettings());

    topRight.append(bestPill, coinsPill, dailyBtn, stagesBtn, garageBtn, settingsBtn);
    topBar.append(brandCol, topRight);

    // Bottom strip: compact 3 missions on left + BLITZ 60s + PLAY CTA on right
    const bottomBar = document.createElement('div');
    bottomBar.className = 'menu-bottom-bar';

    const leftFooter = document.createElement('div');
    leftFooter.className = 'menu-missions-strip';

    const missionsList = document.createElement('div');
    missionsList.className = 'missions-list menu-missions-compact';
    for (let i = 0; i < 3; i++) {
      const refs = this.createMissionRow();
      this.missionRows.push(refs);
      missionsList.appendChild(refs.row);
    }

    const controlsHint = document.createElement('div');
    controlsHint.className = 'menu-controls-hint';
    controlsHint.textContent = '◀L / R▶ Edges • ⚡Nitro ↺Drift ■Brake  |  PC: A/D • Shift • Space • S';

    leftFooter.append(missionsList, controlsHint);

    const ctaGroup = document.createElement('div');
    ctaGroup.className = 'menu-cta-group';

    const blitzBtn = document.createElement('button');
    blitzBtn.type = 'button';
    blitzBtn.className = 'btn-secondary menu-blitz-cta';
    blitzBtn.innerHTML = '<span class="cta-main">⚡ BLITZ</span><span class="cta-sub">60s RUSH</span>';
    blitzBtn.addEventListener('click', () => callbacks.onStartBlitz());

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-primary menu-play-cta';
    startBtn.innerHTML = '<span class="cta-main">PLAY ▶</span><span class="cta-sub">ENDLESS</span>';
    startBtn.addEventListener('click', () => callbacks.onStart());

    ctaGroup.append(blitzBtn, startBtn);
    bottomBar.append(leftFooter, ctaGroup);
    this.root.append(topBar, bottomBar);
    container.appendChild(this.root);
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  public setStats(highScore: number, totalCoins: number): void {
    this.highScoreEl.textContent = Math.floor(highScore).toLocaleString();
    this.totalCoinsEl.textContent = Math.floor(totalCoins).toLocaleString();
  }

  public setSelectedCar(carName: string): void {
    this.selectedCarEl.textContent = carName.toUpperCase();
  }

  public setDailyBadge(hasReward: boolean): void {
    this.dailyDotEl.classList.toggle('hidden', !hasReward);
  }

  public setMissions(missions: readonly MissionSlotState[]): void {
    for (let i = 0; i < this.missionRows.length; i++) {
      const refs = this.missionRows[i]!;
      const slot = missions[i];
      if (!slot) {
        refs.row.classList.add('hidden');
        continue;
      }
      refs.row.classList.remove('hidden');
      const target = Math.max(1, slot.def.target);
      const prog = Math.min(target, Math.floor(slot.progress));
      const pct = Math.max(0, Math.min(100, Math.round((prog / target) * 100)));
      refs.titleEl.textContent = slot.def.title;
      refs.rewardEl.textContent = `+${slot.def.rewardCoins}`;
      refs.progressEl.textContent = `${prog.toLocaleString()}/${target.toLocaleString()}`;
      refs.fillEl.style.width = `${pct}%`;
    }
  }

  public dispose(): void {
    this.root.remove();
  }

  private createMissionRow(): MissionRowRefs {
    const row = document.createElement('div');
    row.className = 'mission-item menu-mission-chip';

    const top = document.createElement('div');
    top.className = 'mission-top';
    const titleEl = document.createElement('span');
    titleEl.className = 'mission-title';
    titleEl.textContent = 'Mission';
    const meta = document.createElement('span');
    meta.className = 'mission-meta';
    const progressEl = document.createElement('span');
    progressEl.className = 'mission-progress-text';
    progressEl.textContent = '0/0';
    const rewardEl = document.createElement('span');
    rewardEl.className = 'mission-reward';
    rewardEl.textContent = '+0';
    meta.append(progressEl, ' ', rewardEl);
    top.append(titleEl, meta);

    const track = document.createElement('div');
    track.className = 'mission-track';
    const fillEl = document.createElement('div');
    fillEl.className = 'mission-fill';
    track.appendChild(fillEl);

    row.append(top, track);
    return { row, titleEl, rewardEl, progressEl, fillEl };
  }
}

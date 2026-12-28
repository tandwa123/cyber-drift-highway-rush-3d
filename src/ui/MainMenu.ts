import type { MissionSlotState } from '../game/MissionManager';

export interface MainMenuCallbacks {
  onStart: () => void;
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
 * Title screen overlay with High Score, Total Coins, selected car badge,
 * 3 Active Missions panel, and START RACE / GARAGE / SETTINGS buttons.
 */
export class MainMenu {
  private readonly root: HTMLDivElement;
  private readonly selectedCarEl: HTMLDivElement;
  private readonly highScoreEl: HTMLDivElement;
  private readonly totalCoinsEl: HTMLDivElement;
  private readonly missionRows: MissionRowRefs[] = [];

  constructor(container: HTMLElement, callbacks: MainMenuCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'overlay-backdrop';

    const card = document.createElement('div');
    card.className = 'cyber-card menu-card';

    const title = document.createElement('h1');
    title.className = 'cyber-title';
    title.textContent = 'CYBER DRIFT: HIGHWAY RUSH 3D';

    this.selectedCarEl = document.createElement('div');
    this.selectedCarEl.className = 'menu-car-badge';
    this.selectedCarEl.textContent = 'DRIVING: VIPER-01 PULSE';

    const statsGrid = document.createElement('div');
    statsGrid.className = 'stat-grid';

    const highScoreBox = document.createElement('div');
    highScoreBox.className = 'stat-box';
    const highScoreLabel = document.createElement('div');
    highScoreLabel.className = 'stat-label';
    highScoreLabel.textContent = 'HIGH SCORE';
    this.highScoreEl = document.createElement('div');
    this.highScoreEl.className = 'stat-value cyan';
    this.highScoreEl.textContent = '0';
    highScoreBox.append(highScoreLabel, this.highScoreEl);

    const coinsBox = document.createElement('div');
    coinsBox.className = 'stat-box';
    const coinsLabel = document.createElement('div');
    coinsLabel.className = 'stat-label';
    coinsLabel.textContent = 'TOTAL COINS';
    this.totalCoinsEl = document.createElement('div');
    this.totalCoinsEl.className = 'stat-value gold';
    this.totalCoinsEl.textContent = '0';
    coinsBox.append(coinsLabel, this.totalCoinsEl);

    statsGrid.append(highScoreBox, coinsBox);

    // 3 Active Missions Panel
    const missionsPanel = document.createElement('div');
    missionsPanel.className = 'missions-panel';
    const missionsHeader = document.createElement('div');
    missionsHeader.className = 'missions-header';
    missionsHeader.textContent = 'ACTIVE MISSIONS';
    missionsPanel.appendChild(missionsHeader);

    const missionsList = document.createElement('div');
    missionsList.className = 'missions-list';
    for (let i = 0; i < 3; i++) {
      const refs = this.createMissionRow();
      this.missionRows.push(refs);
      missionsList.appendChild(refs.row);
    }
    missionsPanel.appendChild(missionsList);

    const controlsSummary = document.createElement('div');
    controlsSummary.className = 'controls-summary';
    controlsSummary.textContent =
      'Mobile: ◀/▶ Slide (Left) • ⚡Nitro / ↺Drift / ■Brake (Right)  |  PC: A/D • Shift • Space • S';

    const actionRow = document.createElement('div');
    actionRow.className = 'action-row';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-primary';
    startBtn.textContent = 'START RACE';
    startBtn.addEventListener('click', () => callbacks.onStart());

    const garageBtn = document.createElement('button');
    garageBtn.type = 'button';
    garageBtn.className = 'btn-secondary';
    garageBtn.textContent = 'GARAGE';
    garageBtn.addEventListener('click', () => callbacks.onOpenGarage());

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn-secondary';
    settingsBtn.textContent = 'SETTINGS';
    settingsBtn.addEventListener('click', () => callbacks.onOpenSettings());

    actionRow.append(startBtn, garageBtn, settingsBtn);
    card.append(
      title,
      this.selectedCarEl,
      statsGrid,
      missionsPanel,
      controlsSummary,
      actionRow
    );
    this.root.appendChild(card);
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
    this.selectedCarEl.textContent = `DRIVING: ${carName.toUpperCase()}`;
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
      refs.rewardEl.textContent = `+${slot.def.rewardCoins} CR`;
      refs.progressEl.textContent = `${prog.toLocaleString()}/${target.toLocaleString()}`;
      refs.fillEl.style.width = `${pct}%`;
    }
  }

  public dispose(): void {
    this.root.remove();
  }

  private createMissionRow(): MissionRowRefs {
    const row = document.createElement('div');
    row.className = 'mission-item';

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
    rewardEl.textContent = '+0 CR';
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

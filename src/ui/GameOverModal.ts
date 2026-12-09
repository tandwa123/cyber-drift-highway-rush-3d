import type { MissionDef } from '../config/missions';
import type { RunSnapshot } from '../game/GameState';
import type { MissionSlotState } from '../game/MissionManager';

export interface GameOverCallbacks {
  onRevive: () => void;
  onDoubleCoins: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

/**
 * Crash summary modal displaying Final Score, Distance, Near Misses,
 * Coins Earned, NEW BEST! badge, Watch Ad to Revive, 2x Coins, Mission status,
 * RESTART, and MAIN MENU actions.
 */
export class GameOverModal {
  private readonly root: HTMLDivElement;
  private readonly newBestEl: HTMLDivElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly distEl: HTMLDivElement;
  private readonly nearMissEl: HTMLDivElement;
  private readonly coinsEl: HTMLDivElement;
  private readonly missionSummaryEl: HTMLDivElement;
  private readonly reviveBtn: HTMLButtonElement;
  private readonly doubleCoinsBtn: HTMLButtonElement;

  constructor(container: HTMLElement, callbacks: GameOverCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'overlay-backdrop hidden';

    const card = document.createElement('div');
    card.className = 'cyber-card gameover-card';

    const title = document.createElement('h2');
    title.className = 'cyber-title';
    title.textContent = 'SYSTEM CRASH';

    this.newBestEl = document.createElement('div');
    this.newBestEl.className = 'new-best-badge hidden';
    this.newBestEl.textContent = 'NEW BEST!';

    const statsGrid = document.createElement('div');
    statsGrid.className = 'stat-grid stat-grid-4';

    const scoreBox = this.createStatBox('FINAL SCORE', 'cyan');
    this.scoreEl = scoreBox.valueEl;

    const distBox = this.createStatBox('DISTANCE', '');
    this.distEl = distBox.valueEl;

    const missBox = this.createStatBox('CLOSE CALLS', 'magenta');
    this.nearMissEl = missBox.valueEl;

    const coinsBox = this.createStatBox('COINS EARNED', 'gold');
    this.coinsEl = coinsBox.valueEl;

    statsGrid.append(scoreBox.box, distBox.box, missBox.box, coinsBox.box);

    this.missionSummaryEl = document.createElement('div');
    this.missionSummaryEl.className = 'gameover-missions';

    // Rewarded Ad Actions
    const adRow = document.createElement('div');
    adRow.className = 'action-row gameover-ad-row';

    this.reviveBtn = document.createElement('button');
    this.reviveBtn.type = 'button';
    this.reviveBtn.className = 'btn-revive';
    this.reviveBtn.textContent = 'WATCH AD TO REVIVE';
    this.reviveBtn.addEventListener('click', () => {
      callbacks.onRevive();
    });

    this.doubleCoinsBtn = document.createElement('button');
    this.doubleCoinsBtn.type = 'button';
    this.doubleCoinsBtn.className = 'btn-double-coins';
    this.doubleCoinsBtn.textContent = '2x COINS (WATCH AD)';
    this.doubleCoinsBtn.addEventListener('click', () => {
      callbacks.onDoubleCoins();
    });

    adRow.append(this.reviveBtn, this.doubleCoinsBtn);

    // Primary Navigation Actions
    const actionRow = document.createElement('div');
    actionRow.className = 'action-row';

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'btn-primary';
    restartBtn.textContent = 'RESTART';
    restartBtn.addEventListener('click', () => {
      callbacks.onRestart();
    });

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'btn-secondary';
    menuBtn.textContent = 'MAIN MENU';
    menuBtn.addEventListener('click', () => {
      callbacks.onMainMenu();
    });

    actionRow.append(restartBtn, menuBtn);
    card.append(
      title,
      this.newBestEl,
      statsGrid,
      this.missionSummaryEl,
      adRow,
      actionRow
    );
    this.root.appendChild(card);
    container.appendChild(this.root);
  }

  public show(
    snapshot: RunSnapshot,
    missions?: readonly MissionSlotState[],
    completedThisRun?: readonly MissionDef[]
  ): void {
    this.scoreEl.textContent = Math.floor(snapshot.score).toLocaleString();
    this.distEl.textContent = `${Math.floor(snapshot.distanceMeters).toLocaleString()} m`;
    this.nearMissEl.textContent = String(snapshot.nearMisses);
    this.coinsEl.textContent = `+${Math.floor(snapshot.coinsRun).toLocaleString()}`;
    this.newBestEl.classList.toggle('hidden', !snapshot.isNewBest);

    this.reviveBtn.classList.toggle('hidden', snapshot.reviveUsed);
    this.doubleCoinsBtn.classList.toggle(
      'hidden',
      snapshot.coinsDoubled || snapshot.coinsRun <= 0
    );

    if (completedThisRun && completedThisRun.length > 0) {
      const names = completedThisRun.map((m) => m.title).join(' • ');
      const bonus = completedThisRun.reduce((sum, m) => sum + m.rewardCoins, 0);
      this.missionSummaryEl.textContent = `MISSIONS COMPLETED: ${names} (+${bonus} CR)`;
      this.missionSummaryEl.className = 'gameover-missions completed';
    } else if (missions && missions.length > 0) {
      const first = missions[0]!;
      const prog = Math.min(first.def.target, Math.floor(first.progress));
      this.missionSummaryEl.textContent = `NEXT MISSION: ${first.def.title} (${prog}/${first.def.target})`;
      this.missionSummaryEl.className = 'gameover-missions';
    } else {
      this.missionSummaryEl.className = 'gameover-missions hidden';
    }

    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public dispose(): void {
    this.root.remove();
  }

  private createStatBox(
    label: string,
    accentClass: string
  ): { box: HTMLDivElement; valueEl: HTMLDivElement } {
    const box = document.createElement('div');
    box.className = 'stat-box';
    const labelEl = document.createElement('div');
    labelEl.className = 'stat-label';
    labelEl.textContent = label;
    const valueEl = document.createElement('div');
    valueEl.className = accentClass ? `stat-value ${accentClass}` : 'stat-value';
    valueEl.textContent = '0';
    box.append(labelEl, valueEl);
    return { box, valueEl };
  }
}

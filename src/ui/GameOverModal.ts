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
  private readonly titleEl: HTMLHeadingElement;
  private readonly newBestEl: HTMLDivElement;
  private readonly hookEl: HTMLDivElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly distEl: HTMLDivElement;
  private readonly missLabelEl: HTMLDivElement;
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

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'cyber-title';
    this.titleEl.textContent = 'SYSTEM CRASH';

    this.newBestEl = document.createElement('div');
    this.newBestEl.className = 'new-best-badge hidden';
    this.newBestEl.textContent = 'NEW BEST!';

    this.hookEl = document.createElement('div');
    this.hookEl.className = 'gameover-hook hidden';

    const statsGrid = document.createElement('div');
    statsGrid.className = 'stat-grid stat-grid-4';

    const scoreBox = this.createStatBox('FINAL SCORE', 'cyan');
    this.scoreEl = scoreBox.valueEl;

    const distBox = this.createStatBox('DISTANCE', '');
    this.distEl = distBox.valueEl;

    const missBox = this.createStatBox('NEAR MISS', 'magenta');
    this.missLabelEl = missBox.labelEl;
    this.nearMissEl = missBox.valueEl;

    const coinsBox = this.createStatBox('CR EARNED', 'gold');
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
    this.doubleCoinsBtn.textContent = '2x CR (WATCH AD)';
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
    restartBtn.textContent = 'PLAY AGAIN';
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
      this.titleEl,
      this.newBestEl,
      this.hookEl,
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
    const isBlitzEnd = snapshot.phase === 'BLITZ_COMPLETE';
    this.titleEl.textContent = isBlitzEnd ? 'BLITZ COMPLETE!' : 'SYSTEM CRASH';
    this.scoreEl.textContent = Math.floor(snapshot.score).toLocaleString();
    this.distEl.textContent = `${Math.floor(snapshot.distanceMeters).toLocaleString()} m`;
    this.missLabelEl.textContent = isBlitzEnd ? 'TAKEDOWNS' : 'NEAR MISS';
    this.nearMissEl.textContent = String(isBlitzEnd ? snapshot.takedownsRun : snapshot.nearMisses);
    this.coinsEl.textContent = `+${Math.floor(snapshot.coinsRun).toLocaleString()}`;

    const showBest = isBlitzEnd ? snapshot.isNewBlitzBest : snapshot.isNewBest;
    this.newBestEl.textContent = isBlitzEnd ? 'NEW BLITZ BEST!' : 'NEW BEST!';
    this.newBestEl.classList.toggle('hidden', !showBest);

    // Smart post-crash hook
    const hookParts: string[] = [];
    if (isBlitzEnd) {
      hookParts.push(
        `Blitz Best: ${Math.floor(snapshot.blitzBestScore).toLocaleString()} • Near Misses: ${snapshot.nearMisses}`
      );
    } else if (snapshot.activeStageId && snapshot.stageTargetDist > 0) {
      const rem = Math.max(1, Math.ceil(snapshot.stageTargetDist - snapshot.distanceMeters));
      hookParts.push(`Only ${rem.toLocaleString()}m left to clear Stage ${snapshot.activeStageId}!`);
    } else if (!snapshot.isNewBest && snapshot.highScore > snapshot.score) {
      const scoreGap = Math.ceil(snapshot.highScore - snapshot.score);
      if (scoreGap < 4000) {
        hookParts.push(`Only ${scoreGap.toLocaleString()} pts from your best!`);
      }
    }
    if (snapshot.nextLockedCarName && snapshot.nextLockedCarGapCr > 0) {
      hookParts.push(
        `Only ${snapshot.nextLockedCarGapCr.toLocaleString()} CR away from ${snapshot.nextLockedCarName}!`
      );
    } else if (snapshot.nextLockedCarName && snapshot.nextLockedCarGapCr === 0) {
      hookParts.push(`You can unlock ${snapshot.nextLockedCarName} in the Garage!`);
    }

    if (hookParts.length > 0) {
      this.hookEl.textContent = hookParts[0]!;
      this.hookEl.classList.remove('hidden');
    } else {
      this.hookEl.classList.add('hidden');
    }

    this.reviveBtn.classList.toggle('hidden', isBlitzEnd || snapshot.reviveUsed);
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
  ): { box: HTMLDivElement; labelEl: HTMLDivElement; valueEl: HTMLDivElement } {
    const box = document.createElement('div');
    box.className = 'stat-box';
    const labelEl = document.createElement('div');
    labelEl.className = 'stat-label';
    labelEl.textContent = label;
    const valueEl = document.createElement('div');
    valueEl.className = accentClass ? `stat-value ${accentClass}` : 'stat-value';
    valueEl.textContent = '0';
    box.append(labelEl, valueEl);
    return { box, labelEl, valueEl };
  }
}

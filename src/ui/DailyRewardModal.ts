import { DAILY_REWARDS } from '../config/dailyRewards';

export interface DailyRewardCallbacks {
  onClaim: () => void;
  onClose: () => void;
}

/**
 * Offline 7-Day Daily Login Reward popup (CR + starting boost bonuses saved locally).
 */
export class DailyRewardModal {
  private readonly root: HTMLDivElement;
  private readonly gridEl: HTMLDivElement;
  private readonly claimBtn: HTMLButtonElement;
  private readonly subEl: HTMLDivElement;

  constructor(container: HTMLElement, callbacks: DailyRewardCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'overlay-backdrop settings-backdrop hidden';

    const card = document.createElement('div');
    card.className = 'cyber-card daily-card';

    const title = document.createElement('h2');
    title.className = 'cyber-title';
    title.textContent = 'DAILY LOGIN REWARDS';

    this.subEl = document.createElement('div');
    this.subEl.className = 'cyber-subtitle';
    this.subEl.textContent = 'CLAIM FREE CR & START BOOSTS EVERY DAY';

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'daily-grid';

    const actions = document.createElement('div');
    actions.className = 'action-row';

    this.claimBtn = document.createElement('button');
    this.claimBtn.type = 'button';
    this.claimBtn.className = 'btn-primary';
    this.claimBtn.textContent = 'CLAIM REWARD';
    this.claimBtn.addEventListener('click', () => callbacks.onClaim());

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-secondary';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => callbacks.onClose());

    actions.append(this.claimBtn, closeBtn);
    card.append(title, this.subEl, this.gridEl, actions);
    this.root.appendChild(card);
    container.appendChild(this.root);
  }

  public show(streakDay: number, canClaimToday: boolean): void {
    const safeDay = Math.max(1, Math.min(7, streakDay));
    this.gridEl.innerHTML = '';

    for (let i = 0; i < DAILY_REWARDS.length; i++) {
      const reward = DAILY_REWARDS[i]!;
      const isClaimed = canClaimToday ? reward.day < safeDay : reward.day <= safeDay;
      const isToday = canClaimToday && reward.day === safeDay;

      const cell = document.createElement('div');
      cell.className = isToday
        ? 'daily-cell today'
        : isClaimed
          ? 'daily-cell claimed'
          : reward.day === 7
            ? 'daily-cell grand'
            : 'daily-cell';

      const dayEl = document.createElement('div');
      dayEl.className = 'daily-day';
      dayEl.textContent = `DAY ${reward.day}`;

      const amtEl = document.createElement('div');
      amtEl.className = 'daily-amt';
      amtEl.textContent = `+${reward.coins}`;

      const crEl = document.createElement('div');
      crEl.className = 'daily-cr';
      crEl.textContent =
        reward.boost === 'shield'
          ? 'CR + SHIELD'
          : reward.boost === 'magnet'
            ? 'CR + MAGNET'
            : reward.boost === 'mega_turbo'
              ? 'CR + TURBO'
              : 'CR';

      const badge = document.createElement('div');
      badge.className = 'daily-status';
      badge.textContent = isClaimed ? '✓' : isToday ? 'READY' : '';

      cell.append(dayEl, amtEl, crEl, badge);
      this.gridEl.appendChild(cell);
    }

    const todayReward = DAILY_REWARDS[safeDay - 1]!;
    if (canClaimToday) {
      this.subEl.textContent = `DAY ${safeDay} READY: ${todayReward.label.toUpperCase()}`;
      this.claimBtn.textContent = `CLAIM ${todayReward.label.toUpperCase()}`;
      this.claimBtn.disabled = false;
    } else {
      this.subEl.textContent = 'CLAIMED FOR TODAY • COME BACK TOMORROW!';
      this.claimBtn.textContent = 'CLAIMED ✓';
      this.claimBtn.disabled = true;
    }

    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  public dispose(): void {
    this.root.remove();
  }
}

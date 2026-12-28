import type { StageDef } from '../config/stages';

export interface StageClearCallbacks {
  onNextStage: () => void;
  onReplay: () => void;
  onMainMenu: () => void;
}

/**
 * Zero-blur Stage Clear celebration overlay showing earned 1–3 stars,
 * completed goal breakdown, CR payout, and Next Stage / Replay / Menu buttons.
 */
export class StageClearModal {
  private readonly root: HTMLDivElement;
  private readonly stageTitleEl: HTMLDivElement;
  private readonly starsEl: HTMLDivElement;
  private readonly goalsEl: HTMLDivElement;
  private readonly rewardEl: HTMLDivElement;
  private readonly nextBtn: HTMLButtonElement;

  constructor(container: HTMLElement, callbacks: StageClearCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'overlay-backdrop settings-backdrop hidden';

    const card = document.createElement('div');
    card.className = 'cyber-card stage-clear-card';

    const tag = document.createElement('div');
    tag.className = 'stage-clear-tag';
    tag.textContent = 'SECTOR CLEARED';

    this.stageTitleEl = document.createElement('h2');
    this.stageTitleEl.className = 'cyber-title';
    this.stageTitleEl.textContent = 'STAGE 1';

    this.starsEl = document.createElement('div');
    this.starsEl.className = 'stage-clear-stars';
    this.starsEl.textContent = '★★★';

    this.goalsEl = document.createElement('div');
    this.goalsEl.className = 'stage-clear-goals';

    this.rewardEl = document.createElement('div');
    this.rewardEl.className = 'stage-clear-reward';
    this.rewardEl.textContent = '+180 CR';

    const actions = document.createElement('div');
    actions.className = 'action-row';

    this.nextBtn = document.createElement('button');
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'btn-primary';
    this.nextBtn.textContent = 'NEXT STAGE';
    this.nextBtn.addEventListener('click', () => callbacks.onNextStage());

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'btn-secondary';
    replayBtn.textContent = 'REPLAY';
    replayBtn.addEventListener('click', () => callbacks.onReplay());

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'btn-secondary';
    menuBtn.textContent = 'MENU';
    menuBtn.addEventListener('click', () => callbacks.onMainMenu());

    actions.append(this.nextBtn, replayBtn, menuBtn);
    card.append(tag, this.stageTitleEl, this.starsEl, this.goalsEl, this.rewardEl, actions);
    this.root.appendChild(card);
    container.appendChild(this.root);
  }

  public show(
    stage: StageDef,
    earnedStars: number,
    goalMet: readonly [boolean, boolean, boolean],
    rewardCr: number,
    hasNextStage: boolean
  ): void {
    this.stageTitleEl.textContent = `STAGE ${stage.id}: ${stage.title.toUpperCase()}`;
    const s = Math.max(1, Math.min(3, earnedStars));
    this.starsEl.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const sp = document.createElement('span');
      sp.className = i < s ? 'clear-star earned' : 'clear-star';
      sp.textContent = i < s ? '★' : '☆';
      this.starsEl.appendChild(sp);
    }

    this.goalsEl.innerHTML = '';
    for (let i = 0; i < stage.stars.length; i++) {
      const row = document.createElement('div');
      row.className = goalMet[i] ? 'clear-goal-row met' : 'clear-goal-row';
      row.textContent = `${goalMet[i] ? '✓' : '○'} ${stage.stars[i]!.label}`;
      this.goalsEl.appendChild(row);
    }

    this.rewardEl.textContent = `+${rewardCr.toLocaleString()} CR EARNED`;
    this.nextBtn.textContent = hasNextStage ? 'NEXT STAGE ▶' : 'ENDLESS MODE ▶';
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

import { STAGES, type StageDef } from '../config/stages';

export interface StageSelectCallbacks {
  onSelectStage: (stageId: number) => void;
  onSelectEndless: () => void;
  onSelectBlitz: () => void;
  onClose: () => void;
}

/**
 * Zero-blur Stage / Level selector showing Stages 1–5 mapped to the 5 cyber zones,
 * 3-star progress per stage, star goals, rewards, Blitz 60s, and Endless Highway entry.
 */
export class StageSelectModal {
  private readonly root: HTMLDivElement;
  private readonly gridEl: HTMLDivElement;
  private readonly callbacks: StageSelectCallbacks;

  constructor(container: HTMLElement, callbacks: StageSelectCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'overlay-backdrop settings-backdrop hidden';

    const card = document.createElement('div');
    card.className = 'cyber-card stage-select-card';

    const header = document.createElement('div');
    header.className = 'stage-modal-header';

    const titleWrap = document.createElement('div');
    const title = document.createElement('h2');
    title.className = 'cyber-title stage-modal-title';
    title.textContent = 'SELECT SECTOR';
    const sub = document.createElement('div');
    sub.className = 'cyber-subtitle';
    sub.textContent = 'EARN 3 STARS TO MASTER EACH ZONE';
    titleWrap.append(title, sub);

    const headerBtns = document.createElement('div');
    headerBtns.className = 'stage-header-actions';

    const blitzBtn = document.createElement('button');
    blitzBtn.type = 'button';
    blitzBtn.className = 'btn-secondary stage-blitz-btn';
    blitzBtn.textContent = '⚡ BLITZ 60s';
    blitzBtn.addEventListener('click', () => this.callbacks.onSelectBlitz());

    const endlessBtn = document.createElement('button');
    endlessBtn.type = 'button';
    endlessBtn.className = 'btn-secondary stage-endless-btn';
    endlessBtn.textContent = '∞ ENDLESS';
    endlessBtn.addEventListener('click', () => this.callbacks.onSelectEndless());

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-secondary stage-close-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close Stages');
    closeBtn.addEventListener('click', () => this.callbacks.onClose());

    headerBtns.append(blitzBtn, endlessBtn, closeBtn);
    header.append(titleWrap, headerBtns);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'stage-grid';

    card.append(header, this.gridEl);
    this.root.appendChild(card);
    container.appendChild(this.root);
  }

  public show(unlockedStage: number, stageStars: Record<number, number>): void {
    this.gridEl.innerHTML = '';
    for (let i = 0; i < STAGES.length; i++) {
      const stage = STAGES[i]!;
      const unlocked = stage.id <= unlockedStage;
      const earnedStars = Math.max(0, Math.min(3, stageStars[stage.id] ?? 0));
      this.gridEl.appendChild(this.createStageCard(stage, unlocked, earnedStars));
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

  private createStageCard(stage: StageDef, unlocked: boolean, earnedStars: number): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = unlocked ? 'stage-card' : 'stage-card locked';
    btn.style.setProperty('--stage-accent', stage.accentHex);
    btn.disabled = !unlocked;

    const top = document.createElement('div');
    top.className = 'stage-card-top';
    const num = document.createElement('span');
    num.className = 'stage-num';
    num.textContent = `STAGE ${stage.id}`;
    const starsEl = document.createElement('span');
    starsEl.className = 'stage-stars';
    starsEl.textContent = unlocked
      ? `${'★'.repeat(earnedStars)}${'☆'.repeat(3 - earnedStars)}`
      : 'LOCKED';
    top.append(num, starsEl);

    const name = document.createElement('div');
    name.className = 'stage-name';
    name.textContent = stage.title;

    const goals = document.createElement('div');
    goals.className = 'stage-goals';
    for (let g = 0; g < stage.stars.length; g++) {
      const line = document.createElement('div');
      line.className = 'stage-goal-line';
      const starMark = g < earnedStars ? '★' : '•';
      line.textContent = `${starMark} ${stage.stars[g]!.label}`;
      goals.appendChild(line);
    }

    const reward = document.createElement('div');
    reward.className = 'stage-reward';
    reward.textContent = unlocked
      ? `+${stage.clearRewardCr} CR`
      : `CLEAR STAGE ${stage.id - 1}`;

    btn.append(top, name, goals, reward);
    btn.addEventListener('click', () => {
      if (unlocked) {
        this.callbacks.onSelectStage(stage.id);
      }
    });
    return btn;
  }
}

import {
  CARS,
  MAX_UPGRADE_LEVEL,
  PAINT_SWATCHES,
  UNDERGLOW_SWATCHES,
  getEffectiveCarStats,
  getUpgradeCost,
  type CarId,
  type CarStatKey,
  type CarUpgrades,
} from '../config/cars';

export interface GarageViewState {
  previewCarId: CarId;
  equippedCarId: CarId;
  unlockedCars: readonly CarId[];
  totalCoins: number;
  upgrades: CarUpgrades;
  paintHex: number;
  underglowHex: number;
}

export interface GarageScreenCallbacks {
  onPrevCar: () => void;
  onNextCar: () => void;
  onSelectOrUnlock: () => void;
  onUpgradeStat: (stat: CarStatKey) => void;
  onPaintChange: (hex: number) => void;
  onUnderglowChange: (hex: number) => void;
  onRotateDrag: (deltaX: number) => void;
  onBack: () => void;
  onRace: () => void;
}

interface StatRowRefs {
  segments: HTMLDivElement[];
  valEl: HTMLSpanElement;
  btn: HTMLButtonElement;
}

function toCssHex(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/**
 * Interactive 3D showroom overlay (reuses main GameEngine canvas) with
 * drag-to-rotate viewport, 6-car selector, stat upgrades, and paint/underglow swatches.
 */
export class GarageScreen {
  private readonly root: HTMLDivElement;
  private readonly coinsEl: HTMLDivElement;
  private readonly carNameEl: HTMLDivElement;
  private readonly carArchetypeEl: HTMLDivElement;
  private readonly carBadgeEl: HTMLSpanElement;
  private readonly actionBtn: HTMLButtonElement;
  private readonly statRows: Record<CarStatKey, StatRowRefs>;
  private readonly paintBtns = new Map<number, HTMLButtonElement>();
  private readonly glowBtns = new Map<number, HTMLButtonElement>();

  private dragPointerId: number | null = null;
  private lastDragX = 0;

  constructor(container: HTMLElement, callbacks: GarageScreenCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'garage-overlay hidden';

    // Top bar spanning across the screen
    const topBar = document.createElement('div');
    topBar.className = 'garage-top-bar';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn-secondary garage-nav-btn';
    backBtn.textContent = '◀ MENU';
    backBtn.addEventListener('click', () => callbacks.onBack());

    const heading = document.createElement('div');
    heading.className = 'garage-heading';
    heading.textContent = 'CYBER GARAGE';

    const rightTop = document.createElement('div');
    rightTop.className = 'garage-top-right';
    this.coinsEl = document.createElement('div');
    this.coinsEl.className = 'hud-pill hud-coins';
    this.coinsEl.textContent = '0 CR';

    const raceBtn = document.createElement('button');
    raceBtn.type = 'button';
    raceBtn.className = 'btn-primary garage-nav-btn';
    raceBtn.textContent = 'RACE ▶';
    raceBtn.addEventListener('click', () => callbacks.onRace());

    rightTop.append(this.coinsEl, raceBtn);
    topBar.append(backBtn, heading, rightTop);

    // Body split: left drag-to-rotate 3D stage, right customization panel
    const body = document.createElement('div');
    body.className = 'garage-body';

    const stage = document.createElement('div');
    stage.className = 'garage-stage';
    const dragHint = document.createElement('div');
    dragHint.className = 'garage-drag-hint';
    dragHint.textContent = '◀ DRAG TO ROTATE CAR ▶';
    stage.appendChild(dragHint);

    stage.addEventListener('pointerdown', (e: PointerEvent) => {
      this.dragPointerId = e.pointerId;
      this.lastDragX = e.clientX;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    });
    stage.addEventListener('pointermove', (e: PointerEvent) => {
      if (this.dragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      callbacks.onRotateDrag(dx);
    });
    const endDrag = (e: PointerEvent): void => {
      if (this.dragPointerId === e.pointerId) {
        this.dragPointerId = null;
      }
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    // Right panel
    const panel = document.createElement('div');
    panel.className = 'cyber-card garage-panel';

    // Car selector row
    const selector = document.createElement('div');
    selector.className = 'garage-car-selector';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'pill-btn garage-arrow-btn';
    prevBtn.textContent = '◀';
    prevBtn.setAttribute('aria-label', 'Previous Car');
    prevBtn.addEventListener('click', () => callbacks.onPrevCar());

    const carMeta = document.createElement('div');
    carMeta.className = 'garage-car-meta';
    this.carNameEl = document.createElement('div');
    this.carNameEl.className = 'garage-car-name';
    this.carArchetypeEl = document.createElement('div');
    this.carArchetypeEl.className = 'garage-car-archetype';
    this.carBadgeEl = document.createElement('span');
    this.carBadgeEl.className = 'garage-car-badge';
    carMeta.append(this.carNameEl, this.carArchetypeEl, this.carBadgeEl);

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'pill-btn garage-arrow-btn';
    nextBtn.textContent = '▶';
    nextBtn.setAttribute('aria-label', 'Next Car');
    nextBtn.addEventListener('click', () => callbacks.onNextCar());

    selector.append(prevBtn, carMeta, nextBtn);

    // Upgrade stats
    const statsWrap = document.createElement('div');
    statsWrap.className = 'garage-stats';
    this.statRows = {
      speed: this.createStatRow('TOP SPEED', () => callbacks.onUpgradeStat('speed')),
      handling: this.createStatRow('HANDLING', () => callbacks.onUpgradeStat('handling')),
      nitro: this.createStatRow('NITRO POWER', () => callbacks.onUpgradeStat('nitro')),
    };
    statsWrap.append(
      this.getStatRowElement('speed'),
      this.getStatRowElement('handling'),
      this.getStatRowElement('nitro')
    );

    // Paint swatches
    const paintSection = document.createElement('div');
    paintSection.className = 'garage-swatches-section';
    const paintLabel = document.createElement('div');
    paintLabel.className = 'garage-section-label';
    paintLabel.textContent = 'METALLIC PAINT';
    const paintRow = document.createElement('div');
    paintRow.className = 'swatch-row';

    for (const swatch of PAINT_SWATCHES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.title = swatch.name;
      btn.setAttribute('aria-label', `Paint ${swatch.name}`);
      btn.style.backgroundColor = toCssHex(swatch.hex);
      btn.addEventListener('click', () => callbacks.onPaintChange(swatch.hex));
      this.paintBtns.set(swatch.hex, btn);
      paintRow.appendChild(btn);
    }
    paintSection.append(paintLabel, paintRow);

    // Underglow swatches
    const glowSection = document.createElement('div');
    glowSection.className = 'garage-swatches-section';
    const glowLabel = document.createElement('div');
    glowLabel.className = 'garage-section-label';
    glowLabel.textContent = 'NEON UNDERGLOW';
    const glowRow = document.createElement('div');
    glowRow.className = 'swatch-row';

    for (const swatch of UNDERGLOW_SWATCHES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = swatch.hex === 0 ? 'swatch-btn swatch-off' : 'swatch-btn';
      btn.title = swatch.name;
      btn.setAttribute('aria-label', `Underglow ${swatch.name}`);
      if (swatch.hex !== 0) {
        btn.style.backgroundColor = toCssHex(swatch.hex);
        btn.style.boxShadow = `0 0 10px ${toCssHex(swatch.hex)}`;
      } else {
        btn.textContent = '×';
      }
      btn.addEventListener('click', () => callbacks.onUnderglowChange(swatch.hex));
      this.glowBtns.set(swatch.hex, btn);
      glowRow.appendChild(btn);
    }
    glowSection.append(glowLabel, glowRow);

    // Select / Unlock CTA
    this.actionBtn = document.createElement('button');
    this.actionBtn.type = 'button';
    this.actionBtn.className = 'btn-primary garage-select-btn';
    this.actionBtn.addEventListener('click', () => callbacks.onSelectOrUnlock());

    panel.append(selector, statsWrap, paintSection, glowSection, this.actionBtn);
    body.append(stage, panel);
    this.root.append(topBar, body);
    container.appendChild(this.root);
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.dragPointerId = null;
    }
  }

  public update(state: GarageViewState): void {
    const car = CARS.find((c) => c.id === state.previewCarId) ?? CARS[0]!;
    const isUnlocked = state.unlockedCars.includes(car.id);
    const isEquipped = state.equippedCarId === car.id;

    this.coinsEl.textContent = `${Math.floor(state.totalCoins).toLocaleString()} CR`;
    this.carNameEl.textContent = car.name;
    this.carArchetypeEl.textContent = car.archetype;

    if (isEquipped) {
      this.carBadgeEl.textContent = 'EQUIPPED';
      this.carBadgeEl.className = 'garage-car-badge equipped';
    } else if (isUnlocked) {
      this.carBadgeEl.textContent = 'OWNED';
      this.carBadgeEl.className = 'garage-car-badge owned';
    } else {
      this.carBadgeEl.textContent = `${car.price.toLocaleString()} CR`;
      this.carBadgeEl.className = 'garage-car-badge locked';
    }

    const effective = getEffectiveCarStats(car.id, state.upgrades);
    this.updateStatRow('speed', state.upgrades.speed, effective.speedStat, state.totalCoins, isUnlocked);
    this.updateStatRow('handling', state.upgrades.handling, effective.handlingStat, state.totalCoins, isUnlocked);
    this.updateStatRow('nitro', state.upgrades.nitro, effective.nitroStat, state.totalCoins, isUnlocked);

    this.paintBtns.forEach((btn, hex) => {
      btn.classList.toggle('active', hex === state.paintHex);
      btn.disabled = !isUnlocked;
    });
    this.glowBtns.forEach((btn, hex) => {
      btn.classList.toggle('active', hex === state.underglowHex);
      btn.disabled = !isUnlocked;
    });

    if (isEquipped) {
      this.actionBtn.textContent = 'EQUIPPED';
      this.actionBtn.disabled = true;
    } else if (isUnlocked) {
      this.actionBtn.textContent = 'SELECT CAR';
      this.actionBtn.disabled = false;
    } else {
      const canAfford = state.totalCoins >= car.price;
      this.actionBtn.textContent = `UNLOCK (${car.price.toLocaleString()} CR)`;
      this.actionBtn.disabled = !canAfford;
    }
  }

  public dispose(): void {
    this.root.remove();
  }

  private readonly rowElements = new Map<string, HTMLDivElement>();

  private createStatRow(label: string, onUpgrade: () => void): StatRowRefs {
    const row = document.createElement('div');
    row.className = 'garage-stat-row';

    const header = document.createElement('div');
    header.className = 'garage-stat-head';
    const nameEl = document.createElement('span');
    nameEl.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = 'garage-stat-num';
    valEl.textContent = '60';
    header.append(nameEl, valEl);

    const trackRow = document.createElement('div');
    trackRow.className = 'garage-stat-track-row';

    const bars = document.createElement('div');
    bars.className = 'garage-segments';
    const segments: HTMLDivElement[] = [];
    for (let i = 0; i < MAX_UPGRADE_LEVEL; i++) {
      const seg = document.createElement('div');
      seg.className = 'garage-seg';
      segments.push(seg);
      bars.appendChild(seg);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn garage-upg-btn';
    btn.textContent = '+ 250 CR';
    btn.addEventListener('click', onUpgrade);

    trackRow.append(bars, btn);
    row.append(header, trackRow);
    this.rowElements.set(label, row);

    return { segments, valEl, btn };
  }

  private getStatRowElement(key: CarStatKey): HTMLDivElement {
    const labelMap: Record<CarStatKey, string> = {
      speed: 'TOP SPEED',
      handling: 'HANDLING',
      nitro: 'NITRO POWER',
    };
    return this.rowElements.get(labelMap[key])!;
  }

  private updateStatRow(
    key: CarStatKey,
    level: number,
    effectiveVal: number,
    totalCoins: number,
    isUnlocked: boolean
  ): void {
    const refs = this.statRows[key];
    refs.valEl.textContent = String(Math.round(effectiveVal));
    for (let i = 0; i < refs.segments.length; i++) {
      refs.segments[i]!.classList.toggle('filled', i < level);
    }

    if (!isUnlocked) {
      refs.btn.textContent = 'LOCKED';
      refs.btn.disabled = true;
    } else if (level >= MAX_UPGRADE_LEVEL) {
      refs.btn.textContent = 'MAX';
      refs.btn.disabled = true;
    } else {
      const cost = getUpgradeCost(level);
      refs.btn.textContent = `+ ${cost} CR`;
      refs.btn.disabled = totalCoins < cost;
    }
  }
}

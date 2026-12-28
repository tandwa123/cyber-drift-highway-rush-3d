import {
  CARS,
  FINISH_OPTIONS,
  MAX_UPGRADE_LEVEL,
  NITRO_FLAME_SWATCHES,
  PAINT_SWATCHES,
  RIM_GLOW_SWATCHES,
  SPOILER_OPTIONS,
  UNDERGLOW_SWATCHES,
  getEffectiveCarStats,
  getUpgradeCost,
  type CarCustomization,
  type CarId,
  type CarStatKey,
  type CarUpgrades,
  type PaintFinish,
  type SpoilerStyle,
} from '../config/cars';

export interface GarageViewState {
  previewCarId: CarId;
  equippedCarId: CarId;
  unlockedCars: readonly CarId[];
  unlockedStage: number;
  totalCoins: number;
  upgrades: CarUpgrades;
  customization: CarCustomization;
}

export interface GarageScreenCallbacks {
  onSelectPreviewCar: (carId: CarId) => void;
  onSelectOrUnlock: () => void;
  onUpgradeStat: (stat: CarStatKey) => void;
  onPaintChange: (hex: number) => void;
  onFinishChange: (finish: PaintFinish) => void;
  onSpoilerChange: (spoiler: SpoilerStyle) => void;
  onUnderglowChange: (hex: number) => void;
  onNitroFlameChange: (hex: number) => void;
  onRimGlowChange: (hex: number) => void;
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
 * Interactive zero-blur 3D showroom & Custom Car Builder supporting:
 * - 5 distinct procedural car silhouettes with SVG preview cards (locked cars freely rotatable!)
 * - Upgrades: SPEED / DRIFT / SHIELD
 * - Customizer: Paint color, Finish (Matte/Metal/Neon), Spoiler (None/Sport/GT Wing),
 *   Underglow, Nitro Flame, and Glowing Wheel Rims.
 */
export class GarageScreen {
  private readonly root: HTMLDivElement;
  private readonly coinsEl: HTMLDivElement;
  private readonly carNameEl: HTMLDivElement;
  private readonly carArchetypeEl: HTMLDivElement;
  private readonly carBadgeEl: HTMLSpanElement;
  private readonly actionBtn: HTMLButtonElement;
  private readonly carCards = new Map<CarId, HTMLButtonElement>();
  private readonly statRows: Record<CarStatKey, StatRowRefs>;
  private readonly rowElements = new Map<CarStatKey, HTMLDivElement>();
  private readonly paintBtns = new Map<number, HTMLButtonElement>();
  private readonly finishBtns = new Map<PaintFinish, HTMLButtonElement>();
  private readonly spoilerBtns = new Map<SpoilerStyle, HTMLButtonElement>();
  private readonly glowBtns = new Map<number, HTMLButtonElement>();
  private readonly flameBtns = new Map<number, HTMLButtonElement>();
  private readonly rimBtns = new Map<number, HTMLButtonElement>();

  private dragPointerId: number | null = null;
  private lastDragX = 0;

  constructor(container: HTMLElement, callbacks: GarageScreenCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'garage-overlay hidden';

    // Top bar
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

    // Body split: left drag-to-rotate 3D stage + 5-car selector strip, right customizer panel
    const body = document.createElement('div');
    body.className = 'garage-body';

    const stageCol = document.createElement('div');
    stageCol.className = 'garage-stage-col';

    const stage = document.createElement('div');
    stage.className = 'garage-stage';
    const dragHint = document.createElement('div');
    dragHint.className = 'garage-drag-hint';
    dragHint.textContent = '◀ DRAG TO ROTATE 3D CAR ▶';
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

    // 5-Car Silhouette Selection Strip (anchored cleanly at bottom of 3D stage)
    const carStrip = document.createElement('div');
    carStrip.className = 'garage-car-strip';
    for (let i = 0; i < CARS.length; i++) {
      const car = CARS[i]!;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'garage-car-card';
      card.innerHTML = `<div class="car-card-svg">${car.silhouetteSvg}</div><div class="car-card-name">${car.name.split(' ')[0]!.toUpperCase()}</div><div class="car-card-status"></div>`;
      card.addEventListener('click', () => callbacks.onSelectPreviewCar(car.id));
      this.carCards.set(car.id, card);
      carStrip.appendChild(card);
    }

    stageCol.append(stage, carStrip);

    // Right Customizer Panel (scrollable cleanly inside fixed landscape viewport)
    const panel = document.createElement('div');
    panel.className = 'cyber-card garage-panel';

    const carHeader = document.createElement('div');
    carHeader.className = 'garage-car-header';
    const meta = document.createElement('div');
    meta.className = 'garage-car-meta';
    this.carNameEl = document.createElement('div');
    this.carNameEl.className = 'garage-car-name';
    this.carArchetypeEl = document.createElement('div');
    this.carArchetypeEl.className = 'garage-car-archetype';
    meta.append(this.carNameEl, this.carArchetypeEl);
    this.carBadgeEl = document.createElement('span');
    this.carBadgeEl.className = 'garage-car-badge';
    carHeader.append(meta, this.carBadgeEl);

    const scrollBody = document.createElement('div');
    scrollBody.className = 'garage-panel-scroll';

    // Upgrade stats (SPEED / DRIFT / SHIELD)
    const statsWrap = document.createElement('div');
    statsWrap.className = 'garage-stats';
    this.statRows = {
      speed: this.createStatRow('speed', 'SPEED', () => callbacks.onUpgradeStat('speed')),
      drift: this.createStatRow('drift', 'DRIFT', () => callbacks.onUpgradeStat('drift')),
      shield: this.createStatRow('shield', 'SHIELD', () => callbacks.onUpgradeStat('shield')),
    };
    statsWrap.append(
      this.rowElements.get('speed')!,
      this.rowElements.get('drift')!,
      this.rowElements.get('shield')!
    );

    // Paint swatches
    const paintSection = this.createSwatchSection('PAINT COLOR', PAINT_SWATCHES, false, (hex) =>
      callbacks.onPaintChange(hex),
      this.paintBtns
    );

    // Finish selector
    const finishSection = this.createPillSection(
      'PAINT FINISH',
      FINISH_OPTIONS,
      (id) => callbacks.onFinishChange(id),
      this.finishBtns
    );

    // Spoiler selector
    const spoilerSection = this.createPillSection(
      'SPOILER STYLE',
      SPOILER_OPTIONS,
      (id) => callbacks.onSpoilerChange(id),
      this.spoilerBtns
    );

    // Underglow swatches
    const glowSection = this.createSwatchSection(
      'UNDERGLOW',
      UNDERGLOW_SWATCHES,
      true,
      (hex) => callbacks.onUnderglowChange(hex),
      this.glowBtns
    );

    // Nitro Flame swatches
    const flameSection = this.createSwatchSection(
      'NITRO FLAME',
      NITRO_FLAME_SWATCHES,
      true,
      (hex) => callbacks.onNitroFlameChange(hex),
      this.flameBtns
    );

    // Wheel Rim Glow swatches
    const rimSection = this.createSwatchSection(
      'GLOWING RIMS',
      RIM_GLOW_SWATCHES,
      true,
      (hex) => callbacks.onRimGlowChange(hex),
      this.rimBtns
    );

    scrollBody.append(
      statsWrap,
      paintSection,
      finishSection,
      spoilerSection,
      glowSection,
      flameSection,
      rimSection
    );

    // Sticky CTA at bottom of panel
    this.actionBtn = document.createElement('button');
    this.actionBtn.type = 'button';
    this.actionBtn.className = 'btn-primary garage-select-btn';
    this.actionBtn.addEventListener('click', () => callbacks.onSelectOrUnlock());

    panel.append(carHeader, scrollBody, this.actionBtn);
    body.append(stageCol, panel);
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
    const stageMet = !car.unlockStageId || state.unlockedStage >= car.unlockStageId;

    this.coinsEl.textContent = `${Math.floor(state.totalCoins).toLocaleString()} CR`;
    this.carNameEl.textContent = car.name;
    this.carArchetypeEl.textContent = car.archetype;

    if (isEquipped) {
      this.carBadgeEl.textContent = 'EQUIPPED';
      this.carBadgeEl.className = 'garage-car-badge equipped';
    } else if (isUnlocked) {
      this.carBadgeEl.textContent = 'OWNED';
      this.carBadgeEl.className = 'garage-car-badge owned';
    } else if (!stageMet && car.unlockStageId) {
      this.carBadgeEl.textContent = `STAGE ${car.unlockStageId}`;
      this.carBadgeEl.className = 'garage-car-badge locked';
    } else {
      this.carBadgeEl.textContent = `${car.price.toLocaleString()} CR`;
      this.carBadgeEl.className = 'garage-car-badge locked';
    }

    // Update 5-car selector cards
    for (let i = 0; i < CARS.length; i++) {
      const c = CARS[i]!;
      const card = this.carCards.get(c.id)!;
      const owned = state.unlockedCars.includes(c.id);
      const active = c.id === state.previewCarId;
      const equipped = c.id === state.equippedCarId;
      card.classList.toggle('active', active);
      card.classList.toggle('locked', !owned);
      card.classList.toggle('equipped', equipped);
      const statusEl = card.querySelector('.car-card-status') as HTMLDivElement;
      if (equipped) {
        statusEl.textContent = 'EQUIP';
      } else if (owned) {
        statusEl.textContent = 'OWNED';
      } else if (c.unlockStageId && state.unlockedStage < c.unlockStageId) {
        statusEl.textContent = `STG ${c.unlockStageId}`;
      } else {
        statusEl.textContent = `${(c.price / 1000).toFixed(c.price % 1000 === 0 ? 0 : 1)}K CR`;
      }
    }

    const effective = getEffectiveCarStats(car.id, state.upgrades);
    this.updateStatRow('speed', state.upgrades.speed, effective.speedStat, state.totalCoins, isUnlocked);
    this.updateStatRow('drift', state.upgrades.drift, effective.driftStat, state.totalCoins, isUnlocked);
    this.updateStatRow('shield', state.upgrades.shield, effective.shieldStat, state.totalCoins, isUnlocked);

    // Allow previewing customization even on locked cars visually or lock editing to owned
    const cust = state.customization;
    this.paintBtns.forEach((btn, hex) => {
      btn.classList.toggle('active', hex === cust.paintHex);
      btn.disabled = !isUnlocked;
    });
    this.finishBtns.forEach((btn, id) => {
      btn.classList.toggle('active', id === cust.finish);
      btn.disabled = !isUnlocked;
    });
    this.spoilerBtns.forEach((btn, id) => {
      btn.classList.toggle('active', id === cust.spoiler);
      btn.disabled = !isUnlocked;
    });
    this.glowBtns.forEach((btn, hex) => {
      btn.classList.toggle('active', hex === cust.underglowHex);
      btn.disabled = !isUnlocked;
    });
    this.flameBtns.forEach((btn, hex) => {
      btn.classList.toggle('active', hex === cust.nitroFlameHex);
      btn.disabled = !isUnlocked;
    });
    this.rimBtns.forEach((btn, hex) => {
      btn.classList.toggle('active', hex === cust.rimGlowHex);
      btn.disabled = !isUnlocked;
    });

    if (isEquipped) {
      this.actionBtn.textContent = 'EQUIPPED';
      this.actionBtn.disabled = true;
    } else if (isUnlocked) {
      this.actionBtn.textContent = 'SELECT CAR';
      this.actionBtn.disabled = false;
    } else if (!stageMet && car.unlockStageId) {
      this.actionBtn.textContent = `CLEAR STAGE ${car.unlockStageId - 1} + ${car.price.toLocaleString()} CR`;
      this.actionBtn.disabled = true;
    } else {
      const canAfford = state.totalCoins >= car.price;
      this.actionBtn.textContent = `UNLOCK (${car.price.toLocaleString()} CR)`;
      this.actionBtn.disabled = !canAfford;
    }
  }

  public dispose(): void {
    this.root.remove();
  }

  private createSwatchSection(
    label: string,
    swatches: ReadonlyArray<{ name: string; hex: number }>,
    glow: boolean,
    onSelect: (hex: number) => void,
    store: Map<number, HTMLButtonElement>
  ): HTMLDivElement {
    const sec = document.createElement('div');
    sec.className = 'garage-swatches-section';
    const lbl = document.createElement('div');
    lbl.className = 'garage-section-label';
    lbl.textContent = label;
    const row = document.createElement('div');
    row.className = 'swatch-row';

    for (const s of swatches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = s.hex === 0 ? 'swatch-btn swatch-off' : 'swatch-btn';
      btn.title = s.name;
      btn.setAttribute('aria-label', `${label} ${s.name}`);
      if (s.hex !== 0) {
        const css = toCssHex(s.hex);
        btn.style.backgroundColor = css;
        if (glow) {
          btn.style.boxShadow = `0 0 8px ${css}`;
        }
      } else {
        btn.textContent = '×';
      }
      btn.addEventListener('click', () => onSelect(s.hex));
      store.set(s.hex, btn);
      row.appendChild(btn);
    }

    sec.append(lbl, row);
    return sec;
  }

  private createPillSection<T extends string>(
    label: string,
    options: ReadonlyArray<{ id: T; label: string }>,
    onSelect: (id: T) => void,
    store: Map<T, HTMLButtonElement>
  ): HTMLDivElement {
    const sec = document.createElement('div');
    sec.className = 'garage-swatches-section';
    const lbl = document.createElement('div');
    lbl.className = 'garage-section-label';
    lbl.textContent = label;
    const row = document.createElement('div');
    row.className = 'garage-chip-row';

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn garage-chip-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => onSelect(opt.id));
      store.set(opt.id, btn);
      row.appendChild(btn);
    }
    sec.append(lbl, row);
    return sec;
  }

  private createStatRow(key: CarStatKey, label: string, onUpgrade: () => void): StatRowRefs {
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
    btn.textContent = '+250 CR';
    btn.addEventListener('click', onUpgrade);

    trackRow.append(bars, btn);
    row.append(header, trackRow);
    this.rowElements.set(key, row);

    return { segments, valEl, btn };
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
      refs.btn.textContent = 'LOCK';
      refs.btn.disabled = true;
    } else if (level >= MAX_UPGRADE_LEVEL) {
      refs.btn.textContent = 'MAX';
      refs.btn.disabled = true;
    } else {
      const cost = getUpgradeCost(level);
      refs.btn.textContent = `+${cost}`;
      refs.btn.disabled = totalCoins < cost;
    }
  }
}

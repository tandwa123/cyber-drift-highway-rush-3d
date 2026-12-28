import type { SteeringMode } from '../config/constants';

export interface TouchInputSnapshot {
  steer: number;
  drift: boolean;
  nitro: boolean;
  brake: boolean;
}

type ActionButtonId = 'drift' | 'nitro' | 'brake';

interface ButtonBinding {
  el: HTMLButtonElement;
  pointers: Set<number>;
}

const SWIPE_DEADZONE_PX = 8;
const SWIPE_FULL_LOCK_PX = 56;
const SWIPE_MAX_KNOB_PX = 42;

/**
 * Multi-touch landscape ergonomics controller supporting:
 * - 'two-thumb': Classic left steer pad (Left/Right + seamless Thumb-Slide) & right Nitro/Drift/Brake arc
 * - 'swipe': Left-half smooth touch-drag steering with floating thumb knob & right Nitro/Drift/Brake arc
 * - 'split-edge': Left arrow on left edge, Right arrow on right edge + stacked right Nitro/Drift/Brake buttons
 * - 'gyro': Hidden steer UI, right Nitro/Drift/Brake arc
 *
 * Uses pointerId + setPointerCapture with NO pointerleave cut-outs so steering stays rock solid on Android.
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly twoThumbSteerPad: HTMLDivElement;
  private readonly twoThumbLeftBtn: HTMLDivElement;
  private readonly twoThumbRightBtn: HTMLDivElement;
  private readonly swipeZone: HTMLDivElement;
  private readonly swipeKnobWrap: HTMLDivElement;
  private readonly swipeKnob: HTMLDivElement;
  private readonly splitLeftBtn: HTMLButtonElement;
  private readonly splitRightBtn: HTMLButtonElement;
  private readonly actionCluster: HTMLDivElement;

  private readonly actionBindings: Record<ActionButtonId, ButtonBinding>;
  private readonly splitLeftPointers = new Set<number>();
  private readonly splitRightPointers = new Set<number>();

  // Thumb-slide state for Two-Thumb steer pad
  private readonly slidePointers = new Map<number, number>(); // pointerId -> -1 | 0 | 1

  // Touch-drag / swipe steering state
  private swipePointerId: number | null = null;
  private swipeOriginX = 0;
  private swipeOriginY = 0;
  private swipeSteer = 0;

  private steeringMode: SteeringMode = 'split-edge';
  private readonly snapshot: TouchInputSnapshot = {
    steer: 0,
    drift: false,
    nitro: false,
    brake: false,
  };
  private readonly cleanupFns: Array<() => void> = [];

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls hidden mode-split-edge';
    this.root.setAttribute('aria-label', 'Touch Controls');

    // ---------------------------------------------------------
    // 1. Classic Two-Thumb Left Steer Pad (Left/Right + Slide)
    // ---------------------------------------------------------
    this.twoThumbSteerPad = document.createElement('div');
    this.twoThumbSteerPad.className = 'touch-steer-pad';
    this.twoThumbSteerPad.setAttribute('role', 'group');
    this.twoThumbSteerPad.setAttribute('aria-label', 'Steering Pad (Slide or Tap)');

    this.twoThumbLeftBtn = document.createElement('div');
    this.twoThumbLeftBtn.className = 'touch-btn touch-btn-steer touch-pad-btn';
    this.twoThumbLeftBtn.innerHTML = '<span class="btn-arrow">◀</span><span class="btn-sub">LEFT</span>';

    const slideTrack = document.createElement('div');
    slideTrack.className = 'touch-slide-divider';
    slideTrack.setAttribute('aria-hidden', 'true');

    this.twoThumbRightBtn = document.createElement('div');
    this.twoThumbRightBtn.className = 'touch-btn touch-btn-steer touch-pad-btn';
    this.twoThumbRightBtn.innerHTML = '<span class="btn-arrow">▶</span><span class="btn-sub">RIGHT</span>';

    this.twoThumbSteerPad.append(this.twoThumbLeftBtn, slideTrack, this.twoThumbRightBtn);

    // ---------------------------------------------------------
    // 2. Swipe / Touch-Drag Steering Zone (Left Half of Screen)
    // ---------------------------------------------------------
    this.swipeZone = document.createElement('div');
    this.swipeZone.className = 'touch-swipe-zone';
    this.swipeZone.setAttribute('aria-label', 'Drag Left or Right to Steer');

    const swipeHint = document.createElement('div');
    swipeHint.className = 'swipe-idle-hint';
    swipeHint.innerHTML = '<span>◀</span><span class="swipe-hint-label">SWIPE</span><span>▶</span>';

    this.swipeKnobWrap = document.createElement('div');
    this.swipeKnobWrap.className = 'swipe-knob-wrap hidden';
    this.swipeKnob = document.createElement('div');
    this.swipeKnob.className = 'swipe-knob';
    this.swipeKnobWrap.appendChild(this.swipeKnob);

    this.swipeZone.append(swipeHint, this.swipeKnobWrap);

    // ---------------------------------------------------------
    // 3. Split-Edge Buttons (◀ Left Edge, ▶ Right Edge)
    // ---------------------------------------------------------
    this.splitLeftBtn = this.createActionButton(
      '<span class="btn-arrow">◀</span><span class="btn-sub">LEFT</span>',
      'touch-btn touch-btn-split touch-split-left',
      'Steer Left'
    );
    this.splitRightBtn = this.createActionButton(
      '<span class="btn-arrow">▶</span><span class="btn-sub">RIGHT</span>',
      'touch-btn touch-btn-split touch-split-right',
      'Steer Right'
    );

    // ---------------------------------------------------------
    // 4. Right-Thumb Action Arc (NITRO / DRIFT / BRAKE)
    // ---------------------------------------------------------
    this.actionCluster = document.createElement('div');
    this.actionCluster.className = 'touch-action-arc';

    const driftBtn = this.createActionButton(
      '<span class="btn-icon">↺</span><span class="btn-label">DRIFT</span>',
      'touch-btn touch-btn-drift',
      'Drift'
    );
    const brakeBtn = this.createActionButton(
      '<span class="btn-icon">■</span><span class="btn-label">BRAKE</span>',
      'touch-btn touch-btn-brake',
      'Brake'
    );
    const nitroBtn = this.createActionButton(
      '<span class="btn-icon">⚡</span><span class="btn-label">NITRO</span>',
      'touch-btn touch-btn-nitro',
      'Nitro Boost'
    );

    this.actionCluster.append(driftBtn, brakeBtn, nitroBtn);

    this.root.append(
      this.twoThumbSteerPad,
      this.swipeZone,
      this.splitLeftBtn,
      this.splitRightBtn,
      this.actionCluster
    );
    container.appendChild(this.root);

    this.actionBindings = {
      drift: { el: driftBtn, pointers: new Set<number>() },
      nitro: { el: nitroBtn, pointers: new Set<number>() },
      brake: { el: brakeBtn, pointers: new Set<number>() },
    };

    // Bind events
    this.bindTwoThumbSlidePad();
    this.bindSwipeZone();
    this.bindSteerButton(this.splitLeftBtn, this.splitLeftPointers);
    this.bindSteerButton(this.splitRightBtn, this.splitRightPointers);

    (Object.keys(this.actionBindings) as ActionButtonId[]).forEach((id) => {
      this.bindActionButton(this.actionBindings[id]);
    });

    window.addEventListener('blur', this.handleGlobalCancel);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.reset();
    }
  }

  public setSteeringMode(mode: SteeringMode): void {
    this.steeringMode = mode;
    this.root.classList.remove('mode-two-thumb', 'mode-swipe', 'mode-split-edge', 'mode-gyro');
    this.root.classList.add(`mode-${mode}`);
    this.clearSteerState();
  }

  public reset(): void {
    this.clearSteerState();
    (Object.keys(this.actionBindings) as ActionButtonId[]).forEach((id) => {
      const binding = this.actionBindings[id];
      binding.pointers.clear();
      binding.el.classList.remove('active');
    });
    this.snapshot.steer = 0;
    this.snapshot.drift = false;
    this.snapshot.nitro = false;
    this.snapshot.brake = false;
  }

  public getInput(): TouchInputSnapshot {
    let steer = 0;

    if (this.steeringMode === 'two-thumb') {
      let left = false;
      let right = false;
      this.slidePointers.forEach((dir) => {
        if (dir < 0) left = true;
        if (dir > 0) right = true;
      });
      steer = (right ? 1 : 0) - (left ? 1 : 0);
    } else if (this.steeringMode === 'swipe') {
      steer = this.swipeSteer;
    } else if (this.steeringMode === 'split-edge') {
      const left = this.splitLeftPointers.size > 0 ? 1 : 0;
      const right = this.splitRightPointers.size > 0 ? 1 : 0;
      steer = right - left;
    }

    this.snapshot.steer = steer;
    this.snapshot.drift = this.actionBindings.drift.pointers.size > 0;
    this.snapshot.nitro = this.actionBindings.nitro.pointers.size > 0;
    this.snapshot.brake = this.actionBindings.brake.pointers.size > 0;
    return this.snapshot;
  }

  public dispose(): void {
    this.cleanupFns.forEach((fn) => fn());
    this.cleanupFns.length = 0;
    window.removeEventListener('blur', this.handleGlobalCancel);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.root.remove();
  }

  private clearSteerState(): void {
    this.slidePointers.clear();
    this.twoThumbLeftBtn.classList.remove('active');
    this.twoThumbRightBtn.classList.remove('active');
    this.splitLeftPointers.clear();
    this.splitRightPointers.clear();
    this.splitLeftBtn.classList.remove('active');
    this.splitRightBtn.classList.remove('active');
    this.swipePointerId = null;
    this.swipeSteer = 0;
    this.swipeKnobWrap.classList.add('hidden');
    this.swipeKnob.style.transform = 'translate3d(0, 0, 0)';
    this.swipeZone.classList.remove('active');
  }

  private createActionButton(html: string, className: string, ariaLabel: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.innerHTML = html;
    btn.setAttribute('aria-label', ariaLabel);
    btn.setAttribute('draggable', 'false');
    return btn;
  }

  private updateTwoThumbVisuals(): void {
    let hasLeft = false;
    let hasRight = false;
    this.slidePointers.forEach((dir) => {
      if (dir < 0) hasLeft = true;
      if (dir > 0) hasRight = true;
    });
    this.twoThumbLeftBtn.classList.toggle('active', hasLeft);
    this.twoThumbRightBtn.classList.toggle('active', hasRight);
  }

  private resolveSlideDirection(clientX: number): -1 | 0 | 1 {
    const rect = this.twoThumbSteerPad.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const center = rect.left + rect.width * 0.5;
    const deadzone = rect.width * 0.04;
    if (clientX < center - deadzone) return -1;
    if (clientX > center + deadzone) return 1;
    return 0;
  }

  private bindTwoThumbSlidePad(): void {
    const pad = this.twoThumbSteerPad;

    const onDown = (event: PointerEvent): void => {
      event.preventDefault();
      try {
        pad.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if unsupported
      }
      this.slidePointers.set(event.pointerId, this.resolveSlideDirection(event.clientX));
      this.updateTwoThumbVisuals();
    };

    const onMove = (event: PointerEvent): void => {
      if (!this.slidePointers.has(event.pointerId)) return;
      const nextDir = this.resolveSlideDirection(event.clientX);
      if (this.slidePointers.get(event.pointerId) !== nextDir) {
        this.slidePointers.set(event.pointerId, nextDir);
        this.updateTwoThumbVisuals();
      }
    };

    const onEnd = (event: PointerEvent): void => {
      if (this.slidePointers.delete(event.pointerId)) {
        this.updateTwoThumbVisuals();
      }
    };

    const onContext = (event: MouseEvent): void => {
      event.preventDefault();
    };

    pad.addEventListener('pointerdown', onDown, { passive: false });
    pad.addEventListener('pointermove', onMove, { passive: false });
    pad.addEventListener('pointerup', onEnd);
    pad.addEventListener('pointercancel', onEnd);
    pad.addEventListener('lostpointercapture', onEnd);
    pad.addEventListener('contextmenu', onContext);

    this.cleanupFns.push(() => {
      pad.removeEventListener('pointerdown', onDown);
      pad.removeEventListener('pointermove', onMove);
      pad.removeEventListener('pointerup', onEnd);
      pad.removeEventListener('pointercancel', onEnd);
      pad.removeEventListener('lostpointercapture', onEnd);
      pad.removeEventListener('contextmenu', onContext);
    });
  }

  private bindSwipeZone(): void {
    const zone = this.swipeZone;

    const onDown = (event: PointerEvent): void => {
      if (this.swipePointerId !== null) return;
      event.preventDefault();
      this.swipePointerId = event.pointerId;
      this.swipeOriginX = event.clientX;
      this.swipeOriginY = event.clientY;
      this.swipeSteer = 0;

      try {
        zone.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if unsupported
      }

      this.swipeKnobWrap.style.left = `${this.swipeOriginX}px`;
      this.swipeKnobWrap.style.top = `${this.swipeOriginY}px`;
      this.swipeKnob.style.transform = 'translate3d(0, 0, 0)';
      this.swipeKnobWrap.classList.remove('hidden');
      zone.classList.add('active');
    };

    const onMove = (event: PointerEvent): void => {
      if (this.swipePointerId !== event.pointerId) return;
      event.preventDefault();
      const dx = event.clientX - this.swipeOriginX;
      const absDx = Math.abs(dx);

      if (absDx <= SWIPE_DEADZONE_PX) {
        this.swipeSteer = 0;
      } else {
        const norm = Math.min(1, (absDx - SWIPE_DEADZONE_PX) / (SWIPE_FULL_LOCK_PX - SWIPE_DEADZONE_PX));
        this.swipeSteer = dx > 0 ? norm : -norm;
      }

      const knobX = Math.max(-SWIPE_MAX_KNOB_PX, Math.min(SWIPE_MAX_KNOB_PX, dx));
      this.swipeKnob.style.transform = `translate3d(${knobX}px, 0, 0)`;

      // Follow extreme drags slightly so reversing direction feels instant
      if (absDx > SWIPE_FULL_LOCK_PX + 24) {
        this.swipeOriginX += (dx > 0 ? 1 : -1) * (absDx - (SWIPE_FULL_LOCK_PX + 24));
        this.swipeKnobWrap.style.left = `${this.swipeOriginX}px`;
      }
    };

    const onEnd = (event: PointerEvent): void => {
      if (this.swipePointerId !== event.pointerId) return;
      this.swipePointerId = null;
      this.swipeSteer = 0;
      this.swipeKnobWrap.classList.add('hidden');
      this.swipeKnob.style.transform = 'translate3d(0, 0, 0)';
      zone.classList.remove('active');
    };

    const onContext = (event: MouseEvent): void => {
      event.preventDefault();
    };

    zone.addEventListener('pointerdown', onDown, { passive: false });
    zone.addEventListener('pointermove', onMove, { passive: false });
    zone.addEventListener('pointerup', onEnd);
    zone.addEventListener('pointercancel', onEnd);
    zone.addEventListener('lostpointercapture', onEnd);
    zone.addEventListener('contextmenu', onContext);

    this.cleanupFns.push(() => {
      zone.removeEventListener('pointerdown', onDown);
      zone.removeEventListener('pointermove', onMove);
      zone.removeEventListener('pointerup', onEnd);
      zone.removeEventListener('pointercancel', onEnd);
      zone.removeEventListener('lostpointercapture', onEnd);
      zone.removeEventListener('contextmenu', onContext);
    });
  }

  private bindSteerButton(el: HTMLButtonElement, pointers: Set<number>): void {
    const onDown = (event: PointerEvent): void => {
      event.preventDefault();
      pointers.add(event.pointerId);
      el.classList.add('active');
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if unsupported
      }
    };

    const onRelease = (event: PointerEvent): void => {
      if (pointers.delete(event.pointerId) && pointers.size === 0) {
        el.classList.remove('active');
      }
    };

    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault();
    };

    el.addEventListener('pointerdown', onDown, { passive: false });
    el.addEventListener('pointerup', onRelease);
    el.addEventListener('pointercancel', onRelease);
    el.addEventListener('lostpointercapture', onRelease);
    el.addEventListener('contextmenu', onContextMenu);

    this.cleanupFns.push(() => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onRelease);
      el.removeEventListener('pointercancel', onRelease);
      el.removeEventListener('lostpointercapture', onRelease);
      el.removeEventListener('contextmenu', onContextMenu);
    });
  }

  private bindActionButton(binding: ButtonBinding): void {
    const { el, pointers } = binding;

    const onDown = (event: PointerEvent): void => {
      event.preventDefault();
      pointers.add(event.pointerId);
      el.classList.add('active');
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if unsupported
      }
    };

    const onRelease = (event: PointerEvent): void => {
      if (pointers.delete(event.pointerId) && pointers.size === 0) {
        el.classList.remove('active');
      }
    };

    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault();
    };

    // Note: Intentionally NO 'pointerleave' listener so slight thumb drift never drops input.
    el.addEventListener('pointerdown', onDown, { passive: false });
    el.addEventListener('pointerup', onRelease);
    el.addEventListener('pointercancel', onRelease);
    el.addEventListener('lostpointercapture', onRelease);
    el.addEventListener('contextmenu', onContextMenu);

    this.cleanupFns.push(() => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onRelease);
      el.removeEventListener('pointercancel', onRelease);
      el.removeEventListener('lostpointercapture', onRelease);
      el.removeEventListener('contextmenu', onContextMenu);
    });
  }

  private readonly handleGlobalCancel = (): void => {
    this.reset();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.reset();
    }
  };
}

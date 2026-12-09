export interface TouchInputSnapshot {
  steer: number;
  drift: boolean;
  nitro: boolean;
}

type ControlButtonId = 'left' | 'right' | 'drift' | 'nitro';

interface ButtonBinding {
  el: HTMLButtonElement;
  pointers: Set<number>;
}

/**
 * Multi-touch landscape HUD buttons using Pointer Events keyed by pointerId
 * so simultaneous steering, drifting, and nitro work reliably on mobile & desktop.
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly leftCluster: HTMLDivElement;
  private readonly bindings: Record<ControlButtonId, ButtonBinding>;
  private readonly snapshot: TouchInputSnapshot = {
    steer: 0,
    drift: false,
    nitro: false,
  };
  private readonly cleanupFns: Array<() => void> = [];

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls hidden';
    this.root.setAttribute('aria-label', 'Touch Controls');

    const leftCluster = document.createElement('div');
    leftCluster.className = 'touch-cluster touch-cluster-left';
    this.leftCluster = leftCluster;

    const rightCluster = document.createElement('div');
    rightCluster.className = 'touch-cluster touch-cluster-right';

    const leftBtn = this.createButton('◀', 'touch-btn touch-btn-steer', 'Steer Left');
    const rightBtn = this.createButton('▶', 'touch-btn touch-btn-steer', 'Steer Right');
    const driftBtn = this.createButton('DRIFT', 'touch-btn touch-btn-drift', 'Drift');
    const nitroBtn = this.createButton('NITRO', 'touch-btn touch-btn-nitro', 'Nitro Boost');

    leftCluster.append(leftBtn, rightBtn);
    rightCluster.append(driftBtn, nitroBtn);
    this.root.append(leftCluster, rightCluster);
    container.appendChild(this.root);

    this.bindings = {
      left: { el: leftBtn, pointers: new Set<number>() },
      right: { el: rightBtn, pointers: new Set<number>() },
      drift: { el: driftBtn, pointers: new Set<number>() },
      nitro: { el: nitroBtn, pointers: new Set<number>() },
    };

    (Object.keys(this.bindings) as ControlButtonId[]).forEach((id) => {
      this.bindPointerEvents(this.bindings[id]);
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

  public setSteerButtonsVisible(visible: boolean): void {
    this.leftCluster.classList.toggle('hidden', !visible);
    if (!visible) {
      this.bindings.left.pointers.clear();
      this.bindings.right.pointers.clear();
      this.bindings.left.el.classList.remove('active');
      this.bindings.right.el.classList.remove('active');
    }
  }

  public reset(): void {
    (Object.keys(this.bindings) as ControlButtonId[]).forEach((id) => {
      const binding = this.bindings[id];
      binding.pointers.clear();
      binding.el.classList.remove('active');
    });
    this.snapshot.steer = 0;
    this.snapshot.drift = false;
    this.snapshot.nitro = false;
  }

  public getInput(): TouchInputSnapshot {
    const left = this.bindings.left.pointers.size > 0 ? 1 : 0;
    const right = this.bindings.right.pointers.size > 0 ? 1 : 0;
    this.snapshot.steer = right - left;
    this.snapshot.drift = this.bindings.drift.pointers.size > 0;
    this.snapshot.nitro = this.bindings.nitro.pointers.size > 0;
    return this.snapshot;
  }

  public dispose(): void {
    this.cleanupFns.forEach((fn) => fn());
    this.cleanupFns.length = 0;
    window.removeEventListener('blur', this.handleGlobalCancel);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.root.remove();
  }

  private createButton(label: string, className: string, ariaLabel: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.setAttribute('aria-label', ariaLabel);
    btn.setAttribute('draggable', 'false');
    return btn;
  }

  private bindPointerEvents(binding: ButtonBinding): void {
    const { el, pointers } = binding;

    const onDown = (event: PointerEvent): void => {
      event.preventDefault();
      pointers.add(event.pointerId);
      el.classList.add('active');
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported for synthetic events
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
    el.addEventListener('pointerleave', onRelease);
    el.addEventListener('lostpointercapture', onRelease);
    el.addEventListener('contextmenu', onContextMenu);

    this.cleanupFns.push(() => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onRelease);
      el.removeEventListener('pointercancel', onRelease);
      el.removeEventListener('pointerleave', onRelease);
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

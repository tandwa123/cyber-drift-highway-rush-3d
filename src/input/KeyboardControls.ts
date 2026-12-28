export interface KeyboardInputSnapshot {
  steer: number;
  drift: boolean;
  nitro: boolean;
  brake: boolean;
}

const PREVENT_DEFAULT_CODES = new Set<string>([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

/**
 * Handles desktop keyboard controls for steering, drifting, nitro, brake, and pause.
 */
export class KeyboardControls {
  private readonly heldKeys = new Set<string>();
  private readonly snapshot: KeyboardInputSnapshot = {
    steer: 0,
    drift: false,
    nitro: false,
    brake: false,
  };
  private gameplayActive = false;
  private onPauseToggle: (() => void) | null;
  private onCameraToggle: (() => void) | null = null;

  constructor(onPauseToggle?: () => void) {
    this.onPauseToggle = onPauseToggle ?? null;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public setPauseCallback(cb: () => void): void {
    this.onPauseToggle = cb;
  }

  public setCameraCallback(cb: () => void): void {
    this.onCameraToggle = cb;
  }

  public setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    if (!active) {
      this.reset();
    }
  }

  public reset(): void {
    this.heldKeys.clear();
    this.snapshot.steer = 0;
    this.snapshot.drift = false;
    this.snapshot.nitro = false;
    this.snapshot.brake = false;
  }

  public getInput(): KeyboardInputSnapshot {
    const left = this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA') ? 1 : 0;
    const right = this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD') ? 1 : 0;
    this.snapshot.steer = right - left;
    this.snapshot.nitro =
      this.heldKeys.has('Space') ||
      this.heldKeys.has('KeyW') ||
      this.heldKeys.has('ArrowUp');
    this.snapshot.drift =
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight');
    this.snapshot.brake =
      this.heldKeys.has('KeyS') ||
      this.heldKeys.has('ArrowDown');
    return this.snapshot;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.reset();
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.gameplayActive && PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }

    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (!event.repeat && this.onPauseToggle) {
        this.onPauseToggle();
      }
      return;
    }

    if (event.code === 'KeyC') {
      if (!event.repeat && this.gameplayActive && this.onCameraToggle) {
        this.onCameraToggle();
      }
      return;
    }

    this.heldKeys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.reset();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.reset();
    }
  };
}

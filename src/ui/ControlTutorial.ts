import type { SteeringMode } from '../config/constants';

const TUTORIAL_DURATION_MS = 5000;

interface TutorialCopy {
  leftTitle: string;
  leftDesc: string;
  rightTitle: string;
  rightDesc: string;
}

function getTutorialCopy(mode: SteeringMode): TutorialCopy {
  switch (mode) {
    case 'swipe':
      return {
        leftTitle: '◀ SWIPE ▶',
        leftDesc: 'बाएँ हिस्से में अँगूठा ड्रैग करके मोड़ें',
        rightTitle: '⚡ NITRO • ↺ DRIFT • ■ BRAKE',
        rightDesc: 'दाएँ अँगूठे से बूस्ट, ड्रिफ्ट और ब्रेक',
      };
    case 'split-edge':
      return {
        leftTitle: '◀ LEFT EDGE',
        leftDesc: 'बाएँ किनारे से बाईं तरफ़ मोड़ें',
        rightTitle: '▶ RIGHT + ⚡ / ↺ / ■',
        rightDesc: 'दाएँ किनारे से राइट, नाइट्रो, ड्रिफ्ट व ब्रेक',
      };
    case 'gyro':
      return {
        leftTitle: '📱 TILT PHONE',
        leftDesc: 'फ़ोन झुकाकर लेन बदलें',
        rightTitle: '⚡ NITRO • ↺ DRIFT • ■ BRAKE',
        rightDesc: 'दाएँ अँगूठे से बूस्ट, ड्रिफ्ट और ब्रेक',
      };
    case 'two-thumb':
    default:
      return {
        leftTitle: '◀  SLIDE / TAP  ▶',
        leftDesc: 'बाएँ अँगूठे से टैप या स्लाइड करके मोड़ें',
        rightTitle: '⚡ NITRO • ↺ DRIFT • ■ BRAKE',
        rightDesc: 'दाएँ अँगूठे से बूस्ट, ड्रिफ्ट और ब्रेक',
      };
  }
}

/**
 * Lightweight 5-second first-time control tutorial overlay tailored to the active SteeringMode.
 * Auto-dismisses after 5 seconds with a visible progress bar, or immediately on tap / click.
 */
export class ControlTutorial {
  private readonly root: HTMLDivElement;
  private readonly leftTitleEl: HTMLDivElement;
  private readonly leftDescEl: HTMLDivElement;
  private readonly rightTitleEl: HTMLDivElement;
  private readonly rightDescEl: HTMLDivElement;
  private readonly progressEl: HTMLDivElement;
  private timerId: number | null = null;
  private onDismiss: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'tutorial-overlay hidden';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');

    const banner = document.createElement('div');
    banner.className = 'tutorial-banner';

    const header = document.createElement('div');
    header.className = 'tutorial-header';
    header.textContent = 'QUICK CONTROLS • TAP TO HIDE';

    const grid = document.createElement('div');
    grid.className = 'tutorial-grid';

    const leftCol = document.createElement('div');
    leftCol.className = 'tutorial-col left';
    this.leftTitleEl = document.createElement('div');
    this.leftTitleEl.className = 'tutorial-key';
    this.leftDescEl = document.createElement('div');
    this.leftDescEl.className = 'tutorial-desc';
    leftCol.append(this.leftTitleEl, this.leftDescEl);

    const divider = document.createElement('div');
    divider.className = 'tutorial-divider';

    const rightCol = document.createElement('div');
    rightCol.className = 'tutorial-col right';
    this.rightTitleEl = document.createElement('div');
    this.rightTitleEl.className = 'tutorial-key';
    this.rightDescEl = document.createElement('div');
    this.rightDescEl.className = 'tutorial-desc';
    rightCol.append(this.rightTitleEl, this.rightDescEl);

    grid.append(leftCol, divider, rightCol);

    const track = document.createElement('div');
    track.className = 'tutorial-track';
    this.progressEl = document.createElement('div');
    this.progressEl.className = 'tutorial-progress';
    track.appendChild(this.progressEl);

    banner.append(header, grid, track);
    this.root.appendChild(banner);
    container.appendChild(this.root);

    this.root.addEventListener('pointerdown', () => {
      this.hide(true);
    });
  }

  public show(mode: SteeringMode, onDismiss?: () => void): void {
    this.clearTimer();
    this.onDismiss = onDismiss ?? null;

    const copy = getTutorialCopy(mode);
    this.leftTitleEl.textContent = copy.leftTitle;
    this.leftDescEl.textContent = copy.leftDesc;
    this.rightTitleEl.textContent = copy.rightTitle;
    this.rightDescEl.textContent = copy.rightDesc;

    this.progressEl.classList.remove('animate');
    this.root.classList.remove('hidden');
    void this.progressEl.offsetWidth;
    this.progressEl.classList.add('animate');

    this.timerId = window.setTimeout(() => {
      this.hide(true);
    }, TUTORIAL_DURATION_MS);
  }

  public hide(notify = false): void {
    const wasVisible = !this.root.classList.contains('hidden');
    this.clearTimer();
    this.progressEl.classList.remove('animate');
    this.root.classList.add('hidden');
    if (notify && wasVisible && this.onDismiss) {
      const cb = this.onDismiss;
      this.onDismiss = null;
      cb();
    } else if (!notify) {
      this.onDismiss = null;
    }
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  public dispose(): void {
    this.clearTimer();
    this.onDismiss = null;
    this.root.remove();
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}

import type { QualityPreset, SteeringMode, SteeringSensitivity } from '../config/constants';
import type { GameSettings } from '../services/StorageService';

export interface SettingsModalCallbacks {
  onMusicVolumeChange: (volume: number) => void;
  onSfxVolumeChange: (volume: number) => void;
  onSteeringModeChange: (mode: SteeringMode) => void;
  onSensitivityChange: (sensitivity: SteeringSensitivity) => void;
  onQualityChange: (preset: QualityPreset) => void;
  onHapticsChange: (enabled: boolean) => void;
  onClose: () => void;
}

/**
 * Zero-blur Settings modal for Music/SFX volume sliders, Split/2-Thumb/Swipe/Gyro steering,
 * Steering Sensitivity (Slow/Normal/Fast), Low/Med/High graphics, and Vibration toggle.
 */
export class SettingsModal {
  private readonly root: HTMLDivElement;
  private readonly musicSlider: HTMLInputElement;
  private readonly musicValEl: HTMLSpanElement;
  private readonly sfxSlider: HTMLInputElement;
  private readonly sfxValEl: HTMLSpanElement;
  private readonly steeringButtons = new Map<SteeringMode, HTMLButtonElement>();
  private readonly sensitivityButtons = new Map<SteeringSensitivity, HTMLButtonElement>();
  private readonly qualityButtons = new Map<QualityPreset, HTMLButtonElement>();
  private readonly hapticsOnBtn: HTMLButtonElement;
  private readonly hapticsOffBtn: HTMLButtonElement;

  constructor(container: HTMLElement, callbacks: SettingsModalCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'overlay-backdrop settings-backdrop hidden';

    const card = document.createElement('div');
    card.className = 'cyber-card settings-card';

    const title = document.createElement('h2');
    title.className = 'cyber-title';
    title.textContent = 'SYSTEM SETTINGS';

    const rows = document.createElement('div');
    rows.className = 'settings-grid';

    // Music slider
    const musicRow = this.createSliderRow('MUSIC', (val) => {
      this.musicValEl.textContent = `${Math.round(val * 100)}%`;
      callbacks.onMusicVolumeChange(val);
    });
    this.musicSlider = musicRow.slider;
    this.musicValEl = musicRow.valEl;

    // SFX slider
    const sfxRow = this.createSliderRow('SFX', (val) => {
      this.sfxValEl.textContent = `${Math.round(val * 100)}%`;
      callbacks.onSfxVolumeChange(val);
    });
    this.sfxSlider = sfxRow.slider;
    this.sfxValEl = sfxRow.valEl;

    // Steering Mode (Split-Edge default first!)
    const steerRow = document.createElement('div');
    steerRow.className = 'setting-row setting-row-wrap';
    const steerLabel = document.createElement('span');
    steerLabel.className = 'setting-label';
    steerLabel.textContent = 'STEERING';
    const steerBtns = document.createElement('div');
    steerBtns.className = 'setting-pills setting-pills-wrap';

    const steeringOptions: ReadonlyArray<{ mode: SteeringMode; label: string }> = [
      { mode: 'split-edge', label: 'SPLIT' },
      { mode: 'two-thumb', label: '2-THUMB' },
      { mode: 'swipe', label: 'SWIPE' },
      { mode: 'gyro', label: 'GYRO' },
    ];
    for (const opt of steeringOptions) {
      const btn = this.createPill(opt.label, () => {
        this.setSteeringMode(opt.mode);
        callbacks.onSteeringModeChange(opt.mode);
      });
      this.steeringButtons.set(opt.mode, btn);
      steerBtns.appendChild(btn);
    }
    steerRow.append(steerLabel, steerBtns);

    // Steering Sensitivity
    const sensRow = document.createElement('div');
    sensRow.className = 'setting-row';
    const sensLabel = document.createElement('span');
    sensLabel.className = 'setting-label';
    sensLabel.textContent = 'SENSITIVITY';
    const sensBtns = document.createElement('div');
    sensBtns.className = 'setting-pills';

    const sensOptions: ReadonlyArray<{ mode: SteeringSensitivity; label: string }> = [
      { mode: 'slow', label: 'SLOW' },
      { mode: 'normal', label: 'NORMAL' },
      { mode: 'fast', label: 'FAST' },
    ];
    for (const opt of sensOptions) {
      const btn = this.createPill(opt.label, () => {
        this.setSensitivity(opt.mode);
        callbacks.onSensitivityChange(opt.mode);
      });
      this.sensitivityButtons.set(opt.mode, btn);
      sensBtns.appendChild(btn);
    }
    sensRow.append(sensLabel, sensBtns);

    // Graphics Quality
    const qualRow = document.createElement('div');
    qualRow.className = 'setting-row';
    const qualLabel = document.createElement('span');
    qualLabel.className = 'setting-label';
    qualLabel.textContent = 'GRAPHICS';
    const qualBtns = document.createElement('div');
    qualBtns.className = 'setting-pills';

    const qualityList: ReadonlyArray<{ preset: QualityPreset; label: string }> = [
      { preset: 'low', label: 'LOW' },
      { preset: 'medium', label: 'MED' },
      { preset: 'high', label: 'HIGH' },
    ];
    for (const q of qualityList) {
      const btn = this.createPill(q.label, () => {
        this.setQuality(q.preset);
        callbacks.onQualityChange(q.preset);
      });
      this.qualityButtons.set(q.preset, btn);
      qualBtns.appendChild(btn);
    }
    qualRow.append(qualLabel, qualBtns);

    // Vibration / Haptics
    const hapRow = document.createElement('div');
    hapRow.className = 'setting-row';
    const hapLabel = document.createElement('span');
    hapLabel.className = 'setting-label';
    hapLabel.textContent = 'VIBRATION';
    const hapBtns = document.createElement('div');
    hapBtns.className = 'setting-pills';

    this.hapticsOnBtn = this.createPill('ON', () => {
      this.setHaptics(true);
      callbacks.onHapticsChange(true);
    });
    this.hapticsOffBtn = this.createPill('OFF', () => {
      this.setHaptics(false);
      callbacks.onHapticsChange(false);
    });
    hapBtns.append(this.hapticsOnBtn, this.hapticsOffBtn);
    hapRow.append(hapLabel, hapBtns);

    rows.append(musicRow.row, sfxRow.row, steerRow, sensRow, qualRow, hapRow);

    const actions = document.createElement('div');
    actions.className = 'action-row';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-primary';
    closeBtn.textContent = 'CLOSE';
    closeBtn.addEventListener('click', () => {
      callbacks.onClose();
    });
    actions.appendChild(closeBtn);

    card.append(title, rows, actions);
    this.root.appendChild(card);
    container.appendChild(this.root);
  }

  public show(settings: GameSettings, quality: QualityPreset): void {
    this.musicSlider.value = String(Math.round(settings.musicVolume * 100));
    this.musicValEl.textContent = `${Math.round(settings.musicVolume * 100)}%`;
    this.sfxSlider.value = String(Math.round(settings.sfxVolume * 100));
    this.sfxValEl.textContent = `${Math.round(settings.sfxVolume * 100)}%`;
    this.setSteeringMode(settings.steeringMode);
    this.setSensitivity(settings.steeringSensitivity);
    this.setQuality(quality);
    this.setHaptics(settings.haptics);
    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  public setSteeringMode(mode: SteeringMode): void {
    this.steeringButtons.forEach((btn, key) => {
      btn.classList.toggle('active', key === mode);
    });
  }

  public setSensitivity(sensitivity: SteeringSensitivity): void {
    this.sensitivityButtons.forEach((btn, key) => {
      btn.classList.toggle('active', key === sensitivity);
    });
  }

  public setQuality(preset: QualityPreset): void {
    this.qualityButtons.forEach((btn, key) => {
      btn.classList.toggle('active', key === preset);
    });
  }

  public setHaptics(enabled: boolean): void {
    this.hapticsOnBtn.classList.toggle('active', enabled);
    this.hapticsOffBtn.classList.toggle('active', !enabled);
  }

  public dispose(): void {
    this.root.remove();
  }

  private createPill(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private createSliderRow(
    label: string,
    onChange: (value: number) => void
  ): { row: HTMLDivElement; slider: HTMLInputElement; valEl: HTMLSpanElement } {
    const row = document.createElement('div');
    row.className = 'setting-row';

    const labelEl = document.createElement('span');
    labelEl.className = 'setting-label';
    labelEl.textContent = label;

    const controlWrap = document.createElement('div');
    controlWrap.className = 'setting-slider-wrap';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.step = '5';
    slider.className = 'cyber-slider';

    const valEl = document.createElement('span');
    valEl.className = 'setting-slider-val';
    valEl.textContent = '50%';

    slider.addEventListener('input', () => {
      onChange(Number(slider.value) / 100);
    });

    controlWrap.append(slider, valEl);
    row.append(labelEl, controlWrap);
    return { row, slider, valEl };
  }
}

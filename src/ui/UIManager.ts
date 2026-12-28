import type { CarStatKey } from '../config/cars';
import type { QualityPreset, SteeringMode } from '../config/constants';
import type { MissionDef } from '../config/missions';
import type { GamePhase, RunSnapshot } from '../game/GameState';
import type { MissionSlotState } from '../game/MissionManager';
import type { GameSettings } from '../services/StorageService';
import { ControlTutorial } from './ControlTutorial';
import { GameOverModal } from './GameOverModal';
import { GarageScreen, type GarageViewState } from './GarageScreen';
import { HudOverlay } from './HudOverlay';
import { MainMenu } from './MainMenu';
import { SettingsModal } from './SettingsModal';

export interface UIManagerCallbacks {
  onStart: () => void;
  onOpenGarage: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onRevive: () => void;
  onDoubleCoins: () => void;
  onQualityChange: (preset: QualityPreset) => void;
  onMusicVolumeChange: (volume: number) => void;
  onSfxVolumeChange: (volume: number) => void;
  onSteeringModeChange: (mode: SteeringMode) => void;
  onHapticsChange: (enabled: boolean) => void;
  onToggleMute: () => boolean;
  onToggleCamera: () => void;
  onGaragePrevCar: () => void;
  onGarageNextCar: () => void;
  onGarageSelectOrUnlock: () => void;
  onGarageUpgradeStat: (stat: CarStatKey) => void;
  onGaragePaintChange: (hex: number) => void;
  onGarageUnderglowChange: (hex: number) => void;
  onGarageRotateDrag: (deltaX: number) => void;
  onExitApp?: () => void;
}

/**
 * Coordinates MainMenu, GarageScreen, SettingsModal, HudOverlay,
 * ControlTutorial, Pause overlay, Exit Confirmation, and GameOverModal based on GamePhase.
 */
export class UIManager {
  private readonly mainMenu: MainMenu;
  private readonly garage: GarageScreen;
  private readonly settingsModal: SettingsModal;
  private readonly hud: HudOverlay;
  private readonly tutorial: ControlTutorial;
  private readonly gameOver: GameOverModal;
  private readonly pauseRoot: HTMLDivElement;
  private readonly exitConfirmRoot: HTMLDivElement;
  private readonly muteBtn: HTMLButtonElement;

  constructor(container: HTMLElement, callbacks: UIManagerCallbacks) {
    this.mainMenu = new MainMenu(container, {
      onStart: callbacks.onStart,
      onOpenGarage: callbacks.onOpenGarage,
      onOpenSettings: () => {
        this.openSettingsFromExternal?.();
      },
    });

    this.garage = new GarageScreen(container, {
      onPrevCar: callbacks.onGaragePrevCar,
      onNextCar: callbacks.onGarageNextCar,
      onSelectOrUnlock: callbacks.onGarageSelectOrUnlock,
      onUpgradeStat: callbacks.onGarageUpgradeStat,
      onPaintChange: callbacks.onGaragePaintChange,
      onUnderglowChange: callbacks.onGarageUnderglowChange,
      onRotateDrag: callbacks.onGarageRotateDrag,
      onBack: callbacks.onMainMenu,
      onRace: callbacks.onStart,
    });

    this.settingsModal = new SettingsModal(container, {
      onMusicVolumeChange: callbacks.onMusicVolumeChange,
      onSfxVolumeChange: callbacks.onSfxVolumeChange,
      onSteeringModeChange: callbacks.onSteeringModeChange,
      onQualityChange: callbacks.onQualityChange,
      onHapticsChange: callbacks.onHapticsChange,
      onClose: () => {
        this.settingsModal.hide();
      },
    });

    this.hud = new HudOverlay(container, callbacks.onPause, callbacks.onToggleCamera);
    this.tutorial = new ControlTutorial(container);

    this.gameOver = new GameOverModal(container, {
      onRevive: callbacks.onRevive,
      onDoubleCoins: callbacks.onDoubleCoins,
      onRestart: callbacks.onRestart,
      onMainMenu: callbacks.onMainMenu,
    });

    // Pause Overlay
    this.pauseRoot = document.createElement('div');
    this.pauseRoot.className = 'overlay-backdrop hidden';

    const pauseCard = document.createElement('div');
    pauseCard.className = 'cyber-card';

    const pauseTitle = document.createElement('h2');
    pauseTitle.className = 'cyber-title';
    pauseTitle.textContent = 'RACE PAUSED';

    const pauseSub = document.createElement('div');
    pauseSub.className = 'cyber-subtitle';
    pauseSub.textContent = 'SYSTEM STANDBY';

    const pauseActions = document.createElement('div');
    pauseActions.className = 'action-row';

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'btn-primary';
    resumeBtn.textContent = 'RESUME';
    resumeBtn.addEventListener('click', () => {
      callbacks.onResume();
    });

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'btn-secondary';
    restartBtn.textContent = 'RESTART';
    restartBtn.addEventListener('click', () => {
      callbacks.onRestart();
    });

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'btn-secondary';
    this.muteBtn.textContent = 'AUDIO: ON';
    this.muteBtn.addEventListener('click', () => {
      const isMuted = callbacks.onToggleMute();
      this.setMutedState(isMuted);
    });

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn-secondary';
    settingsBtn.textContent = 'SETTINGS';
    settingsBtn.addEventListener('click', () => {
      this.openSettingsFromExternal?.();
    });

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'btn-secondary';
    menuBtn.textContent = 'MAIN MENU';
    menuBtn.addEventListener('click', () => {
      callbacks.onMainMenu();
    });

    pauseActions.append(resumeBtn, restartBtn, this.muteBtn, settingsBtn, menuBtn);
    pauseCard.append(pauseTitle, pauseSub, pauseActions);
    this.pauseRoot.appendChild(pauseCard);
    container.appendChild(this.pauseRoot);

    // Android Hardware Back Exit Confirmation Overlay (zero blur)
    this.exitConfirmRoot = document.createElement('div');
    this.exitConfirmRoot.className = 'overlay-backdrop settings-backdrop hidden';

    const exitCard = document.createElement('div');
    exitCard.className = 'cyber-card settings-card';

    const exitTitle = document.createElement('h2');
    exitTitle.className = 'cyber-title';
    exitTitle.textContent = 'EXIT GAME?';

    const exitSub = document.createElement('div');
    exitSub.className = 'cyber-subtitle';
    exitSub.textContent = 'YOUR PROGRESS IS SAVED';

    const exitActions = document.createElement('div');
    exitActions.className = 'action-row';

    const stayBtn = document.createElement('button');
    stayBtn.type = 'button';
    stayBtn.className = 'btn-primary';
    stayBtn.textContent = 'STAY';
    stayBtn.addEventListener('click', () => {
      this.hideExitConfirm();
    });

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'btn-secondary';
    exitBtn.textContent = 'EXIT';
    exitBtn.addEventListener('click', () => {
      this.hideExitConfirm();
      callbacks.onExitApp?.();
    });

    exitActions.append(stayBtn, exitBtn);
    exitCard.append(exitTitle, exitSub, exitActions);
    this.exitConfirmRoot.appendChild(exitCard);
    container.appendChild(this.exitConfirmRoot);
  }

  private openSettingsFromExternal: (() => void) | null = null;

  public setSettingsOpener(opener: () => void): void {
    this.openSettingsFromExternal = opener;
  }

  public showSettings(settings: GameSettings, quality: QualityPreset): void {
    this.settingsModal.show(settings, quality);
  }

  public hideSettings(): void {
    this.settingsModal.hide();
  }

  public isSettingsVisible(): boolean {
    return this.settingsModal.isVisible();
  }

  public showExitConfirm(): void {
    this.exitConfirmRoot.classList.remove('hidden');
  }

  public hideExitConfirm(): void {
    this.exitConfirmRoot.classList.add('hidden');
  }

  public isExitConfirmVisible(): boolean {
    return !this.exitConfirmRoot.classList.contains('hidden');
  }

  public showTutorial(mode: SteeringMode, onDismiss?: () => void): void {
    this.tutorial.show(mode, onDismiss);
  }

  public hideTutorial(): void {
    this.tutorial.hide(false);
  }

  public setPhase(
    phase: GamePhase,
    snapshot?: RunSnapshot,
    missions?: readonly MissionSlotState[],
    completedThisRun?: readonly MissionDef[]
  ): void {
    this.mainMenu.setVisible(phase === 'MENU');
    this.garage.setVisible(phase === 'GARAGE');
    this.hud.setVisible(phase === 'PLAYING' || phase === 'PAUSED');
    this.pauseRoot.classList.toggle('hidden', phase !== 'PAUSED');

    if (phase !== 'PLAYING') {
      this.tutorial.hide(false);
    }

    if (phase !== 'MENU') {
      this.hideExitConfirm();
    }

    if (phase !== 'MENU' && phase !== 'PAUSED') {
      this.settingsModal.hide();
    }

    if (phase === 'CRASHED' && snapshot) {
      this.gameOver.show(snapshot, missions, completedThisRun);
    } else {
      this.gameOver.hide();
    }
  }

  public setMenuMeta(
    highScore: number,
    totalCoins: number,
    carName: string,
    missions: readonly MissionSlotState[]
  ): void {
    this.mainMenu.setStats(highScore, totalCoins);
    this.mainMenu.setSelectedCar(carName);
    this.mainMenu.setMissions(missions);
  }

  public updateGarage(state: GarageViewState): void {
    this.garage.update(state);
  }

  public setMutedState(isMuted: boolean): void {
    this.muteBtn.textContent = isMuted ? 'AUDIO: OFF' : 'AUDIO: ON';
  }

  public updateHud(snapshot: RunSnapshot): void {
    this.hud.update(snapshot);
  }

  public showCloseCallToast(combo: number, count = 1): void {
    this.hud.showCloseCallToast(combo, count);
  }

  public showAirTimeToast(points = 150): void {
    this.hud.showAirTimeToast(points);
  }

  public showMissionToast(title: string, rewardCoins: number): void {
    this.hud.showMissionToast(title, rewardCoins);
  }

  public showZoneBanner(zoneIndex: number, name: string, subtitle: string): void {
    this.hud.showZoneBanner(zoneIndex, name, subtitle);
  }

  public setBossAlert(active: boolean, laneNumber = -1, firing = false): void {
    this.hud.setBossAlert(active, laneNumber, firing);
  }

  public showBossDodgeToast(points = 200): void {
    this.hud.showBossDodgeToast(points);
  }

  public dispose(): void {
    this.mainMenu.dispose();
    this.garage.dispose();
    this.settingsModal.dispose();
    this.hud.dispose();
    this.tutorial.dispose();
    this.gameOver.dispose();
    this.pauseRoot.remove();
    this.exitConfirmRoot.remove();
  }
}

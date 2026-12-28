import './style.css';
import { App as CapApp } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';
import { resumeSharedAudioContext, suspendSharedAudioContext } from './audio/AudioCore';
import { AudioManager } from './audio/AudioManager';
import { SynthSfx } from './audio/SynthSfx';
import {
  CARS,
  MAX_UPGRADE_LEVEL,
  getCarDef,
  getUpgradeCost,
  type CarId,
  type CarStatKey,
} from './config/cars';
import {
  PHYSICS,
  type CameraMode,
  type QualityPreset,
  type SteeringMode,
} from './config/constants';
import type { MissionDef } from './config/missions';
import { GameEngine } from './engine/GameEngine';
import { BossManager } from './game/BossManager';
import type { GamePhase, RunSnapshot } from './game/GameState';
import { HighwayManager } from './game/HighwayManager';
import { MissionManager } from './game/MissionManager';
import { PickupManager } from './game/PickupManager';
import { PlayerCar } from './game/PlayerCar';
import { ScoreSystem } from './game/ScoreSystem';
import { TrafficManager } from './game/TrafficManager';
import { VfxManager } from './game/VfxManager';
import { InputManager } from './input/InputManager';
import { MockAdProvider } from './services/AdService';
import { HapticsService } from './services/HapticsService';
import { StorageService, type SaveData } from './services/StorageService';
import { UIManager } from './ui/UIManager';

async function initCapacitorShell(): Promise<void> {
  try {
    await StatusBar.hide();
  } catch {
    // No-op in desktop/mobile web browser
  }
  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // No-op when orientation lock is unsupported outside fullscreen/native
  }
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) {
    throw new Error('Missing #game-canvas or #ui-root element in index.html');
  }

  void initCapacitorShell();

  const storage = new StorageService();
  const saveData: SaveData = await storage.load();

  const engine = new GameEngine(canvas, saveData.quality);
  engine.setQuality(saveData.quality);

  const playerCar = new PlayerCar(engine.scene);
  const highwayManager = new HighwayManager(engine.scene, engine.fog, engine);
  const trafficManager = new TrafficManager(engine.scene);
  const pickupManager = new PickupManager(engine.scene);
  const vfxManager = new VfxManager(engine.scene);
  const bossManager = new BossManager(engine.scene);
  vfxManager.setQuality(saveData.quality);
  const scoreSystem = new ScoreSystem(saveData.highScore, saveData.totalCoins);
  const missionManager = new MissionManager(saveData.missions);

  const sfx = new SynthSfx();
  const audioManager = new AudioManager();
  const haptics = new HapticsService();
  const adService = new MockAdProvider();

  sfx.setVolume(saveData.settings.sfxVolume);
  audioManager.setMusicVolume(saveData.settings.musicVolume);
  haptics.setEnabled(saveData.settings.haptics);

  let phase: GamePhase = 'MENU';
  let cameraMode: CameraMode = 'chase';
  let previewCarIndex = Math.max(
    0,
    CARS.findIndex((c) => c.id === saveData.selectedCarId)
  );
  let garageYaw = -0.65;
  let garageYawVel = 0;
  let garagePopScale = 1;
  let elapsedTime = 0;
  let attractDist = 0;
  let closeCallShake = 0;
  let reviveUsed = false;
  let coinsDoubled = false;
  let muted = false;
  let fpsFrames = 0;
  let fpsElapsed = 0;
  let currentFps = 60;
  let currentZoneId = 'night_city';
  let currentZoneName = 'NEON NIGHT CITY';
  let showTutorialOnNextPlay = !saveData.tutorialSeen;
  const completedMissionsThisRun: MissionDef[] = [];

  const applySelectedCarToPlayer = (carId: CarId): void => {
    const upgrades = saveData.carUpgrades[carId];
    const paint = saveData.carPaints[carId];
    const glow = saveData.carUnderglows[carId];
    playerCar.setCarConfig(carId, upgrades, paint, glow);
  };

  applySelectedCarToPlayer(saveData.selectedCarId);

  const persistSave = (): void => {
    const scoreState = scoreSystem.getState();
    saveData.highScore = scoreState.highScore;
    saveData.totalCoins = scoreState.totalCoins;
    saveData.quality = engine.getQuality();
    saveData.missions = missionManager.serialize();
    void storage.saveAll(saveData);
  };

  const snapshot: RunSnapshot = {
    phase: 'MENU',
    score: 0,
    highScore: saveData.highScore,
    distanceMeters: 0,
    speedKmh: 0,
    nitro: 50,
    isNitroActive: false,
    isDrifting: false,
    isBraking: false,
    driftCombo: 1,
    closeCallCombo: 0,
    coinsRun: 0,
    totalCoins: saveData.totalCoins,
    nearMisses: 0,
    zoneName: currentZoneName,
    zoneId: currentZoneId,
    cameraMode,
    fps: 60,
    isNewBest: false,
    magnetRemaining: 0,
    shieldActive: false,
    reviveUsed: false,
    coinsDoubled: false,
    selectedCarId: saveData.selectedCarId,
  };

  const syncSnapshotFromState = (): void => {
    const state = scoreSystem.getState();
    snapshot.phase = phase;
    snapshot.score = state.score;
    snapshot.highScore = state.highScore;
    snapshot.distanceMeters = state.distanceMeters;
    snapshot.coinsRun = state.coinsRun;
    snapshot.totalCoins = state.totalCoins;
    snapshot.nearMisses = state.nearMisses;
    snapshot.driftCombo = state.driftCombo;
    snapshot.closeCallCombo = state.closeCallCombo;
    snapshot.isNewBest = state.isNewBest;
    snapshot.cameraMode = cameraMode;
    snapshot.fps = currentFps;
    snapshot.zoneId = currentZoneId;
    snapshot.zoneName = currentZoneName;
    snapshot.magnetRemaining = playerCar.magnetTimer;
    snapshot.shieldActive = playerCar.hasShield;
    snapshot.reviveUsed = reviveUsed;
    snapshot.coinsDoubled = coinsDoubled;
    snapshot.selectedCarId = saveData.selectedCarId;
  };

  const inputManager = new InputManager(uiRoot);
  inputManager.setSteeringMode(saveData.settings.steeringMode);

  const refreshMenuMeta = (): void => {
    const state = scoreSystem.getState();
    const carDef = getCarDef(saveData.selectedCarId);
    uiManager.setMenuMeta(
      state.highScore,
      state.totalCoins,
      carDef.name,
      missionManager.getActiveMissions()
    );
  };

  const refreshGarageView = (): void => {
    const previewCar = CARS[previewCarIndex] ?? CARS[0]!;
    const scoreState = scoreSystem.getState();
    uiManager.updateGarage({
      previewCarId: previewCar.id,
      equippedCarId: saveData.selectedCarId,
      unlockedCars: saveData.unlockedCars,
      totalCoins: scoreState.totalCoins,
      upgrades: saveData.carUpgrades[previewCar.id],
      paintHex: saveData.carPaints[previewCar.id],
      underglowHex: saveData.carUnderglows[previewCar.id],
    });
  };

  const setPhase = (nextPhase: GamePhase): void => {
    phase = nextPhase;
    snapshot.phase = nextPhase;
    inputManager.setGameplayActive(nextPhase === 'PLAYING');
    if (nextPhase !== 'PLAYING') {
      inputManager.reset();
      sfx.updateEngine(0, false, false);
    }
    audioManager.setPausedDuck(nextPhase === 'PAUSED');

    if (nextPhase === 'MENU') {
      void adService.showBanner();
    } else {
      void adService.hideBanner();
    }

    syncSnapshotFromState();
    uiManager.setPhase(
      nextPhase,
      snapshot,
      missionManager.getActiveMissions(),
      completedMissionsThisRun
    );
  };

  const unlockAudio = (): void => {
    sfx.unlock();
    audioManager.startMusic();
  };

  const startNewRun = (): void => {
    unlockAudio();
    sfx.playClick();
    applySelectedCarToPlayer(saveData.selectedCarId);
    playerCar.reset();
    highwayManager.reset();
    trafficManager.reset();
    pickupManager.reset();
    vfxManager.reset();
    bossManager.reset();
    scoreSystem.resetRun();
    completedMissionsThisRun.length = 0;
    reviveUsed = false;
    coinsDoubled = false;
    closeCallShake = 0;
    currentZoneId = 'night_city';
    currentZoneName = 'NEON NIGHT CITY';
    audioManager.setZoneMood('night_city');
    playerCar.rig.group.scale.set(1, 1, 1);
    engine.cameraRig.setMode(cameraMode);
    engine.cameraRig.reset();
    snapshot.speedKmh = 0;
    snapshot.nitro = playerCar.nitro;
    snapshot.isNitroActive = false;
    snapshot.isDrifting = false;
    snapshot.isBraking = false;
    setPhase('PLAYING');
    if (showTutorialOnNextPlay) {
      showTutorialOnNextPlay = false;
      uiManager.showTutorial(saveData.settings.steeringMode, () => {
        if (!saveData.tutorialSeen) {
          saveData.tutorialSeen = true;
          persistSave();
        }
      });
    } else {
      uiManager.showZoneBanner(1, 'NEON NIGHT CITY', 'CYAN METROPOLIS • ARCH SECTOR');
    }
    uiManager.updateHud(snapshot);
  };

  const openGarage = (): void => {
    unlockAudio();
    sfx.playClick();
    previewCarIndex = Math.max(
      0,
      CARS.findIndex((c) => c.id === saveData.selectedCarId)
    );
    garageYaw = -0.65;
    garageYawVel = 0;
    garagePopScale = 0.88;
    playerCar.reset();
    const previewCar = CARS[previewCarIndex] ?? CARS[0]!;
    applySelectedCarToPlayer(previewCar.id);
    refreshGarageView();
    setPhase('GARAGE');
  };

  const pauseRun = (): void => {
    if (phase !== 'PLAYING') return;
    sfx.playClick();
    setPhase('PAUSED');
  };

  const resumeRun = (): void => {
    if (phase !== 'PAUSED') return;
    unlockAudio();
    sfx.playClick();
    setPhase('PLAYING');
    if (showTutorialOnNextPlay) {
      showTutorialOnNextPlay = false;
      uiManager.showTutorial(saveData.settings.steeringMode);
    }
  };

  const togglePause = (): void => {
    if (phase === 'PLAYING') {
      pauseRun();
    } else if (phase === 'PAUSED') {
      resumeRun();
    }
  };

  const toggleCameraMode = (): void => {
    if (phase !== 'PLAYING') return;
    unlockAudio();
    sfx.playClick();
    cameraMode = cameraMode === 'chase' ? 'hood' : 'chase';
    engine.cameraRig.setMode(cameraMode);
    snapshot.cameraMode = cameraMode;
    uiManager.updateHud(snapshot);
  };

  const returnToMainMenu = (): void => {
    sfx.playClick();
    applySelectedCarToPlayer(saveData.selectedCarId);
    playerCar.reset();
    playerCar.rig.group.scale.set(1, 1, 1);
    highwayManager.reset();
    trafficManager.reset();
    pickupManager.reset();
    vfxManager.reset();
    bossManager.reset();
    audioManager.setZoneMood('night_city');
    closeCallShake = 0;
    engine.cameraRig.setMode('chase');
    engine.cameraRig.reset();
    refreshMenuMeta();
    setPhase('MENU');
  };

  const handleRevive = async (): Promise<void> => {
    if (phase !== 'CRASHED' || reviveUsed) return;
    sfx.playClick();
    const rewarded = await adService.showRewardedRevive();
    if (!rewarded) return;

    reviveUsed = true;
    trafficManager.clearNearPlayer(-65, 22);
    playerCar.grantReviveShield(2.8);
    playerCar.speed = Math.max(playerCar.speed, PHYSICS.baseSpeed);
    closeCallShake = 0;
    haptics.medium();
    sfx.playPowerup();
    setPhase('PLAYING');
  };

  const handleDoubleCoins = async (): Promise<void> => {
    if (phase !== 'CRASHED' || coinsDoubled) return;
    sfx.playClick();
    const rewarded = await adService.showRewardedDoubleCoins();
    if (!rewarded) return;

    coinsDoubled = true;
    const currentRunCoins = scoreSystem.getState().coinsRun;
    if (currentRunCoins > 0) {
      scoreSystem.addBonusCoins(currentRunCoins);
      persistSave();
    }
    sfx.playCoin();
    haptics.medium();
    refreshMenuMeta();
    syncSnapshotFromState();
    uiManager.setPhase(
      'CRASHED',
      snapshot,
      missionManager.getActiveMissions(),
      completedMissionsThisRun
    );
  };

  const handleQualityChange = (preset: QualityPreset): void => {
    unlockAudio();
    sfx.playClick();
    engine.setQuality(preset);
    vfxManager.setQuality(preset);
    persistSave();
  };

  const handleMusicVolumeChange = (volume: number): void => {
    unlockAudio();
    saveData.settings.musicVolume = volume;
    audioManager.setMusicVolume(volume);
    persistSave();
  };

  const handleSfxVolumeChange = (volume: number): void => {
    unlockAudio();
    saveData.settings.sfxVolume = volume;
    sfx.setVolume(volume);
    persistSave();
  };

  const handleSteeringModeChange = (mode: SteeringMode): void => {
    unlockAudio();
    sfx.playClick();
    if (mode === 'gyro') {
      void inputManager.requestGyroPermission();
    }
    saveData.settings.steeringMode = mode;
    inputManager.setSteeringMode(mode);
    showTutorialOnNextPlay = true;
    persistSave();
  };

  const handleHapticsChange = (enabled: boolean): void => {
    sfx.playClick();
    saveData.settings.haptics = enabled;
    haptics.setEnabled(enabled);
    if (enabled) haptics.light();
    persistSave();
  };

  const handleToggleMute = (): boolean => {
    unlockAudio();
    muted = !muted;
    sfx.setMuted(muted);
    audioManager.setMuted(muted);
    if (!muted) {
      sfx.playClick();
    }
    return muted;
  };

  const cycleGarageCar = (dir: -1 | 1): void => {
    sfx.playClick();
    previewCarIndex = (previewCarIndex + dir + CARS.length) % CARS.length;
    const car = CARS[previewCarIndex]!;
    applySelectedCarToPlayer(car.id);
    garagePopScale = 0.86;
    garageYawVel += dir * 1.4;
    refreshGarageView();
  };

  const handleGarageSelectOrUnlock = (): void => {
    const car = CARS[previewCarIndex]!;
    const unlocked = saveData.unlockedCars.includes(car.id);
    if (unlocked) {
      sfx.playClick();
      saveData.selectedCarId = car.id;
      applySelectedCarToPlayer(car.id);
      persistSave();
      refreshMenuMeta();
      refreshGarageView();
      return;
    }

    const total = scoreSystem.getState().totalCoins;
    if (total < car.price) return;

    scoreSystem.setTotalCoins(total - car.price);
    saveData.unlockedCars.push(car.id);
    saveData.selectedCarId = car.id;
    applySelectedCarToPlayer(car.id);
    sfx.playPowerup();
    haptics.medium();
    persistSave();
    refreshMenuMeta();
    refreshGarageView();
  };

  const handleGarageUpgradeStat = (stat: CarStatKey): void => {
    const car = CARS[previewCarIndex]!;
    if (!saveData.unlockedCars.includes(car.id)) return;
    const upgrades = saveData.carUpgrades[car.id];
    const currentLevel = upgrades[stat];
    if (currentLevel >= MAX_UPGRADE_LEVEL) return;

    const cost = getUpgradeCost(currentLevel);
    const total = scoreSystem.getState().totalCoins;
    if (total < cost) return;

    upgrades[stat] = currentLevel + 1;
    scoreSystem.setTotalCoins(total - cost);
    applySelectedCarToPlayer(car.id);
    garagePopScale = 1.06;
    sfx.playPowerup();
    haptics.light();
    persistSave();
    refreshMenuMeta();
    refreshGarageView();
  };

  const handleGaragePaintChange = (hex: number): void => {
    const car = CARS[previewCarIndex]!;
    if (!saveData.unlockedCars.includes(car.id)) return;
    saveData.carPaints[car.id] = hex;
    applySelectedCarToPlayer(car.id);
    sfx.playClick();
    persistSave();
    refreshGarageView();
  };

  const handleGarageUnderglowChange = (hex: number): void => {
    const car = CARS[previewCarIndex]!;
    if (!saveData.unlockedCars.includes(car.id)) return;
    saveData.carUnderglows[car.id] = hex;
    applySelectedCarToPlayer(car.id);
    sfx.playClick();
    persistSave();
    refreshGarageView();
  };

  const handleGarageRotateDrag = (deltaX: number): void => {
    const step = deltaX * 0.012;
    garageYaw += step;
    garageYawVel = step * 18;
  };

  const uiManager = new UIManager(uiRoot, {
    onStart: startNewRun,
    onOpenGarage: openGarage,
    onPause: pauseRun,
    onResume: resumeRun,
    onRestart: startNewRun,
    onMainMenu: returnToMainMenu,
    onRevive: () => {
      void handleRevive();
    },
    onDoubleCoins: () => {
      void handleDoubleCoins();
    },
    onQualityChange: handleQualityChange,
    onMusicVolumeChange: handleMusicVolumeChange,
    onSfxVolumeChange: handleSfxVolumeChange,
    onSteeringModeChange: handleSteeringModeChange,
    onHapticsChange: handleHapticsChange,
    onToggleMute: handleToggleMute,
    onToggleCamera: toggleCameraMode,
    onGaragePrevCar: () => cycleGarageCar(-1),
    onGarageNextCar: () => cycleGarageCar(1),
    onGarageSelectOrUnlock: handleGarageSelectOrUnlock,
    onGarageUpgradeStat: handleGarageUpgradeStat,
    onGaragePaintChange: handleGaragePaintChange,
    onGarageUnderglowChange: handleGarageUnderglowChange,
    onGarageRotateDrag: handleGarageRotateDrag,
    onExitApp: () => {
      void CapApp.exitApp().catch(() => {
        // No-op in browser preview
      });
    },
  });

  uiManager.setSettingsOpener(() => {
    unlockAudio();
    sfx.playClick();
    uiManager.showSettings(saveData.settings, engine.getQuality());
  });

  inputManager.setPauseCallback(togglePause);
  inputManager.setCameraCallback(toggleCameraMode);
  uiManager.setMutedState(muted);
  refreshMenuMeta();
  setPhase('MENU');

  // Smooth fast Splash/Loading fade-out (~0.95s total visible, then removed from hit-testing)
  const splashEl = document.getElementById('splash-screen');
  if (splashEl) {
    window.setTimeout(() => {
      splashEl.classList.add('splash-fade-out');
      window.setTimeout(() => {
        splashEl.remove();
      }, 420);
    }, 680);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'PLAYING') {
      setPhase('PAUSED');
    }
    if (document.hidden) {
      suspendSharedAudioContext();
    } else if (!muted) {
      resumeSharedAudioContext();
    }
  });

  // Android Hardware Back Button & App Pause/Resume Lifecycle (@capacitor/app)
  try {
    void CapApp.addListener('backButton', () => {
      if (uiManager.isExitConfirmVisible()) {
        uiManager.hideExitConfirm();
        return;
      }
      if (uiManager.isSettingsVisible()) {
        uiManager.hideSettings();
        return;
      }
      if (phase === 'GARAGE' || phase === 'CRASHED') {
        returnToMainMenu();
      } else if (phase === 'PLAYING') {
        pauseRun();
      } else if (phase === 'PAUSED') {
        resumeRun();
      } else {
        uiManager.showExitConfirm();
      }
    }).catch(() => {});

    void CapApp.addListener('pause', () => {
      inputManager.reset();
      if (phase === 'PLAYING') {
        setPhase('PAUSED');
      }
      sfx.setMuted(true);
      audioManager.setMuted(true);
      suspendSharedAudioContext();
    }).catch(() => {});

    void CapApp.addListener('resume', () => {
      sfx.setMuted(muted);
      audioManager.setMuted(muted);
      if (!muted) {
        resumeSharedAudioContext();
      }
    }).catch(() => {});
  } catch {
    // No-op in environments without Capacitor native bridge
  }

  let lastTime = performance.now();

  const frame = (now: number): void => {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Rolling FPS calculation
    fpsFrames += 1;
    fpsElapsed += dt;
    if (fpsElapsed >= 0.5) {
      currentFps = Math.round(fpsFrames / fpsElapsed);
      fpsFrames = 0;
      fpsElapsed = 0;
    }

    if (phase === 'MENU') {
      elapsedTime += dt;
      attractDist += 28 * dt;
      const zone = highwayManager.update(dt, 28, attractDist);
      currentZoneId = zone.zoneId;
      currentZoneName = zone.zoneName;
      // Gentle showroom orbit around the live cruising 3D player car
      const sway = Math.sin(elapsedTime * 0.48) * 1.6;
      playerCar.rig.group.position.set(0, 0, 0);
      playerCar.rig.group.rotation.y = Math.sin(elapsedTime * 0.35) * 0.14;
      playerCar.rig.bodyGroup.rotation.set(0, 0, Math.sin(elapsedTime * 0.48) * 0.025);
      for (let i = 0; i < playerCar.rig.wheels.length; i++) {
        playerCar.rig.wheels[i]!.rotation.x -= dt * 36;
      }
      if (Math.abs(engine.camera.fov - 56) > 0.1) {
        engine.camera.fov = 56;
        engine.camera.updateProjectionMatrix();
      }
      engine.camera.position.set(2.85 + sway, 2.05, 5.85);
      engine.camera.lookAt(0, 0.85, -1.6);
    } else if (phase === 'GARAGE') {
      attractDist += 8 * dt;
      highwayManager.update(dt, 8, attractDist);
      garageYawVel *= Math.exp(-5.5 * dt);
      garageYaw += (0.42 + garageYawVel) * dt;
      garagePopScale += (1 - garagePopScale) * (1 - Math.exp(-12 * dt));
      playerCar.rig.group.rotation.y = garageYaw;
      playerCar.rig.group.scale.set(garagePopScale, garagePopScale, garagePopScale);
      if (Math.abs(engine.camera.fov - 46) > 0.1) {
        engine.camera.fov = 46;
        engine.camera.updateProjectionMatrix();
      }
      engine.camera.position.set(2.3, 1.85, 5.75);
      engine.camera.lookAt(1.15, 0.62, 0);
    } else if (phase === 'PLAYING') {
      elapsedTime += dt;
      const input = inputManager.getState();
      const carStep = playerCar.update(dt, input, elapsedTime);
      const { halfW, halfL } = playerCar.getHalfExtents();
      const currentDist = scoreSystem.getState().distanceMeters;

      const trafficResult = trafficManager.update(
        dt,
        playerCar.speed,
        playerCar.x,
        halfW,
        halfL,
        currentDist,
        playerCar.y > 1.05 || playerCar.invulnTimer > 0
      );

      let crashedOut = false;
      if (trafficResult.crashed) {
        if (playerCar.consumeShield()) {
          trafficManager.clearNearPlayer(-28, 12);
          closeCallShake = 0.6;
          sfx.playShieldBreak();
          haptics.medium();
        } else {
          crashedOut = true;
          playerCar.crashShake = 1.0;
          closeCallShake = 0;
          sfx.playCrash();
          haptics.heavy();
          persistSave();
          refreshMenuMeta();
          setPhase('CRASHED');
        }
      }

      if (!crashedOut) {
        const pickupResult = pickupManager.update(
          dt,
          playerCar.speed,
          playerCar.x,
          halfW,
          halfL,
          trafficManager.getSafeLaneIndex(),
          playerCar.magnetTimer > 0
        );

        if (pickupResult.coinsCollected > 0) {
          sfx.playCoin();
          haptics.light();
        }
        if (pickupResult.nitroCollected > 0) {
          playerCar.nitro = Math.min(100, playerCar.nitro + pickupResult.nitroCollected * 25);
          sfx.playNitroBurst();
          haptics.light();
        }
        if (pickupResult.magnetCollected > 0) {
          playerCar.magnetTimer = Math.max(playerCar.magnetTimer, 10);
          sfx.playPowerup();
          haptics.medium();
        }
        if (pickupResult.shieldCollected > 0) {
          playerCar.hasShield = true;
          sfx.playPowerup();
          haptics.medium();
        }
        if (pickupResult.rampHit && playerCar.triggerJump()) {
          scoreSystem.addAirTimeBonus(150);
          sfx.playJump();
          haptics.medium();
          uiManager.showAirTimeToast(150);
        }
        if (trafficResult.hornTriggered) {
          sfx.playHorn();
        }
        if (trafficResult.nearMissCount > 0) {
          playerCar.nitro = Math.min(100, playerCar.nitro + trafficResult.nearMissCount * 10);
          closeCallShake = Math.min(0.45, 0.22 + trafficResult.closeCallCombo * 0.05);
          vfxManager.emitSparks(playerCar.x, 0.55, 0.6, 8, 5.2, 0x00f0ff);
          sfx.playWhoosh(trafficResult.closeCallCombo);
          haptics.light();
          uiManager.showCloseCallToast(trafficResult.closeCallCombo, trafficResult.nearMissCount);
        }
        if (carStep.nitroJustStarted) {
          vfxManager.emitSparks(playerCar.x, 0.4, 2.0, 10, 4.5, 0x00f0ff);
          sfx.playNitroBurst();
          haptics.medium();
        }

        if (closeCallShake > 0) {
          closeCallShake = Math.max(0, closeCallShake - dt * 1.9);
        }

        scoreSystem.update(
          carStep.distanceDelta,
          carStep.isDrifting,
          carStep.isNitroActive,
          trafficResult.nearMissCount,
          pickupResult.coinsCollected,
          dt,
          trafficResult.closeCallCombo
        );

        const missionUpdate = missionManager.recordProgress({
          distance: carStep.distanceDelta,
          coins: pickupResult.coinsCollected,
          closeCalls: trafficResult.nearMissCount,
          driftMeters: carStep.isDrifting ? carStep.distanceDelta : 0,
          nitroUses: carStep.nitroJustStarted ? 1 : 0,
        });

        if (missionUpdate.completed.length > 0) {
          const totalAfterReward = scoreSystem.getState().totalCoins + missionUpdate.rewardTotal;
          scoreSystem.setTotalCoins(totalAfterReward);
          for (const doneMission of missionUpdate.completed) {
            completedMissionsThisRun.push(doneMission);
          }
          uiManager.showMissionToast(
            missionUpdate.completed[0]!.title,
            missionUpdate.rewardTotal
          );
          sfx.playPowerup();
          haptics.medium();
          persistSave();
        }

        const updatedState = scoreSystem.getState();
        const zone = highwayManager.update(dt, playerCar.speed, updatedState.distanceMeters);
        currentZoneId = zone.zoneId;
        currentZoneName = zone.zoneName;
        if (zone.zoneChanged) {
          audioManager.setZoneMood(zone.zoneId);
          uiManager.showZoneBanner(zone.zoneIndex, zone.zoneName, zone.zoneSubtitle);
          sfx.playPowerup();
          haptics.light();
        }

        // InstancedMesh Rain, Speed Lines & Neon Sparks
        vfxManager.update(
          dt,
          playerCar.x,
          playerCar.speed,
          carStep.speedRatio,
          carStep.isNitroActive,
          carStep.isDrifting,
          zone.rainIntensity
        );

        // Final Cyber Boss Interceptor Chase (Zone 5: 3200–4000m)
        const bossResult = bossManager.update(
          dt,
          zone.bossActive,
          playerCar.x,
          playerCar.y > 1.05 || playerCar.invulnTimer > 0
        );
        uiManager.setBossAlert(bossResult.active, bossResult.warningLane, bossResult.firing);
        if (bossResult.dodged) {
          scoreSystem.addAirTimeBonus(bossResult.bonusPoints);
          playerCar.nitro = Math.min(100, playerCar.nitro + 18);
          vfxManager.emitSparks(playerCar.x, 0.7, 0.4, 10, 5.0, 0xffd166);
          uiManager.showBossDodgeToast(bossResult.bonusPoints);
          sfx.playPowerup();
          haptics.medium();
        }
        if (bossResult.hitPlayer) {
          if (playerCar.consumeShield()) {
            closeCallShake = 0.65;
            vfxManager.emitSparks(playerCar.x, 0.8, 0.5, 14, 6.0, 0x00f0ff);
            sfx.playShieldBreak();
            haptics.medium();
          } else {
            playerCar.crashShake = 1.0;
            closeCallShake = 0;
            sfx.playCrash();
            haptics.heavy();
            uiManager.setBossAlert(false);
            persistSave();
            refreshMenuMeta();
            setPhase('CRASHED');
          }
        }

        const combinedShake =
          playerCar.crashShake > closeCallShake ? playerCar.crashShake : closeCallShake;
        engine.cameraRig.update(
          dt,
          playerCar.x,
          carStep.speedRatio,
          carStep.driftAngle,
          carStep.isNitroActive,
          combinedShake,
          playerCar.y
        );
        sfx.updateEngine(carStep.speedRatio, carStep.isDrifting, carStep.isNitroActive);

        snapshot.speedKmh = carStep.speedKmh;
        snapshot.nitro = playerCar.nitro;
        snapshot.isNitroActive = carStep.isNitroActive;
        snapshot.isDrifting = carStep.isDrifting;
        snapshot.isBraking = carStep.isBraking;
        syncSnapshotFromState();
        uiManager.updateHud(snapshot);
      }
    } else if (phase === 'CRASHED') {
      if (playerCar.crashShake > 0) {
        playerCar.crashShake = Math.max(0, playerCar.crashShake - dt * 2.2);
      }
      engine.cameraRig.update(dt, playerCar.x, 0, playerCar.driftAngle, false, playerCar.crashShake);
    }

    engine.render();
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void bootstrap();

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
  type PaintFinish,
  type SpoilerStyle,
} from './config/cars';
import {
  PHYSICS,
  type CameraMode,
  type QualityPreset,
  type SteeringMode,
  type SteeringSensitivity,
} from './config/constants';
import { DAILY_REWARDS, getTodayKey, getYesterdayKey } from './config/dailyRewards';
import type { MissionDef } from './config/missions';
import { STAGES, getStageDef, type StageDef } from './config/stages';
import { GameEngine } from './engine/GameEngine';
import { BossManager } from './game/BossManager';
import type { GamePhase, RunSnapshot } from './game/GameState';
import { GhostCar } from './game/GhostCar';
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

const COUNTDOWN_DURATION = 2.55;
const CRASH_SLOWMO_DURATION = 0.3;
const BLITZ_DURATION_SEC = 60;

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
  const ghostCar = new GhostCar(engine.scene);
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
  let previewCarId: CarId = saveData.selectedCarId;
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

  // Master Overhaul + Hybrid Arcade Pack: Stage, Blitz, Ghost, Countdown, Crash Slow-Mo & Run Metrics
  let activeStageId: number | null = null;
  let stageZoneStartDist = 0;
  let isBlitzMode = false;
  let blitzTimeRemaining = BLITZ_DURATION_SEC;
  let isNewBlitzBest = false;
  let takedownsRun = 0;
  let runTimeSec = 0;
  let countdownTimer = 0;
  let lastCountdownLabel = '';
  let crashSlowMoTimer = 0;
  let driftMetersRun = 0;
  let bossDodgesRun = 0;
  let stageEarnedStars = 0;
  let stageRewardCr = 0;

  const completedMissionsThisRun: MissionDef[] = [];

  const getActiveStageDef = (): StageDef | undefined =>
    activeStageId !== null ? getStageDef(activeStageId) : undefined;

  const canClaimDailyToday = (): boolean => saveData.daily.lastClaimDate !== getTodayKey();

  const getEffectiveStreakDay = (): number => {
    const today = getTodayKey();
    if (saveData.daily.lastClaimDate === today) {
      return Math.max(1, Math.min(7, saveData.daily.streakDay));
    }
    if (saveData.daily.lastClaimDate === getYesterdayKey()) {
      const next = saveData.daily.streakDay + 1;
      return next > 7 ? 1 : Math.max(1, next);
    }
    return 1;
  };

  const applySelectedCarToPlayer = (carId: CarId): void => {
    const upgrades = saveData.carUpgrades[carId];
    const cust = saveData.carCustomizations[carId];
    playerCar.setCarConfig(carId, upgrades, cust);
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

  const saveBestGhostIfEarned = (): void => {
    const state = scoreSystem.getState();
    if (state.isNewBest || isNewBlitzBest) {
      const recorded = ghostCar.getRecordedSamples();
      if (recorded.length >= 6) {
        saveData.ghostSamples = recorded;
      }
    }
  };

  const computeNextLockedCar = (): { name: string; gapCr: number } => {
    const total = scoreSystem.getState().totalCoins;
    for (let i = 0; i < CARS.length; i++) {
      const car = CARS[i]!;
      if (!saveData.unlockedCars.includes(car.id)) {
        return {
          name: car.name,
          gapCr: Math.max(0, car.price - total),
        };
      }
    }
    return { name: '', gapCr: 0 };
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
    takedownsRun: 0,
    driftMetersRun: 0,
    nitroUsesRun: 0,
    bossDodgesRun: 0,
    zoneName: currentZoneName,
    zoneId: currentZoneId,
    cameraMode,
    fps: 60,
    isNewBest: false,
    magnetRemaining: 0,
    shieldActive: false,
    megaTurboRemaining: 0,
    reviveUsed: false,
    coinsDoubled: false,
    selectedCarId: saveData.selectedCarId,
    activeStageId: null,
    stageTargetDist: 0,
    stageEarnedStars: 0,
    stageRewardCr: 0,
    isBlitzMode: false,
    blitzTimeRemaining: BLITZ_DURATION_SEC,
    blitzBestScore: saveData.blitzBestScore,
    isNewBlitzBest: false,
    nextLockedCarName: '',
    nextLockedCarGapCr: 0,
  };

  const syncSnapshotFromState = (): void => {
    const state = scoreSystem.getState();
    const nextCar = computeNextLockedCar();
    const stageDef = getActiveStageDef();
    snapshot.phase = phase;
    snapshot.score = state.score;
    snapshot.highScore = state.highScore;
    snapshot.distanceMeters = state.distanceMeters;
    snapshot.coinsRun = state.coinsRun;
    snapshot.totalCoins = state.totalCoins;
    snapshot.nearMisses = state.nearMisses;
    snapshot.takedownsRun = takedownsRun;
    snapshot.driftMetersRun = Math.floor(driftMetersRun);
    snapshot.nitroUsesRun = playerCar.nitroUsesCount;
    snapshot.bossDodgesRun = bossDodgesRun;
    snapshot.driftCombo = state.driftCombo;
    snapshot.closeCallCombo = state.closeCallCombo;
    snapshot.isNewBest = state.isNewBest;
    snapshot.cameraMode = cameraMode;
    snapshot.fps = currentFps;
    snapshot.zoneId = currentZoneId;
    snapshot.zoneName = currentZoneName;
    snapshot.magnetRemaining = playerCar.magnetTimer;
    snapshot.shieldActive = playerCar.hasShield;
    snapshot.megaTurboRemaining = playerCar.megaTurboTimer;
    snapshot.reviveUsed = reviveUsed;
    snapshot.coinsDoubled = coinsDoubled;
    snapshot.selectedCarId = saveData.selectedCarId;
    snapshot.activeStageId = activeStageId;
    snapshot.stageTargetDist = stageDef?.targetDist ?? 0;
    snapshot.stageEarnedStars = stageEarnedStars;
    snapshot.stageRewardCr = stageRewardCr;
    snapshot.isBlitzMode = isBlitzMode;
    snapshot.blitzTimeRemaining = blitzTimeRemaining;
    snapshot.blitzBestScore = saveData.blitzBestScore;
    snapshot.isNewBlitzBest = isNewBlitzBest;
    snapshot.nextLockedCarName = nextCar.name;
    snapshot.nextLockedCarGapCr = nextCar.gapCr;
  };

  const inputManager = new InputManager(uiRoot);
  inputManager.setSteeringMode(saveData.settings.steeringMode);
  inputManager.setSensitivity(saveData.settings.steeringSensitivity);

  const refreshMenuMeta = (): void => {
    const state = scoreSystem.getState();
    const carDef = getCarDef(saveData.selectedCarId);
    uiManager.setMenuMeta(
      state.highScore,
      state.totalCoins,
      carDef.name,
      missionManager.getActiveMissions(),
      canClaimDailyToday()
    );
  };

  const refreshGarageView = (): void => {
    const scoreState = scoreSystem.getState();
    uiManager.updateGarage({
      previewCarId,
      equippedCarId: saveData.selectedCarId,
      unlockedCars: saveData.unlockedCars,
      unlockedStage: saveData.unlockedStage,
      totalCoins: scoreState.totalCoins,
      upgrades: saveData.carUpgrades[previewCarId],
      customization: saveData.carCustomizations[previewCarId],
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
    if (nextPhase !== 'PLAYING' && nextPhase !== 'PAUSED') {
      ghostCar.setVisible(false);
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

  const beginRun = (stageId: number | null, blitz = false): void => {
    unlockAudio();
    sfx.playClick();

    activeStageId = blitz ? null : stageId;
    isBlitzMode = blitz;
    blitzTimeRemaining = BLITZ_DURATION_SEC;
    isNewBlitzBest = false;
    takedownsRun = 0;
    runTimeSec = 0;

    const stageDef = getActiveStageDef();
    stageZoneStartDist = stageDef?.zoneStartDist ?? 0;

    applySelectedCarToPlayer(saveData.selectedCarId);
    playerCar.reset();
    if (blitz) {
      // Give Blitz runners a fast start with full Nitro ready to ram!
      playerCar.nitro = 100;
    }

    // Apply any unclaimed-start boost earned from Daily Login Rewards
    if (saveData.daily.pendingBoost !== 'none') {
      const boost = saveData.daily.pendingBoost;
      saveData.daily.pendingBoost = 'none';
      if (boost === 'shield') playerCar.hasShield = true;
      if (boost === 'magnet') playerCar.magnetTimer = 12;
      if (boost === 'mega_turbo') playerCar.activateMegaTurbo(PHYSICS.megaTurboDuration);
      persistSave();
    }

    highwayManager.reset(stageZoneStartDist);
    trafficManager.reset();
    pickupManager.reset();
    vfxManager.reset();
    bossManager.reset();
    ghostCar.startRun(saveData.ghostSamples);
    scoreSystem.resetRun();
    completedMissionsThisRun.length = 0;
    reviveUsed = false;
    coinsDoubled = false;
    closeCallShake = 0;
    crashSlowMoTimer = 0;
    driftMetersRun = 0;
    bossDodgesRun = 0;
    stageEarnedStars = 0;
    stageRewardCr = 0;
    countdownTimer = COUNTDOWN_DURATION;
    lastCountdownLabel = '';

    const startZoneId = stageDef?.zoneId ?? 'night_city';
    currentZoneId = startZoneId;
    currentZoneName = blitz
      ? 'BLITZ 60s RUSH'
      : stageDef
        ? stageDef.title.toUpperCase()
        : 'NEON NIGHT CITY';
    audioManager.setZoneMood(startZoneId);
    playerCar.rig.group.scale.set(1, 1, 1);
    engine.cameraRig.setMode(cameraMode);
    engine.cameraRig.updateCountdown(0, 0);

    snapshot.speedKmh = 0;
    snapshot.nitro = playerCar.nitro;
    snapshot.isNitroActive = false;
    snapshot.isDrifting = false;
    snapshot.isBraking = false;
    setPhase('COUNTDOWN');
    uiManager.updateHud(snapshot);
  };

  const startEndlessRun = (): void => beginRun(null, false);
  const startBlitzRun = (): void => beginRun(null, true);
  const startStageRun = (stageId: number): void => beginRun(stageId, false);
  const restartCurrentRun = (): void => beginRun(activeStageId, isBlitzMode);

  const handleNextStage = (): void => {
    if (activeStageId !== null && activeStageId < STAGES.length) {
      beginRun(activeStageId + 1);
    } else {
      beginRun(null);
    }
  };

  const completeActiveStage = (stage: StageDef): void => {
    const state = scoreSystem.getState();
    const goalMet: [boolean, boolean, boolean] = [false, false, false];
    let earned = 0;

    for (let i = 0; i < stage.stars.length; i++) {
      const g = stage.stars[i]!;
      let met = false;
      switch (g.metric) {
        case 'finish':
          met = state.distanceMeters >= g.target;
          break;
        case 'nearMisses':
          met = state.nearMisses >= g.target;
          break;
        case 'driftMeters':
          met = driftMetersRun >= g.target;
          break;
        case 'coins':
          met = state.coinsRun >= g.target;
          break;
        case 'nitroUses':
          met = playerCar.nitroUsesCount >= g.target;
          break;
        case 'bossDodges':
          met = bossDodgesRun >= g.target;
          break;
      }
      goalMet[i] = met;
      if (met) earned += 1;
    }

    const prevBest = saveData.stageStars[stage.id] ?? 0;
    if (earned > prevBest) {
      saveData.stageStars[stage.id] = earned;
    }
    if (stage.id >= saveData.unlockedStage && stage.id < STAGES.length) {
      saveData.unlockedStage = stage.id + 1;
    }

    const rewardCr = stage.clearRewardCr + Math.max(0, earned - 1) * stage.starBonusCr;
    stageEarnedStars = earned;
    stageRewardCr = rewardCr;
    scoreSystem.addBonusCoins(rewardCr);
    persistSave();
    refreshMenuMeta();

    sfx.playStageClear();
    haptics.medium();
    uiManager.setBossAlert(false);
    setPhase('STAGE_CLEAR');
    uiManager.showStageClear(
      stage,
      earned,
      goalMet,
      rewardCr,
      stage.id < STAGES.length
    );
  };

  const triggerCrashImpact = (): void => {
    playerCar.crashShake = 1.0;
    closeCallShake = 0;
    crashSlowMoTimer = CRASH_SLOWMO_DURATION;
    vfxManager.emitSparks(playerCar.x, 0.7, 0.2, 20, 7.5, 0xff2e55);
    sfx.playCrash();
    haptics.heavy();
    uiManager.setBossAlert(false);
    inputManager.setGameplayActive(false);
  };

  const openGarage = (): void => {
    unlockAudio();
    sfx.playClick();
    previewCarId = saveData.selectedCarId;
    garageYaw = -0.65;
    garageYawVel = 0;
    garagePopScale = 0.88;
    playerCar.reset();
    applySelectedCarToPlayer(previewCarId);
    refreshGarageView();
    setPhase('GARAGE');
  };

  const openStages = (): void => {
    unlockAudio();
    sfx.playClick();
    uiManager.showStageSelect(saveData.unlockedStage, saveData.stageStars);
  };

  const openDaily = (): void => {
    unlockAudio();
    sfx.playClick();
    uiManager.showDailyRewards(getEffectiveStreakDay(), canClaimDailyToday());
  };

  const claimDailyReward = (): void => {
    if (!canClaimDailyToday()) return;
    const streakDay = getEffectiveStreakDay();
    const reward = DAILY_REWARDS[streakDay - 1]!;
    saveData.daily.lastClaimDate = getTodayKey();
    saveData.daily.streakDay = streakDay;
    if (reward.boost !== 'none') {
      saveData.daily.pendingBoost = reward.boost;
    }
    scoreSystem.addBonusCoins(reward.coins);
    persistSave();
    sfx.playStageClear();
    haptics.medium();
    refreshMenuMeta();
    uiManager.showDailyRewards(streakDay, false);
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
    activeStageId = null;
    stageZoneStartDist = 0;
    crashSlowMoTimer = 0;
    countdownTimer = 0;
    applySelectedCarToPlayer(saveData.selectedCarId);
    playerCar.reset();
    playerCar.rig.group.scale.set(1, 1, 1);
    highwayManager.reset(0);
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

  const handleSensitivityChange = (sensitivity: SteeringSensitivity): void => {
    unlockAudio();
    sfx.playClick();
    saveData.settings.steeringSensitivity = sensitivity;
    inputManager.setSensitivity(sensitivity);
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

  const handleGarageSelectPreviewCar = (carId: CarId): void => {
    if (previewCarId === carId) return;
    sfx.playClick();
    previewCarId = carId;
    applySelectedCarToPlayer(carId);
    garagePopScale = 0.86;
    garageYawVel += 1.25;
    refreshGarageView();
  };

  const handleGarageSelectOrUnlock = (): void => {
    const car = getCarDef(previewCarId);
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

    if (car.unlockStageId && saveData.unlockedStage < car.unlockStageId) {
      return;
    }

    const total = scoreSystem.getState().totalCoins;
    if (total < car.price) return;

    scoreSystem.setTotalCoins(total - car.price);
    saveData.unlockedCars.push(car.id);
    saveData.selectedCarId = car.id;
    applySelectedCarToPlayer(car.id);
    sfx.playStageClear();
    haptics.medium();
    persistSave();
    refreshMenuMeta();
    refreshGarageView();
  };

  const handleGarageUpgradeStat = (stat: CarStatKey): void => {
    if (!saveData.unlockedCars.includes(previewCarId)) return;
    const upgrades = saveData.carUpgrades[previewCarId];
    const currentLevel = upgrades[stat];
    if (currentLevel >= MAX_UPGRADE_LEVEL) return;

    const cost = getUpgradeCost(currentLevel);
    const total = scoreSystem.getState().totalCoins;
    if (total < cost) return;

    upgrades[stat] = currentLevel + 1;
    scoreSystem.setTotalCoins(total - cost);
    applySelectedCarToPlayer(previewCarId);
    garagePopScale = 1.06;
    sfx.playPowerup();
    haptics.light();
    persistSave();
    refreshMenuMeta();
    refreshGarageView();
  };

  const updateGarageCustomization = (mutator: (c: SaveData['carCustomizations'][CarId]) => void): void => {
    if (!saveData.unlockedCars.includes(previewCarId)) return;
    mutator(saveData.carCustomizations[previewCarId]);
    applySelectedCarToPlayer(previewCarId);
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
    onStart: startEndlessRun,
    onStartBlitz: startBlitzRun,
    onStartStage: startStageRun,
    onNextStage: handleNextStage,
    onOpenStages: openStages,
    onOpenDaily: openDaily,
    onClaimDaily: claimDailyReward,
    onOpenGarage: openGarage,
    onPause: pauseRun,
    onResume: resumeRun,
    onRestart: restartCurrentRun,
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
    onSensitivityChange: handleSensitivityChange,
    onHapticsChange: handleHapticsChange,
    onToggleMute: handleToggleMute,
    onToggleCamera: toggleCameraMode,
    onGarageSelectPreviewCar: handleGarageSelectPreviewCar,
    onGarageSelectOrUnlock: handleGarageSelectOrUnlock,
    onGarageUpgradeStat: handleGarageUpgradeStat,
    onGaragePaintChange: (hex) => updateGarageCustomization((c) => { c.paintHex = hex; }),
    onGarageFinishChange: (finish: PaintFinish) => updateGarageCustomization((c) => { c.finish = finish; }),
    onGarageSpoilerChange: (spoiler: SpoilerStyle) => updateGarageCustomization((c) => { c.spoiler = spoiler; }),
    onGarageUnderglowChange: (hex) => updateGarageCustomization((c) => { c.underglowHex = hex; }),
    onGarageNitroFlameChange: (hex) => updateGarageCustomization((c) => { c.nitroFlameHex = hex; }),
    onGarageRimGlowChange: (hex) => updateGarageCustomization((c) => { c.rimGlowHex = hex; }),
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

  // Smooth fast Splash/Loading fade-out (~0.95s), then show Daily Login Reward if unclaimed today
  const splashEl = document.getElementById('splash-screen');
  if (splashEl) {
    window.setTimeout(() => {
      splashEl.classList.add('splash-fade-out');
      window.setTimeout(() => {
        splashEl.remove();
        if (phase === 'MENU' && canClaimDailyToday()) {
          uiManager.showDailyRewards(getEffectiveStreakDay(), true);
        }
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
      if (uiManager.isDailyRewardsVisible()) {
        uiManager.hideDailyRewards();
        return;
      }
      if (uiManager.isStageSelectVisible()) {
        uiManager.hideStageSelect();
        return;
      }
      if (
        phase === 'GARAGE' ||
        phase === 'CRASHED' ||
        phase === 'STAGE_CLEAR' ||
        phase === 'BLITZ_COMPLETE'
      ) {
        returnToMainMenu();
      } else if (phase === 'PLAYING') {
        pauseRun();
      } else if (phase === 'PAUSED') {
        resumeRun();
      } else if (phase === 'COUNTDOWN') {
        returnToMainMenu();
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
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Rolling FPS calculation
    fpsFrames += 1;
    fpsElapsed += rawDt;
    if (fpsElapsed >= 0.5) {
      currentFps = Math.round(fpsFrames / fpsElapsed);
      fpsFrames = 0;
      fpsElapsed = 0;
    }

    if (phase === 'MENU') {
      elapsedTime += rawDt;
      attractDist += 28 * rawDt;
      const zone = highwayManager.update(rawDt, 28, attractDist);
      currentZoneId = zone.zoneId;
      currentZoneName = zone.zoneName;
      const sway = Math.sin(elapsedTime * 0.48) * 1.6;
      playerCar.rig.group.position.set(0, 0, 0);
      playerCar.rig.group.rotation.y = Math.sin(elapsedTime * 0.35) * 0.14;
      playerCar.rig.bodyGroup.rotation.set(0, 0, Math.sin(elapsedTime * 0.48) * 0.025);
      for (let i = 0; i < playerCar.rig.wheels.length; i++) {
        playerCar.rig.wheels[i]!.rotation.x -= rawDt * 36;
      }
      if (playerCar.rig.auraMesh) {
        const s = 1 + Math.sin(elapsedTime * 4) * 0.06;
        playerCar.rig.auraMesh.scale.set(0.86 * s, 1, 1.34 * s);
      }
      if (Math.abs(engine.camera.fov - 56) > 0.1) {
        engine.camera.fov = 56;
        engine.camera.updateProjectionMatrix();
      }
      engine.camera.position.set(2.85 + sway, 2.05, 5.85);
      engine.camera.lookAt(0, 0.85, -1.6);
    } else if (phase === 'GARAGE') {
      elapsedTime += rawDt;
      attractDist += 8 * rawDt;
      highwayManager.update(rawDt, 8, attractDist);
      garageYawVel *= Math.exp(-5.5 * rawDt);
      garageYaw += (0.42 + garageYawVel) * rawDt;
      garagePopScale += (1 - garagePopScale) * (1 - Math.exp(-12 * rawDt));
      playerCar.rig.group.rotation.y = garageYaw;
      playerCar.rig.group.scale.set(garagePopScale, garagePopScale, garagePopScale);
      if (playerCar.rig.auraMesh) {
        const s = 1 + Math.sin(elapsedTime * 4) * 0.06;
        playerCar.rig.auraMesh.scale.set(0.86 * s, 1, 1.34 * s);
      }
      if (Math.abs(engine.camera.fov - 46) > 0.1) {
        engine.camera.fov = 46;
        engine.camera.updateProjectionMatrix();
      }
      engine.camera.position.set(2.3, 1.85, 5.75);
      engine.camera.lookAt(1.15, 0.62, 0);
    } else if (phase === 'COUNTDOWN') {
      elapsedTime += rawDt;
      countdownTimer -= rawDt;
      const progress = 1 - Math.max(0, countdownTimer) / COUNTDOWN_DURATION;

      // Gentle rolling road & spinning wheels during camera sweep
      highwayManager.update(rawDt, 16, stageZoneStartDist);
      for (let i = 0; i < playerCar.rig.wheels.length; i++) {
        playerCar.rig.wheels[i]!.rotation.x -= rawDt * 22;
      }
      engine.cameraRig.updateCountdown(progress, 0);

      let label = 'GO!';
      let isGo = true;
      if (countdownTimer > 1.85) {
        label = '3';
        isGo = false;
      } else if (countdownTimer > 1.15) {
        label = '2';
        isGo = false;
      } else if (countdownTimer > 0.45) {
        label = '1';
        isGo = false;
      }

      if (label !== lastCountdownLabel) {
        lastCountdownLabel = label;
        uiManager.showCountdown(label, isGo);
        sfx.playCountdown(isGo);
        if (isGo) haptics.medium();
      }

      if (countdownTimer <= 0) {
        uiManager.showCountdown(null);
        engine.cameraRig.reset();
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
          const st = getActiveStageDef();
          if (isBlitzMode) {
            uiManager.showZoneBanner(1, 'BLITZ 60s RUSH', 'RAM TRAFFIC • MAX SCORE');
          } else if (st) {
            uiManager.showZoneBanner(st.id, st.title.toUpperCase(), `TARGET: ${st.targetDist}m`);
          } else {
            uiManager.showZoneBanner(1, 'NEON NIGHT CITY', 'CYAN METROPOLIS • ENDLESS');
          }
        }
      }
    } else if (phase === 'PLAYING') {
      // 0.3s dramatic slow-motion impact before Game Over modal pops
      if (crashSlowMoTimer > 0) {
        crashSlowMoTimer -= rawDt;
        const slowDt = rawDt * 0.25;
        elapsedTime += slowDt;
        playerCar.crashShake = Math.max(0.25, playerCar.crashShake - slowDt * 0.6);
        vfxManager.update(slowDt, playerCar.x, playerCar.speed * 0.3, 0.3, false, false, 0);
        engine.cameraRig.update(slowDt, playerCar.x, 0.2, playerCar.driftAngle, false, playerCar.crashShake);

        if (crashSlowMoTimer <= 0) {
          saveBestGhostIfEarned();
          if (isBlitzMode) {
            const finalScore = Math.floor(scoreSystem.getState().score);
            if (finalScore > saveData.blitzBestScore) {
              saveData.blitzBestScore = finalScore;
              isNewBlitzBest = true;
              saveBestGhostIfEarned();
            }
          }
          persistSave();
          refreshMenuMeta();
          setPhase(isBlitzMode ? 'BLITZ_COMPLETE' : 'CRASHED');
        }
        engine.render();
        requestAnimationFrame(frame);
        return;
      }

      const dt = rawDt;
      elapsedTime += dt;
      runTimeSec += dt;

      // 60-Second Blitz Mode timer
      if (isBlitzMode) {
        blitzTimeRemaining = Math.max(0, blitzTimeRemaining - dt);
        if (blitzTimeRemaining <= 0) {
          const finalScore = Math.floor(scoreSystem.getState().score);
          if (finalScore > saveData.blitzBestScore) {
            saveData.blitzBestScore = finalScore;
            isNewBlitzBest = true;
          }
          saveBestGhostIfEarned();
          persistSave();
          refreshMenuMeta();
          sfx.playStageClear();
          haptics.medium();
          uiManager.setBossAlert(false);
          setPhase('BLITZ_COMPLETE');
          engine.render();
          requestAnimationFrame(frame);
          return;
        }
      }

      const input = inputManager.getState();
      const carStep = playerCar.update(dt, input, elapsedTime);
      const { halfW, halfL } = playerCar.getHalfExtents();
      const currentDist = scoreSystem.getState().distanceMeters;
      const isInvuln =
        playerCar.y > 1.05 || playerCar.invulnTimer > 0 || playerCar.megaTurboTimer > 0;
      const canRamSmall =
        playerCar.isNitroActive || playerCar.hasShield || playerCar.megaTurboTimer > 0;

      // Update translucent Rival Ghost Car alongside player
      ghostCar.update(dt, runTimeSec, playerCar.x, currentDist);

      const trafficResult = trafficManager.update(
        dt,
        playerCar.speed,
        playerCar.x,
        halfW,
        halfL,
        stageZoneStartDist + currentDist,
        isInvuln,
        canRamSmall
      );

      if (trafficResult.takedownCount > 0) {
        takedownsRun += trafficResult.takedownCount;
        scoreSystem.addBonusCoins(trafficResult.takedownCount * 150);
        scoreSystem.addAirTimeBonus(trafficResult.takedownCount * 200);
        closeCallShake = Math.min(0.62, closeCallShake + 0.38);
        vfxManager.emitSparks(
          trafficResult.takedownX,
          0.95,
          trafficResult.takedownZ,
          20,
          7.6,
          0xff2a85
        );
        sfx.playTakedown(takedownsRun);
        haptics.heavy();
        uiManager.showTakedownToast(150, trafficResult.takedownCount);
      }

      if (trafficResult.crashed) {
        if (playerCar.consumeShield()) {
          trafficManager.clearNearPlayer(-28, 12);
          closeCallShake = 0.6;
          sfx.playShieldBreak();
          haptics.medium();
        } else {
          triggerCrashImpact();
          engine.render();
          requestAnimationFrame(frame);
          return;
        }
      }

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
      if (pickupResult.megaTurboCollected > 0) {
        playerCar.activateMegaTurbo(PHYSICS.megaTurboDuration);
        closeCallShake = 0.45;
        vfxManager.emitSparks(playerCar.x, 0.8, 0.5, 18, 6.5, 0xffd166);
        sfx.playMegaTurbo();
        haptics.heavy();
      }
      if (pickupResult.rampHit && playerCar.triggerJump()) {
        scoreSystem.addAirTimeBonus(150);
        vfxManager.emitSparks(playerCar.x, 0.4, 0.8, 12, 5.2, 0x38bdf8);
        sfx.playJump();
        haptics.medium();
      }
      if (carStep.justLanded) {
        closeCallShake = Math.max(closeCallShake, 0.25);
        vfxManager.emitSparks(playerCar.x, 0.25, 0.9, 16, 6.0, 0xffd166);
        sfx.playJumpLand();
        haptics.medium();
        uiManager.showAirTimeToast('AIR TIME! +100% NITRO');
      }
      if (trafficResult.hornTriggered) {
        sfx.playHorn();
      }
      if (trafficResult.nearMissCount > 0) {
        const bonusCr = Math.min(25, trafficResult.closeCallCombo * 5) * trafficResult.nearMissCount;
        scoreSystem.addBonusCoins(bonusCr);
        playerCar.nitro = Math.min(100, playerCar.nitro + trafficResult.nearMissCount * 10);
        closeCallShake = Math.min(0.48, 0.24 + trafficResult.closeCallCombo * 0.05);
        vfxManager.emitSparks(playerCar.x, 0.55, 0.6, 10, 5.5, 0x00f0ff);
        sfx.playNearMiss(trafficResult.closeCallCombo);
        sfx.playWhoosh(trafficResult.closeCallCombo);
        haptics.light();
        uiManager.showCloseCallToast(
          trafficResult.closeCallCombo,
          trafficResult.nearMissCount,
          bonusCr
        );
      }
      if (carStep.nitroJustStarted) {
        vfxManager.emitSparks(playerCar.x, 0.4, 2.0, 10, 4.5, 0x00f0ff);
        closeCallShake = Math.max(closeCallShake, 0.16);
        sfx.playNitroBurst();
        haptics.medium();
      }

      if (carStep.isDrifting) {
        driftMetersRun += carStep.distanceDelta;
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
        uiManager.showMissionToast(missionUpdate.completed[0]!.title, missionUpdate.rewardTotal);
        sfx.playPowerup();
        haptics.medium();
        persistSave();
      }

      const updatedState = scoreSystem.getState();
      const zone = highwayManager.update(
        dt,
        playerCar.speed,
        stageZoneStartDist + updatedState.distanceMeters
      );
      currentZoneId = zone.zoneId;
      currentZoneName = zone.zoneName;
      if (zone.zoneChanged && activeStageId === null) {
        audioManager.setZoneMood(zone.zoneId);
        uiManager.showZoneBanner(zone.zoneIndex, zone.zoneName, zone.zoneSubtitle);
        sfx.playPowerup();
        haptics.light();
      }

      vfxManager.update(
        dt,
        playerCar.x,
        playerCar.speed,
        carStep.speedRatio,
        carStep.isNitroActive,
        carStep.isDrifting,
        zone.rainIntensity,
        carStep.isMegaTurbo
      );

      // Final Cyber Boss Interceptor Chase (Zone 5 / Stage 5)
      const bossResult = bossManager.update(dt, zone.bossActive, playerCar.x, isInvuln);
      uiManager.setBossAlert(bossResult.active, bossResult.warningLane, bossResult.firing);
      if (bossResult.dodged) {
        bossDodgesRun += 1;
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
          triggerCrashImpact();
          engine.render();
          requestAnimationFrame(frame);
          return;
        }
      }

      // Check Stage Clear condition!
      const activeStage = getActiveStageDef();
      if (activeStage && updatedState.distanceMeters >= activeStage.targetDist) {
        completeActiveStage(activeStage);
        engine.render();
        requestAnimationFrame(frame);
        return;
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
        playerCar.y,
        carStep.isMegaTurbo
      );
      sfx.updateEngine(carStep.speedRatio, carStep.isDrifting, carStep.isNitroActive);

      snapshot.speedKmh = carStep.speedKmh;
      snapshot.nitro = playerCar.nitro;
      snapshot.isNitroActive = carStep.isNitroActive;
      snapshot.isDrifting = carStep.isDrifting;
      snapshot.isBraking = carStep.isBraking;
      syncSnapshotFromState();
      uiManager.updateHud(snapshot);
    } else if (phase === 'CRASHED') {
      if (playerCar.crashShake > 0) {
        playerCar.crashShake = Math.max(0, playerCar.crashShake - rawDt * 2.2);
      }
      engine.cameraRig.update(rawDt, playerCar.x, 0, playerCar.driftAngle, false, playerCar.crashShake);
    }

    engine.render();
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void bootstrap();

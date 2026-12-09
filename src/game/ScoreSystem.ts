export interface ScoreState {
  score: number;
  highScore: number;
  distanceMeters: number;
  coinsRun: number;
  totalCoins: number;
  nearMisses: number;
  driftCombo: number;
  closeCallCombo: number;
  isNewBest: boolean;
}

const DRIFT_GRACE_SECONDS = 1.15;
const CLOSE_CALL_COMBO_WINDOW = 3.5;

export class ScoreSystem {
  private _score = 0;
  private _highScore: number;
  private _distanceMeters = 0;
  private _coinsRun = 0;
  private _totalCoins: number;
  private _nearMisses = 0;
  private _driftCombo = 1;
  private _closeCallCombo = 0;
  private _isNewBest = false;

  private _driftActiveTime = 0;
  private _driftGraceTimer = 0;
  private _closeCallWindow = 0;

  private readonly _state: ScoreState = {
    score: 0,
    highScore: 0,
    distanceMeters: 0,
    coinsRun: 0,
    totalCoins: 0,
    nearMisses: 0,
    driftCombo: 1,
    closeCallCombo: 0,
    isNewBest: false,
  };

  constructor(initialHighScore = 0, initialTotalCoins = 0) {
    this._highScore = Math.max(0, Math.floor(initialHighScore));
    this._totalCoins = Math.max(0, Math.floor(initialTotalCoins));
    this.resetRun();
  }

  resetRun(): void {
    this._score = 0;
    this._distanceMeters = 0;
    this._coinsRun = 0;
    this._nearMisses = 0;
    this._driftCombo = 1;
    this._closeCallCombo = 0;
    this._isNewBest = false;
    this._driftActiveTime = 0;
    this._driftGraceTimer = 0;
    this._closeCallWindow = 0;
  }

  addBonusCoins(amount: number): void {
    const add = Math.max(0, Math.floor(amount));
    this._coinsRun += add;
    this._totalCoins += add;
  }

  setTotalCoins(total: number): void {
    this._totalCoins = Math.max(0, Math.floor(total));
  }

  addAirTimeBonus(points = 150): void {
    const add = Math.max(0, Math.floor(points));
    this._score += add;
    const roundedScore = Math.floor(this._score);
    if (roundedScore > this._highScore) {
      this._highScore = roundedScore;
      this._isNewBest = true;
    }
  }

  update(
    distanceDelta: number,
    isDrifting: boolean,
    isNitro: boolean,
    nearMisses: number,
    coinsCollected: number,
    dt: number,
    closeCallCombo?: number
  ): void {
    const clampedDt = dt > 0 ? dt : 0;

    if (isDrifting) {
      this._driftActiveTime += clampedDt;
      this._driftGraceTimer = DRIFT_GRACE_SECONDS;
      if (this._driftActiveTime >= 2.6) {
        this._driftCombo = 5;
      } else if (this._driftActiveTime >= 1.3) {
        this._driftCombo = 3;
      } else if (this._driftActiveTime >= 0.35) {
        this._driftCombo = 2;
      } else {
        this._driftCombo = 1;
      }
    } else if (this._driftGraceTimer > 0) {
      this._driftGraceTimer = Math.max(0, this._driftGraceTimer - clampedDt);
      if (this._driftGraceTimer === 0) {
        this._driftActiveTime = 0;
        this._driftCombo = 1;
      }
    }

    if (closeCallCombo !== undefined) {
      this._closeCallCombo = closeCallCombo;
    } else {
      if (this._closeCallWindow > 0) {
        this._closeCallWindow = Math.max(0, this._closeCallWindow - clampedDt);
        if (this._closeCallWindow === 0) {
          this._closeCallCombo = 0;
        }
      }
      if (nearMisses > 0) {
        this._closeCallCombo += nearMisses;
        this._closeCallWindow = CLOSE_CALL_COMBO_WINDOW;
      }
    }

    this._distanceMeters += Math.max(0, distanceDelta);
    this._coinsRun += coinsCollected;
    this._totalCoins += coinsCollected;
    this._nearMisses += nearMisses;

    const nitroBonus = isNitro ? 1.5 : 1.0;
    const distancePoints = Math.max(0, distanceDelta) * 10 * this._driftCombo * nitroBonus;
    const activeCombo = Math.max(1, this._closeCallCombo);
    const nearMissPoints = nearMisses * 50 * activeCombo;
    const coinPoints = coinsCollected * 25;

    this._score += distancePoints + nearMissPoints + coinPoints;

    const roundedScore = Math.floor(this._score);
    if (roundedScore > this._highScore) {
      this._highScore = roundedScore;
      this._isNewBest = true;
    }
  }

  getState(): ScoreState {
    this._state.score = Math.floor(this._score);
    this._state.highScore = this._highScore;
    this._state.distanceMeters = Math.floor(this._distanceMeters);
    this._state.coinsRun = this._coinsRun;
    this._state.totalCoins = this._totalCoins;
    this._state.nearMisses = this._nearMisses;
    this._state.driftCombo = this._driftCombo;
    this._state.closeCallCombo = this._closeCallCombo;
    this._state.isNewBest = this._isNewBest;
    return this._state;
  }
}

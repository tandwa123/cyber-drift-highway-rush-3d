import { MISSIONS_POOL, type MissionDef } from '../config/missions';

export interface MissionSlotState {
  def: MissionDef;
  progress: number;
}

export interface SerializedMissionSlot {
  id: string;
  progress: number;
}

export interface MissionDelta {
  distance?: number;
  coins?: number;
  closeCalls?: number;
  driftMeters?: number;
  nitroUses?: number;
}

export interface MissionUpdateResult {
  completed: MissionDef[];
  rewardTotal: number;
}

const ACTIVE_MISSION_COUNT = 3;

export class MissionManager {
  private readonly _slots: MissionSlotState[] = [];
  private _nextPoolIndex = 0;

  constructor(saved?: ReadonlyArray<SerializedMissionSlot>) {
    this.loadFromSaved(saved);
  }

  loadFromSaved(saved?: ReadonlyArray<SerializedMissionSlot>): void {
    this._slots.length = 0;
    this._nextPoolIndex = 0;

    if (saved && saved.length > 0) {
      for (let i = 0; i < saved.length && this._slots.length < ACTIVE_MISSION_COUNT; i++) {
        const entry = saved[i]!;
        const poolIdx = this.findPoolIndexById(entry.id);
        if (poolIdx === -1) continue;
        const def = MISSIONS_POOL[poolIdx]!;
        if (this.hasActiveId(def.id)) continue;

        const clampedProgress = Math.max(0, Math.min(def.target - 0.01, entry.progress));
        this._slots.push({ def, progress: clampedProgress });
        if (poolIdx + 1 > this._nextPoolIndex) {
          this._nextPoolIndex = (poolIdx + 1) % MISSIONS_POOL.length;
        }
      }
    }

    while (this._slots.length < ACTIVE_MISSION_COUNT && this._slots.length < MISSIONS_POOL.length) {
      const nextDef = this.pickNextAvailableMission();
      this._slots.push({ def: nextDef, progress: 0 });
    }
  }

  getActiveMissions(): readonly MissionSlotState[] {
    return this._slots;
  }

  serialize(): SerializedMissionSlot[] {
    return this._slots.map((slot) => ({
      id: slot.def.id,
      progress: Math.floor(slot.progress),
    }));
  }

  recordProgress(delta: MissionDelta): MissionUpdateResult {
    const completed: MissionDef[] = [];
    let rewardTotal = 0;

    for (let i = 0; i < this._slots.length; i++) {
      const slot = this._slots[i]!;
      let inc = 0;
      switch (slot.def.metric) {
        case 'distance':
          inc = delta.distance ?? 0;
          break;
        case 'coins':
          inc = delta.coins ?? 0;
          break;
        case 'closeCalls':
          inc = delta.closeCalls ?? 0;
          break;
        case 'driftMeters':
          inc = delta.driftMeters ?? 0;
          break;
        case 'nitroUses':
          inc = delta.nitroUses ?? 0;
          break;
      }

      if (inc <= 0) continue;
      slot.progress += inc;

      if (slot.progress >= slot.def.target) {
        completed.push(slot.def);
        rewardTotal += slot.def.rewardCoins;
        slot.def = this.pickNextAvailableMission(slot.def.id);
        slot.progress = 0;
      }
    }

    return { completed, rewardTotal };
  }

  private findPoolIndexById(id: string): number {
    for (let i = 0; i < MISSIONS_POOL.length; i++) {
      if (MISSIONS_POOL[i]!.id === id) {
        return i;
      }
    }
    return -1;
  }

  private hasActiveId(id: string): boolean {
    for (let i = 0; i < this._slots.length; i++) {
      if (this._slots[i]!.def.id === id) {
        return true;
      }
    }
    return false;
  }

  private pickNextAvailableMission(excludeId?: string): MissionDef {
    const len = MISSIONS_POOL.length;
    for (let attempts = 0; attempts < len; attempts++) {
      const idx = (this._nextPoolIndex + attempts) % len;
      const candidate = MISSIONS_POOL[idx]!;
      if (candidate.id !== excludeId && !this.hasActiveId(candidate.id)) {
        this._nextPoolIndex = (idx + 1) % len;
        return candidate;
      }
    }
    const fallback = MISSIONS_POOL[this._nextPoolIndex % len]!;
    this._nextPoolIndex = (this._nextPoolIndex + 1) % len;
    return fallback;
  }
}

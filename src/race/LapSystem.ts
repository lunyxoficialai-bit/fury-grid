import { TOTAL_LAPS } from './types';

/**
 * Pure lap counter, stopwatch, split tracker, and best-lap recorder.
 */
export class LapSystem {
  public readonly totalLaps: number;
  public currentLap = 1;
  public elapsedMs = 0;
  public currentLapStartMs = 0;
  public lapTimesMs: number[] = [];
  public bestLapMs: number | null = null;
  public lastLapMs: number | null = null;
  public lastDeltaMs: number | null = null;
  public finished = false;

  constructor(totalLaps = TOTAL_LAPS) {
    this.totalLaps = totalLaps;
  }

  public reset(): void {
    this.currentLap = 1;
    this.elapsedMs = 0;
    this.currentLapStartMs = 0;
    this.lapTimesMs = [];
    this.bestLapMs = null;
    this.lastLapMs = null;
    this.lastDeltaMs = null;
    this.finished = false;
  }

  public tick(dt: number, active: boolean): void {
    if (!active || this.finished) return;
    const safeDt = Math.max(0, Math.min(0.05, dt));
    this.elapsedMs += safeDt * 1000;
  }

  public completeLap(): boolean {
    if (this.finished) return false;
    const lapDuration = Math.max(100, this.elapsedMs - this.currentLapStartMs);
    this.lapTimesMs.push(lapDuration);
    this.lastLapMs = lapDuration;

    if (this.bestLapMs === null) {
      this.bestLapMs = lapDuration;
      this.lastDeltaMs = 0;
    } else {
      this.lastDeltaMs = lapDuration - this.bestLapMs;
      if (lapDuration < this.bestLapMs) {
        this.bestLapMs = lapDuration;
      }
    }

    this.currentLapStartMs = this.elapsedMs;
    if (this.currentLap >= this.totalLaps) {
      this.finished = true;
      return true;
    }
    this.currentLap += 1;
    return false;
  }

  /**
   * Computes continuous overall race progress percentage (0..100).
   */
  public getProgressPercent(lapFraction: number): number {
    if (this.finished) return 100;
    const clampedFrac = Math.max(0, Math.min(0.999, lapFraction));
    const pct = ((this.currentLap - 1 + clampedFrac) / this.totalLaps) * 100;
    return Math.max(0, Math.min(100, Math.round(pct)));
  }

  public getContinuousProgress(lapFraction: number): number {
    if (this.finished) return this.totalLaps + 1;
    return this.currentLap - 1 + Math.max(0, Math.min(0.999, lapFraction));
  }
}

export function formatRaceTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

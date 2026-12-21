import type { TrackCheckpoint } from './types';

/**
 * Pure ordered checkpoint gate tracker.
 * Guarantees laps can NEVER be completed by cutting across the track or reversing over the start line.
 */
export class CheckpointSystem {
  private readonly checkpoints: TrackCheckpoint[];
  private nextIndex = 1; // Checkpoint 0 is the start/finish line; first gate ahead is index 1
  private passedInLap = new Set<number>();

  constructor(checkpoints: TrackCheckpoint[]) {
    if (checkpoints.length < 2) {
      throw new Error('CheckpointSystem requires at least 2 checkpoints');
    }
    this.checkpoints = checkpoints;
  }

  public reset(): void {
    this.nextIndex = 1;
    this.passedInLap.clear();
  }

  public getNextCheckpoint(): TrackCheckpoint {
    return this.checkpoints[this.nextIndex];
  }

  public getNextIndex(): number {
    return this.nextIndex;
  }

  public getPassedCount(): number {
    return this.passedInLap.size;
  }

  public getTotalCheckpoints(): number {
    return this.checkpoints.length;
  }

  public isFinishGateNext(): boolean {
    return this.nextIndex === 0;
  }

  /**
   * Returns true if crossing the vehicle position completes a full legal lap.
   */
  public update(x: number, z: number): { crossedCheckpoint: boolean; crossedFinishLap: boolean } {
    const target = this.checkpoints[this.nextIndex];
    const dx = x - target.x;
    const dz = z - target.z;
    const dist = Math.hypot(dx, dz);

    // Trigger zone is wide enough to match the full track asphalt + shoulder width
    const triggerRadius = target.halfWidth + 8.5;
    if (dist <= triggerRadius) {
      if (this.nextIndex === 0) {
        // Must have cleared all intermediate checkpoints in order
        if (this.passedInLap.size >= this.checkpoints.length - 1) {
          this.passedInLap.clear();
          this.nextIndex = 1;
          return { crossedCheckpoint: true, crossedFinishLap: true };
        }
        return { crossedCheckpoint: false, crossedFinishLap: false };
      }

      this.passedInLap.add(this.nextIndex);
      this.nextIndex = (this.nextIndex + 1) % this.checkpoints.length;
      return { crossedCheckpoint: true, crossedFinishLap: false };
    }

    return { crossedCheckpoint: false, crossedFinishLap: false };
  }

  public distanceToNext(x: number, z: number): number {
    const target = this.checkpoints[this.nextIndex];
    return Math.hypot(x - target.x, z - target.z);
  }
}

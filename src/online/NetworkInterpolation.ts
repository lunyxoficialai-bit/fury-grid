import { lerpAngleRad } from '../shared/onlineProtocol';

export interface InterpolatedPose {
  x: number;
  z: number;
  heading: number;
  speed: number;
  steering: number;
  wheelSpin: number;
}

interface TimestampedSample extends InterpolatedPose {
  timeMs: number;
}

const MAX_BUFFER = 18;
const INTERP_DELAY_MS = 100; // smooth buffer for 20-30 Hz server snapshots

/**
 * Pure snapshot buffer & linear/angular interpolator for remote multiplayer vehicles.
 * Prevents jitter and teleporting between server updates.
 */
export class NetworkInterpolationBuffer {
  private buffers = new Map<string, TimestampedSample[]>();

  push(id: string, sample: InterpolatedPose, serverTimeMs: number): void {
    let list = this.buffers.get(id);
    if (!list) {
      list = [];
      this.buffers.set(id, list);
    }
    const last = list[list.length - 1];
    if (last && serverTimeMs <= last.timeMs) {
      // Update latest idempotently
      list[list.length - 1] = { ...sample, timeMs: serverTimeMs };
      return;
    }
    list.push({ ...sample, timeMs: serverTimeMs });
    if (list.length > MAX_BUFFER) {
      list.shift();
    }
  }

  sample(id: string, renderServerTimeMs: number): InterpolatedPose | null {
    const list = this.buffers.get(id);
    if (!list || list.length === 0) return null;
    if (list.length === 1) {
      const only = list[0];
      return {
        x: only.x,
        z: only.z,
        heading: only.heading,
        speed: only.speed,
        steering: only.steering,
        wheelSpin: only.wheelSpin,
      };
    }

    const targetTime = renderServerTimeMs - INTERP_DELAY_MS;
    if (targetTime <= list[0].timeMs) {
      const first = list[0];
      return {
        x: first.x,
        z: first.z,
        heading: first.heading,
        speed: first.speed,
        steering: first.steering,
        wheelSpin: first.wheelSpin,
      };
    }

    const last = list[list.length - 1];
    if (targetTime >= last.timeMs) {
      // Short dead-reckoning extrapolation clamped to 120 ms max
      const dtSec = Math.min(0.12, (targetTime - last.timeMs) / 1000);
      return {
        x: last.x + Math.sin(last.heading) * last.speed * dtSec,
        z: last.z + Math.cos(last.heading) * last.speed * dtSec,
        heading: last.heading,
        speed: last.speed,
        steering: last.steering,
        wheelSpin: last.wheelSpin + last.speed * dtSec * 2.9,
      };
    }

    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      if (targetTime >= a.timeMs && targetTime <= b.timeMs) {
        const span = Math.max(1, b.timeMs - a.timeMs);
        const t = Math.max(0, Math.min(1, (targetTime - a.timeMs) / span));
        return {
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          heading: lerpAngleRad(a.heading, b.heading, t),
          speed: a.speed + (b.speed - a.speed) * t,
          steering: a.steering + (b.steering - a.steering) * t,
          wheelSpin: a.wheelSpin + (b.wheelSpin - a.wheelSpin) * t,
        };
      }
    }

    return {
      x: last.x,
      z: last.z,
      heading: last.heading,
      speed: last.speed,
      steering: last.steering,
      wheelSpin: last.wheelSpin,
    };
  }

  remove(id: string): void {
    this.buffers.delete(id);
  }

  clear(): void {
    this.buffers.clear();
  }
}

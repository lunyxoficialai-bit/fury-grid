import { getCatalogVehicle } from '../../src/core/vehicleCatalog.js';
import type { VehicleModelId } from '../../src/core/vehicleCatalog.js';
import type { OnlineInputPayload } from '../../src/shared/onlineProtocol.js';
import {
  TRACK_BARRIER_HALF_WIDTH,
  TRACK_ROAD_HALF_WIDTH,
} from '../../src/shared/trackSpline.js';
import type { SharedTrackData } from '../../src/shared/trackSpline.js';

const GEAR_MAX_SPEEDS_MS = [0, 18.5, 30.0, 42.5, 55.5, 69.5, 84.5];
const WHEEL_RADIUS = 0.34;
const MAX_REVERSE_SPEED = 15.0;
const NITRO_DRAIN_PER_SEC = 28;
const NITRO_REGEN_PER_SEC = 8;

export interface ServerRacerState {
  sessionId: string;
  userId: string;
  pilotName: string;
  level: number;
  vehicleId: VehicleModelId;
  color: string;
  gridSlot: number;
  connected: boolean;
  reconnecting: boolean;
  pingMs: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  vx: number;
  vz: number;
  steering: number;
  wheelSpin: number;
  rpm: number;
  gear: number;
  nitroPercent: number;
  nitroActive: boolean;
  nitroExhaustedLock: boolean;
  braking: boolean;
  lap: number;
  nextCheckpoint: number;
  hintS: number;
  progress: number;
  progressPct: number;
  position: number;
  finished: boolean;
  finishTimeMs: number;
  lapStartMs: number;
  bestLapMs: number;
  lastProcessedSeq: number;
  input: OnlineInputPayload;
}

export function stepServerRacer(
  r: ServerRacerState,
  dt: number,
  track: SharedTrackData,
  drivingEnabled: boolean,
  totalLaps: number,
  raceElapsedMs: number,
): void {
  const carStats = getCatalogVehicle(r.vehicleId).stats;
  const topFwd = carStats.topSpeedMs;
  const topNitro = carStats.nitroSpeedMs;
  const accelMul = carStats.accelFactor;
  const brakeMul = carStats.brakeFactor;
  const handlingMul = carStats.handlingFactor;

  const activeInput = drivingEnabled && !r.finished && !r.reconnecting
    ? r.input
    : { seq: r.input.seq, throttle: false, reverse: false, left: false, right: false, brake: true, nitro: false };

  // Server-authoritative Nitro economy
  if (drivingEnabled && !r.finished && activeInput.nitro && activeInput.throttle && r.speed > -0.5 && !r.nitroExhaustedLock && r.nitroPercent > 0) {
    r.nitroActive = true;
    r.nitroPercent = Math.max(0, r.nitroPercent - NITRO_DRAIN_PER_SEC * dt);
    if (r.nitroPercent <= 0.1) {
      r.nitroExhaustedLock = true;
      r.nitroActive = false;
    }
  } else {
    r.nitroActive = false;
    r.nitroPercent = Math.min(100, r.nitroPercent + NITRO_REGEN_PER_SEC * dt);
    if (r.nitroExhaustedLock && r.nitroPercent >= 25) {
      r.nitroExhaustedLock = false;
    }
  }

  const nitroMult = r.nitroActive ? 1.24 : 1.0;

  const fwdX = Math.sin(r.heading);
  const fwdZ = Math.cos(r.heading);
  const rightX = Math.cos(r.heading);
  const rightZ = -Math.sin(r.heading);

  let longVel = r.vx * fwdX + r.vz * fwdZ;
  const latVel = r.vx * rightX + r.vz * rightZ;

  const nearestPre = track.findNearestTrackPoint(r.x, r.z, r.hintS);
  r.hintS = nearestPre.s;
  const offRoad = Math.abs(nearestPre.lateralOffset) > TRACK_ROAD_HALF_WIDTH;
  const surfaceGrip = (offRoad ? 0.68 : 1.0) * handlingMul;

  const steerInput = drivingEnabled && !r.finished ? (activeInput.left ? 1 : 0) - (activeInput.right ? 1 : 0) : 0;
  const speedRatio = Math.min(1, Math.abs(longVel) / 68);
  const maxSteerAngle = 0.56 * (1 - speedRatio * 0.52);
  const targetSteer = steerInput * maxSteerAngle;
  r.steering += (targetSteer - r.steering) * Math.min(1, (steerInput !== 0 ? 7.5 : 10.0) * dt);

  const throttle = drivingEnabled && !r.finished && activeInput.throttle ? 1 : 0;
  const reverse = drivingEnabled && !r.finished && activeInput.reverse ? 1 : 0;
  const brake = drivingEnabled && !r.finished && activeInput.brake ? 1 : 0;
  r.braking = brake > 0 || (reverse > 0 && longVel > 1.2);

  const speedCap = r.nitroActive ? topNitro : topFwd;
  let accel = 0;

  if (throttle > 0 && longVel >= -1.0) {
    const powerFactor = Math.max(0.32, 1 - (Math.max(0, longVel) / speedCap) ** 1.6);
    accel += 20.5 * accelMul * powerFactor * nitroMult;
  }
  if (brake > 0) {
    if (Math.abs(longVel) > 0.5) {
      accel += (longVel > 0 ? -1 : 1) * 34.0 * brakeMul * (offRoad ? 0.72 : 1.0);
    } else {
      longVel = 0;
    }
  }
  if (reverse > 0) {
    if (longVel > 1.2) {
      accel -= 28.0 * brakeMul * (offRoad ? 0.72 : 1.0);
    } else {
      const revFactor = Math.max(0.2, 1 - Math.abs(longVel) / MAX_REVERSE_SPEED);
      accel -= 12.5 * revFactor;
    }
  }

  const aeroDrag = 0.0044 * longVel * Math.abs(longVel);
  const rollingDrag = (offRoad ? 7.8 : 2.15) * (longVel !== 0 ? Math.sign(longVel) : 0);
  accel -= aeroDrag + rollingDrag;

  if (!drivingEnabled || r.finished) {
    longVel *= Math.max(0, 1 - 4.0 * dt);
    if (Math.abs(longVel) < 0.05) longVel = 0;
  } else {
    longVel += accel * dt;
    // Strict anti-cheat velocity ceiling clamp
    if (longVel > speedCap) longVel = speedCap;
    if (longVel < -MAX_REVERSE_SPEED) longVel = -MAX_REVERSE_SPEED;
    if (throttle === 0 && reverse === 0 && brake === 0 && Math.abs(longVel) < 0.14) {
      longVel = 0;
    }
  }

  const effectiveSpeed = Math.abs(longVel);
  if (effectiveSpeed > 0.25 && drivingEnabled && !r.finished) {
    const dirSign = longVel >= 0 ? 1 : -1;
    const turnSpeedFactor = Math.min(1, effectiveSpeed / 9.0) * (1 / (1 + effectiveSpeed * 0.014));
    r.heading += r.steering * 3.15 * turnSpeedFactor * dirSign * dt;
  }

  const newFwdX = Math.sin(r.heading);
  const newFwdZ = Math.cos(r.heading);
  const newRightX = Math.cos(r.heading);
  const newRightZ = -Math.sin(r.heading);

  const worldVx = longVel * fwdX + latVel * rightX;
  const worldVz = longVel * fwdZ + latVel * rightZ;
  const newLong = worldVx * newFwdX + worldVz * newFwdZ;
  let newLat = worldVx * newRightX + worldVz * newRightZ;
  const drifting = brake > 0 && Math.abs(r.steering) > 0.12 && effectiveSpeed > 8;
  newLat *= Math.max(0, 1 - (drifting ? 2.4 : 7.6) * surfaceGrip * dt);

  r.vx = newLong * newFwdX + newLat * newRightX;
  r.vz = newLong * newFwdZ + newLat * newRightZ;
  r.x += r.vx * dt;
  r.z += r.vz * dt;
  r.speed = newLong;

  // Barrier containment enforcement
  const nearestPost = track.findNearestTrackPoint(r.x, r.z, r.hintS);
  r.hintS = nearestPost.s;
  const maxAllowed = TRACK_BARRIER_HALF_WIDTH - 1.1;
  if (Math.abs(nearestPost.lateralOffset) > maxAllowed) {
    const sign = Math.sign(nearestPost.lateralOffset) || 1;
    const push = Math.abs(nearestPost.lateralOffset) - maxAllowed;
    r.x -= nearestPost.nx * sign * push;
    r.z -= nearestPost.nz * sign * push;
    const vn = r.vx * nearestPost.nx * sign + r.vz * nearestPost.nz * sign;
    if (vn > 0) {
      r.vx -= nearestPost.nx * sign * vn * 1.25;
      r.vz -= nearestPost.nz * sign * vn * 1.25;
      r.vx *= 0.85;
      r.vz *= 0.85;
      r.speed *= 0.85;
    }
  }

  r.wheelSpin += (r.speed / WHEEL_RADIUS) * dt;

  // Gear & RPM telemetry
  const absSpeed = Math.abs(r.speed);
  if (r.speed < -0.5) {
    r.gear = -1;
    r.rpm = Math.round(950 + Math.min(1, absSpeed / MAX_REVERSE_SPEED) * 5200);
  } else {
    let g = Math.max(1, r.gear);
    while (g < 6 && absSpeed > GEAR_MAX_SPEEDS_MS[g] * 0.9) g++;
    while (g > 1 && absSpeed < GEAR_MAX_SPEEDS_MS[g - 1] * 0.72) g--;
    r.gear = g;
    const lowSpd = g === 1 ? 0 : GEAR_MAX_SPEEDS_MS[g - 1] * 0.62;
    const highSpd = GEAR_MAX_SPEEDS_MS[g];
    const ratio = Math.max(0, Math.min(1, (absSpeed - lowSpd) / Math.max(1, highSpd - lowSpd)));
    r.rpm = Math.round(Math.min(8400, Math.max(950, 950 + ratio * 7450 + (throttle > 0 ? 320 : 0))));
  }

  // Authoritative checkpoint & lap progression
  if (drivingEnabled && !r.finished) {
    const cp = track.checkpoints[r.nextCheckpoint];
    const distToCp = Math.hypot(r.x - cp.x, r.z - cp.z);
    if (distToCp <= cp.halfWidth + 5.5) {
      if (r.nextCheckpoint === 0 && r.progress > 0.75) {
        const lapMs = Math.max(1000, Math.round(raceElapsedMs - r.lapStartMs));
        if (r.bestLapMs === 0 || lapMs < r.bestLapMs) {
          r.bestLapMs = lapMs;
        }
        r.lapStartMs = raceElapsedMs;
        if (r.lap >= totalLaps) {
          r.finished = true;
          r.finishTimeMs = Math.round(raceElapsedMs);
          r.progress = totalLaps;
          r.progressPct = 100;
        } else {
          r.lap += 1;
        }
      }
      r.nextCheckpoint = (r.nextCheckpoint + 1) % track.checkpoints.length;
    }

    const behindStartLap1 = r.lap === 1 && nearestPost.s > 0.88 && r.nextCheckpoint <= 1;
    const lapFrac = behindStartLap1 ? 0 : nearestPost.s;
    r.progress = behindStartLap1 ? nearestPost.s - 1 : (r.lap - 1) + lapFrac;
    r.progressPct = Math.max(0, Math.min(100, Math.round((Math.max(0, r.progress) / totalLaps) * 100)));
  }
}

/** Symmetric vehicle-to-vehicle bump collision resolution (no ghosting!) */
export function resolveCarCollisions(racers: ServerRacerState[]): void {
  const minDist = 2.35;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const sepVel = rvx * nx + rvz * nz;
        if (sepVel < 0) {
          const impulse = -sepVel * 0.62;
          a.vx -= nx * impulse;
          a.vz -= nz * impulse;
          b.vx += nx * impulse;
          b.vz += nz * impulse;
        }
      }
    }
  }
}

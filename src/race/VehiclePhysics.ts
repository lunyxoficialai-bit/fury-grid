import { IDLE_RPM, MAX_RPM, REDLINE_RPM } from './types';
import type { RaceInputState, TrackPointSample, VehicleState } from './types';

// Realistic tuned R34 GT-R Simcade gear speed ceilings (m/s)
const GEAR_MAX_SPEEDS_MS = [0, 18.5, 30.0, 42.5, 55.5, 69.5, 84.5]; // ~304 km/h top gear
const WHEEL_RADIUS = 0.34;
const MAX_FORWARD_SPEED = 78.0; // ~280 km/h naturally, higher with Nitro
const MAX_NITRO_SPEED = 89.0;   // ~320 km/h with Nitro!
const MAX_REVERSE_SPEED = 15.0; // ~54 km/h

export function createInitialVehicleState(x = 0, z = 0, heading = 0): VehicleState {
  return {
    x,
    y: 0,
    z,
    heading,
    speed: 0,
    vx: 0,
    vz: 0,
    steering: 0,
    wheelSpin: 0,
    rpm: IDLE_RPM,
    gear: 1,
    pitch: 0,
    roll: 0,
    suspensionY: 0,
    slipFactor: 0,
    nitroActive: false,
    absActive: false,
    espActive: false,
    tcsActive: false,
    justShifted: false,
    collisionImpulse: 0,
  };
}

export interface PhysicsStepResult {
  collided: boolean;
  impactStrength: number;
}

/**
 * Steps the Simcade R34 GT-R vehicle physics deterministically using delta time.
 * Handles:
 *  - Progressive acceleration, braking, reverse
 *  - Speed-sensitive steering (agile low-speed, planted high-speed)
 *  - Lateral tire grip + controlled drift slip
 *  - Automatic 6-speed gearbox & RPM curve
 *  - Visual suspension weight transfer (pitch & roll)
 *  - Track barrier collision & sliding response
 */
export interface VehiclePhysicsStatsOverride {
  topSpeedMs: number;
  nitroSpeedMs: number;
  accelFactor: number;
  brakeFactor: number;
  handlingFactor: number;
}

export function stepVehiclePhysics(
  state: VehicleState,
  input: RaceInputState,
  rawDt: number,
  nitroBoostMultiplier: number,
  nearestTrackSample: TrackPointSample | null,
  roadHalfWidth: number,
  barrierHalfWidth: number,
  drivingEnabled: boolean,
  statsOverride?: VehiclePhysicsStatsOverride,
): PhysicsStepResult {
  const dt = Math.max(0.001, Math.min(0.05, rawDt));
  state.justShifted = false;
  state.collisionImpulse = 0;

  const topFwdSpeed = statsOverride?.topSpeedMs ?? MAX_FORWARD_SPEED;
  const topNitroSpeed = statsOverride?.nitroSpeedMs ?? MAX_NITRO_SPEED;
  const accelMul = statsOverride?.accelFactor ?? 1.0;
  const brakeMul = statsOverride?.brakeFactor ?? 1.0;
  const handlingMul = statsOverride?.handlingFactor ?? 1.0;

  const prevSpeed = state.speed;
  const fwdX = Math.sin(state.heading);
  const fwdZ = Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  // Decompose current world velocity into vehicle local axes
  let longVel = state.vx * fwdX + state.vz * fwdZ;
  let latVel = state.vx * rightX + state.vz * rightZ;

  // Off-track grass/shoulder increases rolling resistance slightly
  const offRoad =
    nearestTrackSample !== null && Math.abs(nearestTrackSample.lateralOffset) > roadHalfWidth;
  const surfaceGrip = (offRoad ? 0.68 : 1.0) * handlingMul;

  // Steering input (speed-sensitive: agile in slow hairpins, smooth at 260 km/h)
  const steerInput = drivingEnabled ? (input.left ? 1 : 0) - (input.right ? 1 : 0) : 0;
  const speedRatio = Math.min(1, Math.abs(longVel) / 68);
  const maxSteerAngle = 0.56 * (1 - speedRatio * 0.52); // ~32 deg slow, ~15 deg high speed
  const targetSteer = steerInput * maxSteerAngle;
  const steerRate = steerInput !== 0 ? 7.5 : 10.0;
  state.steering += (targetSteer - state.steering) * Math.min(1, steerRate * dt);

  // Longitudinal forces
  const throttle = drivingEnabled && input.throttle ? 1 : 0;
  const reverse = drivingEnabled && input.reverse ? 1 : 0;
  const brake = drivingEnabled && input.brake ? 1 : 0;
  const isNitro = nitroBoostMultiplier > 1.01 && drivingEnabled && throttle > 0;
  state.nitroActive = isNitro;

  const speedCap = isNitro ? topNitroSpeed : topFwdSpeed;
  let accel = 0;
  state.absActive = false;
  state.tcsActive = false;

  if (throttle > 0 && longVel >= -1.0) {
    // Progressive torque curve falling gently at very high speed
    const powerFactor = Math.max(0.32, 1 - (Math.max(0, longVel) / speedCap) ** 1.6);
    accel += 20.5 * accelMul * powerFactor * nitroBoostMultiplier;
    if (Math.abs(state.steering) > 0.25 && longVel < 28 && throttle > 0) {
      state.tcsActive = true;
    }
  }

  if (brake > 0) {
    if (Math.abs(longVel) > 0.5) {
      const decelDir = longVel > 0 ? -1 : 1;
      accel += decelDir * 34.0 * brakeMul * (offRoad ? 0.72 : 1.0);
      if (Math.abs(longVel) > 10) state.absActive = true;
    } else {
      longVel = 0;
    }
  }

  if (reverse > 0) {
    if (longVel > 1.2) {
      accel -= 28.0 * brakeMul * (offRoad ? 0.72 : 1.0);
      state.absActive = true;
    } else {
      const revFactor = Math.max(0.2, 1 - Math.abs(longVel) / MAX_REVERSE_SPEED);
      accel -= 12.5 * revFactor;
    }
  }

  // Natural engine braking, rolling resistance, and aerodynamic drag (v^2)
  const aeroDrag = 0.0044 * longVel * Math.abs(longVel);
  const rollingDrag = (offRoad ? 7.8 : 2.15) * (longVel !== 0 ? Math.sign(longVel) : 0);
  accel -= aeroDrag + rollingDrag;

  if (!drivingEnabled) {
    longVel *= Math.max(0, 1 - 6.0 * dt);
    latVel *= Math.max(0, 1 - 8.0 * dt);
    if (Math.abs(longVel) < 0.05) longVel = 0;
  } else {
    longVel += accel * dt;
    if (longVel > speedCap) longVel = speedCap;
    if (longVel < -MAX_REVERSE_SPEED) longVel = -MAX_REVERSE_SPEED;
    if (throttle === 0 && reverse === 0 && brake === 0 && Math.abs(longVel) < 0.14) {
      longVel = 0;
    }
  }

  // Turning yaw & controlled drift physics
  const effectiveSpeed = Math.abs(longVel);
  if (effectiveSpeed > 0.25 && drivingEnabled) {
    const dirSign = longVel >= 0 ? 1 : -1;
    // Slight angular rate saturation gives snappy turn-in and believable cornering
    const turnSpeedFactor = Math.min(1, effectiveSpeed / 9.0) * (1 / (1 + effectiveSpeed * 0.014));
    const yawRate = state.steering * 3.15 * turnSpeedFactor * dirSign;
    state.heading += yawRate * dt;
  }

  // Lateral grip vs slip (braking while steering kicks tail out slightly for fun Simcade drift!)
  const drifting = brake > 0 && Math.abs(state.steering) > 0.12 && effectiveSpeed > 8;
  const latGrip = (drifting ? 2.4 : 7.6) * surfaceGrip;
  const prevHeadingFwdX = Math.sin(state.heading);
  const prevHeadingFwdZ = Math.cos(state.heading);
  const prevRightX = Math.cos(state.heading);
  const prevRightZ = -Math.sin(state.heading);

  // Project old world velocity onto new heading to create natural slip angle when turning hard
  const worldVx = longVel * fwdX + latVel * rightX;
  const worldVz = longVel * fwdZ + latVel * rightZ;
  let newLong = worldVx * prevHeadingFwdX + worldVz * prevHeadingFwdZ;
  let newLat = worldVx * prevRightX + worldVz * prevRightZ;

  // Apply lateral tire grip damping
  newLat *= Math.max(0, 1 - latGrip * dt);

  state.slipFactor = Math.min(1, Math.abs(newLat) / 9.5);
  state.espActive = state.slipFactor > 0.22 && drivingEnabled;

  // Recombine world velocity & integrate position
  state.vx = newLong * prevHeadingFwdX + newLat * prevRightX;
  state.vz = newLong * prevHeadingFwdZ + newLat * prevRightZ;
  state.x += state.vx * dt;
  state.z += state.vz * dt;
  state.speed = newLong;

  // Barrier collision enforcement (keeps car strictly inside track corridor!)
  let collided = false;
  let impactStrength = 0;
  if (nearestTrackSample) {
    const postOffset =
      (state.x - nearestTrackSample.x) * nearestTrackSample.nx +
      (state.z - nearestTrackSample.z) * nearestTrackSample.nz;
    const absOff = Math.abs(postOffset);
    const maxAllowed = barrierHalfWidth - 1.1; // half car width buffer
    if (absOff > maxAllowed) {
      const sign = Math.sign(postOffset) || 1;
      const pushBack = absOff - maxAllowed;
      state.x -= nearestTrackSample.nx * sign * pushBack;
      state.z -= nearestTrackSample.nz * sign * pushBack;

      // Reflect outward normal velocity component softly & scrub some speed
      const vn = state.vx * nearestTrackSample.nx * sign + state.vz * nearestTrackSample.nz * sign;
      if (vn > 0) {
        state.vx -= nearestTrackSample.nx * sign * vn * 1.28;
        state.vz -= nearestTrackSample.nz * sign * vn * 1.28;
        state.vx *= 0.84;
        state.vz *= 0.84;
        state.speed *= 0.84;
        impactStrength = Math.min(1, vn / 14);
        collided = impactStrength > 0.08;
        state.collisionImpulse = impactStrength;
      }
    }
  }

  // Wheel roll angle synced cleanly to traveled distance
  state.wheelSpin += (state.speed / WHEEL_RADIUS) * dt;

  // Automatic 6-speed gearbox & RPM curve
  const prevGear = state.gear;
  const absSpeed = Math.abs(state.speed);
  if (state.speed < -0.5) {
    state.gear = -1;
    const revFrac = Math.min(1, absSpeed / MAX_REVERSE_SPEED);
    state.rpm = IDLE_RPM + revFrac * 5200;
  } else if (absSpeed < 0.3 && throttle === 0 && !drivingEnabled) {
    state.gear = 1;
    state.rpm = IDLE_RPM;
  } else {
    let g = Math.max(1, prevGear);
    while (g < 6 && absSpeed > GEAR_MAX_SPEEDS_MS[g] * 0.9) g++;
    while (g > 1 && absSpeed < GEAR_MAX_SPEEDS_MS[g - 1] * 0.72) g--;
    state.gear = g;
    if (prevGear > 0 && g !== prevGear) {
      state.justShifted = true;
    }
    const lowSpd = g === 1 ? 0 : GEAR_MAX_SPEEDS_MS[g - 1] * 0.62;
    const highSpd = GEAR_MAX_SPEEDS_MS[g];
    const ratio = Math.max(0, Math.min(1, (absSpeed - lowSpd) / Math.max(1, highSpd - lowSpd)));
    const targetRpm = IDLE_RPM + ratio * (MAX_RPM - IDLE_RPM) + (throttle > 0 ? 320 : 0);
    const clampedTarget = Math.min(MAX_RPM, Math.max(IDLE_RPM, targetRpm));
    state.rpm += (clampedTarget - state.rpm) * Math.min(1, 11.5 * dt);
    if (isNitro && state.rpm > REDLINE_RPM - 200) {
      state.rpm = Math.min(MAX_RPM, state.rpm + 450 * dt);
    }
  }

  // Visual suspension weight transfer (squat on accel, dive on brake, lean in corners!)
  const longAccel = (state.speed - prevSpeed) / dt;
  const targetPitch = Math.max(-0.048, Math.min(0.042, -longAccel * 0.0018));
  const targetRoll = Math.max(
    -0.055,
    Math.min(0.055, newLat * 0.0042 + state.steering * (effectiveSpeed / 55) * 0.028),
  );
  state.pitch += (targetPitch - state.pitch) * Math.min(1, 9 * dt);
  state.roll += (targetRoll - state.roll) * Math.min(1, 9 * dt);
  state.suspensionY = (offRoad ? Math.sin(state.x * 4 + state.z * 4) * 0.028 : 0) + (isNitro ? Math.sin(performance.now() * 0.08) * 0.005 : 0);

  return { collided, impactStrength };
}

export function getGearLabel(gear: number): string {
  if (gear < 0) return 'R';
  if (gear === 0) return 'N';
  return String(gear);
}

export function speedMsToKmh(ms: number): number {
  return Math.round(Math.abs(ms) * 3.6);
}

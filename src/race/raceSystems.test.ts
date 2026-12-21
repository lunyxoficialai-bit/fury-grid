import test from 'node:test';
import assert from 'node:assert/strict';
import { CheckpointSystem } from './CheckpointSystem';
import { LapSystem, formatRaceTime } from './LapSystem';
import { NitroSystem } from './NitroSystem';
import {
  createInitialVehicleState,
  getGearLabel,
  speedMsToKmh,
  stepVehiclePhysics,
} from './VehiclePhysics';
import type { RaceInputState, TrackCheckpoint } from './types';

const IDLE_INPUT: RaceInputState = {
  throttle: false,
  reverse: false,
  left: false,
  right: false,
  brake: false,
  nitro: false,
};

test('vehicle accelerates forward and upshifts automatically', () => {
  const car = createInitialVehicleState(0, 0, 0);
  const input: RaceInputState = { ...IDLE_INPUT, throttle: true };
  for (let i = 0; i < 240; i++) {
    stepVehiclePhysics(car, input, 0.03, 1.0, null, 10, 14, true);
  }
  assert.ok(speedMsToKmh(car.speed) > 120, 'Should reach high speed under throttle');
  assert.ok(car.gear >= 3, 'Automatic gearbox should upshift past 3rd gear');
  assert.ok(car.rpm > 1200, 'RPM should rise with speed');
});

test('vehicle brakes to a stop and engages reverse gear on S', () => {
  const car = createInitialVehicleState(0, 0, 0);
  car.speed = 25;
  car.vz = 25;
  const brakeInput: RaceInputState = { ...IDLE_INPUT, brake: true };
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(car, brakeInput, 0.03, 1.0, null, 10, 14, true);
  }
  assert.ok(Math.abs(car.speed) < 1.0, 'Space brake should bring car to near stop');

  const revInput: RaceInputState = { ...IDLE_INPUT, reverse: true };
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(car, revInput, 0.03, 1.0, null, 10, 14, true);
  }
  assert.ok(car.speed < -2, 'S key should accelerate in reverse');
  assert.equal(getGearLabel(car.gear), 'R');
});

test('nitro consumes energy, increases acceleration, and locks when empty', () => {
  const nitro = new NitroSystem();
  assert.equal(nitro.getPercent(), 100);
  const active = nitro.update(0.05, true, true);
  assert.equal(active, true);
  assert.ok(nitro.energy < 100);
  assert.ok(nitro.getBoostMultiplier() > 1.2);

  // Drain completely (~3.9s at 26/s)
  for (let i = 0; i < 78; i++) {
    nitro.update(0.05, true, true);
  }
  assert.equal(nitro.energy, 0);
  assert.equal(nitro.active, false);
  assert.equal(nitro.update(0.05, true, true), false);

  // Release SHIFT and wait out cooldown + partial recharge
  for (let i = 0; i < 40; i++) {
    nitro.update(0.05, false, true);
  }
  assert.ok(nitro.energy > 5, 'Nitro should gradually recharge when released');
});

test('checkpoint system prevents skipping laps and counts legal laps', () => {
  const cps: TrackCheckpoint[] = [
    { index: 0, s: 0, x: 0, z: 0, tx: 0, tz: 1, nx: 1, nz: 0, halfWidth: 9 },
    { index: 1, s: 0.33, x: 50, z: 50, tx: 1, tz: 0, nx: 0, nz: -1, halfWidth: 9 },
    { index: 2, s: 0.66, x: 0, z: 100, tx: 0, tz: -1, nx: -1, nz: 0, halfWidth: 9 },
  ];
  const sys = new CheckpointSystem(cps);

  // Try hitting finish line immediately without passing checkpoints 1 & 2
  const illegal = sys.update(0, 0);
  assert.equal(illegal.crossedFinishLap, false);

  // Pass 1, then 2, then 0 (legal lap)
  assert.equal(sys.update(50, 50).crossedCheckpoint, true);
  assert.equal(sys.update(0, 100).crossedCheckpoint, true);
  const legal = sys.update(0, 0);
  assert.equal(legal.crossedFinishLap, true);
});

test('lap system completes 3-lap race and records best lap', () => {
  const laps = new LapSystem(3);
  laps.elapsedMs = 30000;
  assert.equal(laps.completeLap(), false); // lap 1 -> 2
  laps.elapsedMs = 56000;
  assert.equal(laps.completeLap(), false); // lap 2 -> 3 (26s best)
  laps.elapsedMs = 85000;
  assert.equal(laps.completeLap(), true);  // lap 3 finished
  assert.equal(laps.finished, true);
  assert.equal(laps.bestLapMs, 26000);
  assert.equal(laps.getProgressPercent(0), 100);
  assert.equal(formatRaceTime(70387), '01:10.387');
});

test('barrier collision keeps car inside corridor', () => {
  const car = createInitialVehicleState(16, 0, 0);
  car.vx = 18;
  car.vz = 0;
  const res = stepVehiclePhysics(
    car,
    IDLE_INPUT,
    0.03,
    1.0,
    { s: 0, x: 0, z: 0, tx: 0, tz: 1, nx: 1, nz: 0, lateralOffset: 16, distance: 16 },
    9.5,
    14,
    true,
  );
  assert.equal(res.collided, true);
  assert.ok(car.x <= 13.0, 'Car must be clamped inside barrier boundary');
});

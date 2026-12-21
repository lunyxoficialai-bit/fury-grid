import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_PRESETS,
  R34_SPECS,
  clampPercent,
  clampSteeringDeg,
  computeEngineRpm,
  computeUnderglowIntensity,
  getCameraPreset,
  getWheelCenterY,
  getWheelPositions,
  sanitizePersistedState,
} from './carSpecs';

test('tires sit flush on floor y = 0', () => {
  const wheels = getWheelPositions(R34_SPECS);
  const cy = getWheelCenterY(R34_SPECS);
  assert.equal(cy - R34_SPECS.wheelRadius, 0);
  assert.equal(wheels.frontLeft.y - R34_SPECS.wheelRadius, 0);
  assert.equal(wheels.rearRight.y - R34_SPECS.wheelRadius, 0);
});

test('wheelbase matches axle positions', () => {
  const computedWheelbase = R34_SPECS.frontAxleZ - R34_SPECS.rearAxleZ;
  assert.ok(Math.abs(computedWheelbase - R34_SPECS.wheelbase) < 0.001);
});

test('steering and percent clamping enforce bounds', () => {
  assert.equal(clampSteeringDeg(90), 32);
  assert.equal(clampSteeringDeg(-80), -32);
  assert.equal(clampSteeringDeg(NaN), 0);
  assert.equal(clampPercent(150), 100);
  assert.equal(clampPercent(-5), 0);
});

test('camera preset fallback works for unknown id', () => {
  const fallback = getCameraPreset('hero');
  assert.equal(fallback.id, 'hero');
  assert.ok(CAMERA_PRESETS.length >= 8);
});

test('engine rpm scales between idle and redline', () => {
  assert.equal(computeEngineRpm(0), 920);
  assert.equal(computeEngineRpm(100), 8200);
});

test('underglow intensity responds to mode and environment', () => {
  assert.equal(computeUnderglowIntensity('off', 'night'), 0);
  assert.ok(computeUnderglowIntensity('high', 'night') > computeUnderglowIntensity('high', 'day'));
  assert.ok(computeUnderglowIntensity('high', 'day') > computeUnderglowIntensity('low', 'day'));
});

test('sanitizePersistedState rejects invalid values and clamps numbers', () => {
  const cleaned = sanitizePersistedState({
    cameraPreset: 'invalid_preset',
    environmentMode: 'night',
    underglowMode: 'high',
    headlightsOn: true,
    steeringAngle: 120,
    wheelSpinSpeed: -20,
    autoOrbit: 'yes',
  });
  assert.equal(cleaned.cameraPreset, undefined);
  assert.equal(cleaned.environmentMode, 'night');
  assert.equal(cleaned.underglowMode, 'high');
  assert.equal(cleaned.headlightsOn, true);
  assert.equal(cleaned.steeringAngle, 32);
  assert.equal(cleaned.wheelSpinSpeed, 0);
  assert.equal(cleaned.autoOrbit, undefined);
});

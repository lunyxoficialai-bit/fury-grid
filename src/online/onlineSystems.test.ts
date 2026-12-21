import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isValidPilotName,
  lerpAngleRad,
  ONLINE_MAX_PLAYERS,
  sanitizeOnlineInput,
} from '../shared/onlineProtocol';
import {
  getSharedTrackData,
  TRACK_ROAD_HALF_WIDTH,
} from '../shared/trackSpline';
import {
  isValidEmail,
  LoginRateLimiter,
  validatePasswordStrength,
} from './AuthSystem';
import { NetworkInterpolationBuffer } from './NetworkInterpolation';

test('isValidPilotName validates allowed lengths and characters', () => {
  assert.equal(isValidPilotName('R34_Drift').ok, true);
  assert.equal(isValidPilotName('Piloto Brasil').ok, true);
  assert.equal(isValidPilotName('ab').ok, false);
  assert.equal(isValidPilotName('a'.repeat(25)).ok, false);
  assert.equal(isValidPilotName('<script>').ok, false);
  assert.equal(isValidPilotName('user@gmail.com').ok, false);
});

test('sanitizeOnlineInput clamps sequence numbers and strictly accepts booleans', () => {
  const clean = sanitizeOnlineInput({
    seq: -10,
    throttle: 1 as unknown as boolean,
    reverse: false,
    left: 'yes' as unknown as boolean,
    right: false,
    brake: false,
    nitro: true,
  });
  assert.equal(clean.seq, 0);
  assert.equal(clean.throttle, false);
  assert.equal(clean.left, false);
  assert.equal(clean.right, false);
  assert.equal(clean.nitro, true);
});

test('lerpAngleRad wraps cleanly across the -PI / PI boundary', () => {
  const mid = lerpAngleRad(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-4, `Expected near ±PI, got ${mid}`);
});

test('isValidEmail and validatePasswordStrength enforce safe defaults', () => {
  assert.equal(isValidEmail('piloto@gmail.com'), true);
  assert.equal(isValidEmail('sem-arroba.com'), false);
  assert.equal(isValidEmail('piloto@'), false);

  assert.equal(validatePasswordStrength('short1').ok, false);
  assert.equal(validatePasswordStrength('onlyletters').ok, false);
  assert.equal(validatePasswordStrength('123456789').ok, false);
  assert.equal(validatePasswordStrength('FuryGrid2026').ok, true);
});

test('LoginRateLimiter locks after 5 failures and resets on success', () => {
  const limiter = new LoginRateLimiter();
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) {
    assert.equal(limiter.recordFailure(t0).locked, false);
    assert.equal(limiter.check(t0).allowed, true);
  }
  const fifth = limiter.recordFailure(t0);
  assert.equal(fifth.locked, true);
  assert.ok(fifth.retryAfterSec >= 15);
  assert.equal(limiter.check(t0 + 1000).allowed, false);
  assert.equal(limiter.check(t0 + fifth.retryAfterSec * 1000 + 1).allowed, true);

  limiter.recordSuccess();
  assert.equal(limiter.check(t0).allowed, true);
  assert.equal(limiter.recordFailure(t0).locked, false);
});

test('NetworkInterpolationBuffer interpolates smoothly, wraps heading, clamps extrapolation, and removes players', () => {
  const buf = new NetworkInterpolationBuffer();
  buf.push(
    'p1',
    { x: 0, z: 0, heading: Math.PI - 0.1, speed: 20, steering: 0, wheelSpin: 0 },
    1000,
  );
  buf.push(
    'p1',
    { x: 10, z: 20, heading: -Math.PI + 0.1, speed: 20, steering: 0.2, wheelSpin: 10 },
    1100,
  );

  // At render time 1150 with 100ms delay => target 1050 (alpha = 0.5)
  const mid = buf.sample('p1', 1150);
  assert.ok(mid);
  assert.ok(Math.abs(mid.x - 5) < 0.01);
  assert.ok(Math.abs(mid.z - 10) < 0.01);
  assert.ok(Math.abs(Math.abs(mid.heading) - Math.PI) < 0.01);

  // Far future time should clamp extrapolation to <= 120ms beyond 1100
  const ext = buf.sample('p1', 3000);
  assert.ok(ext);
  assert.ok(ext.z < 20 + 20 * 0.25);

  buf.remove('p1');
  assert.equal(buf.sample('p1', 1150), null);
});

test('getSharedTrackData provides 8 checkpoints and 8 unique start grid slots inside corridor', () => {
  const track = getSharedTrackData();
  assert.equal(track.checkpoints.length, 8);
  assert.ok(track.totalLength > 1000);
  assert.ok(TRACK_ROAD_HALF_WIDTH >= 6);

  const slots = new Set<string>();
  for (let i = 0; i < ONLINE_MAX_PLAYERS; i++) {
    const slot = track.getStartGridSlot(i);
    const key = `${slot.x.toFixed(1)}:${slot.z.toFixed(1)}`;
    assert.equal(slots.has(key), false, `Duplicate grid slot at index ${i}`);
    slots.add(key);
    assert.ok(Number.isFinite(slot.heading));
    assert.ok(Math.abs(slot.lateral) < TRACK_ROAD_HALF_WIDTH);
  }
});

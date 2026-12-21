import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRaceAiRoster } from './aiPilots';
import {
  chargeEntryFee,
  claimRaceReward,
  createInitialProgress,
  purchaseVehicle,
  sanitizeProgress,
  selectActiveVehicle,
} from './economy';
import {
  DAILY_MISSIONS,
  MUNDIAL_CONFIG,
  calculateDailyMissionPayout,
  calculateMundialPayout,
} from './missions';
import { VEHICLE_CATALOG, formatFichas, isVehicleEligibleForRace } from './vehicleCatalog';

test('catalog includes R34 free and all 7 purchasable vehicles with exact prices', () => {
  assert.equal(VEHICLE_CATALOG.length, 8);
  const byId = Object.fromEntries(VEHICLE_CATALOG.map((v) => [v.id, v]));
  assert.equal(byId['skyline-r34'].price, 0);
  assert.equal(byId['skyline-r34'].defaultOwned, true);
  assert.equal(byId['supra-mk4'].price, 180_000);
  assert.equal(byId['evo-ix'].price, 220_000);
  assert.equal(byId['gtr-r35'].price, 350_000);
  assert.equal(byId['porsche-gt3rs'].price, 650_000);
  assert.equal(byId['huracan'].price, 900_000);
  assert.equal(byId['mclaren-720s'].price, 1_100_000);
  assert.equal(byId['bugatti-chiron'].price, 2_000_000);
  assert.equal(formatFichas(180_000), 'F 180.000');
  assert.equal(formatFichas(2_000_000), 'F 2.000.000');
  for (const v of VEHICLE_CATALOG) {
    assert.equal(isVehicleEligibleForRace(v), true);
  }
});

test('purchaseVehicle blocks insufficient funds, deducts exact price, and prevents duplicates', () => {
  let p = createInitialProgress();
  // Insufficient balance -> blocked
  const fail = purchaseVehicle(p, 'supra-mk4');
  assert.equal(fail.ok, false);
  assert.equal(fail.message, 'FICHAS INSUFICIENTES');
  assert.equal(fail.progress.balance, 0);

  // Give funds & buy Supra MK4
  p = { ...p, balance: 250_000 };
  const ok = purchaseVehicle(p, 'supra-mk4');
  assert.equal(ok.ok, true);
  assert.equal(ok.progress.balance, 70_000);
  assert.ok(ok.progress.ownedCarIds.includes('supra-mk4'));

  // Duplicate purchase blocked
  const dup = purchaseVehicle(ok.progress, 'supra-mk4');
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'ALREADY_OWNED');
  assert.equal(dup.progress.balance, 70_000);

  // Switching active car only works for owned vehicles
  assert.equal(selectActiveVehicle(ok.progress, 'bugatti-chiron').activeCarId, 'skyline-r34');
  assert.equal(selectActiveVehicle(ok.progress, 'supra-mk4').activeCarId, 'supra-mk4');
});

test('claimRaceReward is idempotent and prevents duplicate payouts', () => {
  const p = createInitialProgress();
  const first = claimRaceReward(p, {
    runId: 'run-abc-1',
    eventType: 'mundial',
    eventTitle: 'MUNDIAL',
    position: 1,
    rewardAmount: MUNDIAL_CONFIG.payouts.first,
    xpAmount: 2500,
    carId: 'skyline-r34',
    totalTimeMs: 92000,
  });
  assert.equal(first.credited, true);
  assert.equal(first.progress.balance, 1_000_000_000);
  assert.ok(first.progress.level >= 2);

  // Replay same runId -> ignored!
  const dup = claimRaceReward(first.progress, {
    runId: 'run-abc-1',
    eventType: 'mundial',
    eventTitle: 'MUNDIAL',
    position: 1,
    rewardAmount: MUNDIAL_CONFIG.payouts.first,
    xpAmount: 2500,
    carId: 'skyline-r34',
    totalTimeMs: 92000,
  });
  assert.equal(dup.credited, false);
  assert.equal(dup.progress.balance, 1_000_000_000);
});

test('daily missions has exactly 10 entries and Mundial pays exclusive official amounts', () => {
  assert.equal(DAILY_MISSIONS.length, 10);
  assert.equal(MUNDIAL_CONFIG.entryFee, 100_000);
  assert.equal(calculateMundialPayout(1, true).fichas, 1_000_000_000);
  assert.equal(calculateMundialPayout(2, true).fichas, 500_000_000);
  assert.equal(calculateMundialPayout(3, true).fichas, 250_000_000);
  assert.equal(calculateMundialPayout(6, true).fichas, 500_000);
  assert.equal(calculateMundialPayout(6, false).fichas, 0);

  const m0 = DAILY_MISSIONS[0];
  assert.equal(calculateDailyMissionPayout(m0, 1, true).fichas, m0.reward);
  assert.equal(chargeEntryFee(createInitialProgress(), MUNDIAL_CONFIG.entryFee).ok, false);
});

test('AI roster creates Piloto 1..7 and honors 30% Bugatti Chiron probability', () => {
  // Force Bugatti roll < 0.30 (after 6 Fisher-Yates shuffle calls, call #7 is the Bugatti roll)
  let seq = 0;
  const rngHit = () => [0.5, 0.4, 0.3, 0.2, 0.1, 0.6, 0.12, 0.2, 0.4][seq++ % 9];
  const hit = buildRaceAiRoster(1.0, rngHit);
  assert.equal(hit.pilots.length, 7);
  assert.deepEqual(
    hit.pilots.map((p) => p.name),
    ['Piloto 1', 'Piloto 2', 'Piloto 3', 'Piloto 4', 'Piloto 5', 'Piloto 6', 'Piloto 7'],
  );
  assert.equal(hit.hasBugatti, true);
  assert.ok(hit.pilots.some((p) => p.carId === 'bugatti-chiron'));

  // Force Bugatti miss >= 0.30
  const rngMiss = () => 0.85;
  const miss = buildRaceAiRoster(1.0, rngMiss);
  assert.equal(miss.hasBugatti, false);
  assert.ok(miss.pilots.every((p) => p.carId !== 'bugatti-chiron'));

  // sanitizeProgress always preserves R34 and non-negative balance
  const san = sanitizeProgress({ balance: -500, ownedCarIds: ['invalid-id'], activeCarId: 'ghost' });
  assert.equal(san.balance, 0);
  assert.ok(san.ownedCarIds.includes('skyline-r34'));
  assert.equal(san.activeCarId, 'skyline-r34');
});

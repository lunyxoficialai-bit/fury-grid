import { VEHICLE_CATALOG, getCatalogVehicle } from './vehicleCatalog';
import type { VehicleModelId } from './vehicleCatalog';

export const PROGRESS_STORAGE_KEY = 'fury_grid_progression_v1';

export interface PurchaseRecord {
  id: string;
  carId: VehicleModelId;
  carName: string;
  pricePaid: number;
  timestamp: number;
}

export interface RaceHistoryRecord {
  runId: string;
  eventType: 'free' | 'daily' | 'mundial';
  eventTitle: string;
  position: number;
  rewardEarned: number;
  xpEarned: number;
  carId: VehicleModelId;
  totalTimeMs: number;
  timestamp: number;
}

export interface PlayerProgress {
  balance: number; // Fichas de Corrida (F)
  ownedCarIds: VehicleModelId[];
  activeCarId: VehicleModelId;
  xp: number;
  level: number;
  wins: number;
  totalRaces: number;
  bestFinishPos: number | null;
  purchaseHistory: PurchaseRecord[];
  raceHistory: RaceHistoryRecord[];
  claimedRunIds: string[]; // Idempotency guard against duplicate payouts
  dailyResetDateKey: string;
}

/**
 * Editable race reward table for free quick races (CORRIDA).
 */
export const QUICK_RACE_REWARDS: Record<number, number> = {
  1: 60_000,
  2: 40_000,
  3: 25_000,
  4: 15_000,
  5: 10_000,
  6: 8_000,
  7: 6_000,
  8: 5_000,
};

export const QUICK_RACE_XP: Record<number, number> = {
  1: 420,
  2: 310,
  3: 240,
  4: 180,
  5: 140,
  6: 110,
  7: 90,
  8: 75,
};

export function getXpForNextLevel(level: number): number {
  return Math.max(1000, level * 1000);
}

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultOwnedCars(): VehicleModelId[] {
  return VEHICLE_CATALOG.filter((v) => v.defaultOwned).map((v) => v.id);
}

export function createInitialProgress(now = new Date()): PlayerProgress {
  const owned = getDefaultOwnedCars();
  return {
    balance: 0, // Matches reference screenshot F 0; starter daily missions are F 0 entry!
    ownedCarIds: owned,
    activeCarId: owned[0] ?? 'skyline-r34',
    xp: 0,
    level: 1,
    wins: 0,
    totalRaces: 0,
    bestFinishPos: null,
    purchaseHistory: [],
    raceHistory: [],
    claimedRunIds: [],
    dailyResetDateKey: getTodayDateKey(now),
  };
}

export function sanitizeProgress(raw: unknown): PlayerProgress {
  const base = createInitialProgress();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<PlayerProgress>;

  const validIds = new Set<string>(VEHICLE_CATALOG.map((v) => v.id));
  const rawOwned = Array.isArray(obj.ownedCarIds)
    ? obj.ownedCarIds.filter((id): id is VehicleModelId => typeof id === 'string' && validIds.has(id))
    : [];
  const ownedSet = new Set<VehicleModelId>([...getDefaultOwnedCars(), ...rawOwned]);
  const ownedCarIds = Array.from(ownedSet);

  const activeCarId =
    typeof obj.activeCarId === 'string' && ownedSet.has(obj.activeCarId as VehicleModelId)
      ? (obj.activeCarId as VehicleModelId)
      : 'skyline-r34';

  const balance =
    typeof obj.balance === 'number' && Number.isFinite(obj.balance) && obj.balance >= 0
      ? Math.floor(obj.balance)
      : 0;

  const xp = typeof obj.xp === 'number' && Number.isFinite(obj.xp) && obj.xp >= 0 ? Math.floor(obj.xp) : 0;
  const level =
    typeof obj.level === 'number' && Number.isFinite(obj.level) && obj.level >= 1
      ? Math.floor(obj.level)
      : 1;

  return {
    balance,
    ownedCarIds,
    activeCarId,
    xp,
    level,
    wins: typeof obj.wins === 'number' && obj.wins >= 0 ? Math.floor(obj.wins) : 0,
    totalRaces: typeof obj.totalRaces === 'number' && obj.totalRaces >= 0 ? Math.floor(obj.totalRaces) : 0,
    bestFinishPos:
      typeof obj.bestFinishPos === 'number' && obj.bestFinishPos >= 1 && obj.bestFinishPos <= 8
        ? Math.floor(obj.bestFinishPos)
        : null,
    purchaseHistory: Array.isArray(obj.purchaseHistory) ? obj.purchaseHistory.slice(0, 60) : [],
    raceHistory: Array.isArray(obj.raceHistory) ? obj.raceHistory.slice(0, 60) : [],
    claimedRunIds: Array.isArray(obj.claimedRunIds)
      ? obj.claimedRunIds.filter((x): x is string => typeof x === 'string').slice(-120)
      : [],
    dailyResetDateKey:
      typeof obj.dailyResetDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dailyResetDateKey)
        ? obj.dailyResetDateKey
        : getTodayDateKey(),
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createInitialProgress();
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export interface PurchaseResult {
  ok: boolean;
  reason?: 'ALREADY_OWNED' | 'INSUFFICIENT_FUNDS' | 'INVALID_CAR';
  message: string;
  progress: PlayerProgress;
}

/**
 * Authoritative purchase handler: ALWAYS reads car price from VEHICLE_CATALOG.
 * Prevents negative balances, duplicate purchases, and UI-manipulated values.
 */
export function purchaseVehicle(
  current: PlayerProgress,
  carId: VehicleModelId,
  now = Date.now(),
): PurchaseResult {
  const car = VEHICLE_CATALOG.find((v) => v.id === carId);
  if (!car) {
    return { ok: false, reason: 'INVALID_CAR', message: 'Veículo inválido.', progress: current };
  }
  if (current.ownedCarIds.includes(car.id)) {
    return { ok: false, reason: 'ALREADY_OWNED', message: 'Veículo já adquirido.', progress: current };
  }
  if (current.balance < car.price) {
    return { ok: false, reason: 'INSUFFICIENT_FUNDS', message: 'FICHAS INSUFICIENTES', progress: current };
  }

  const nextBalance = current.balance - car.price;
  const record: PurchaseRecord = {
    id: `buy-${car.id}-${now}`,
    carId: car.id,
    carName: car.name,
    pricePaid: car.price,
    timestamp: now,
  };

  return {
    ok: true,
    message: `${car.name} adquirido com sucesso!`,
    progress: {
      ...current,
      balance: nextBalance,
      ownedCarIds: [...current.ownedCarIds, car.id],
      purchaseHistory: [record, ...current.purchaseHistory].slice(0, 60),
    },
  };
}

export function selectActiveVehicle(
  current: PlayerProgress,
  carId: VehicleModelId,
): PlayerProgress {
  if (!current.ownedCarIds.includes(carId)) return current;
  return { ...current, activeCarId: carId };
}

export interface EntryFeeResult {
  ok: boolean;
  message: string;
  progress: PlayerProgress;
}

export function chargeEntryFee(current: PlayerProgress, authoritativeFee: number): EntryFeeResult {
  const fee = Math.max(0, Math.floor(authoritativeFee));
  if (fee === 0) return { ok: true, message: 'Entrada confirmada.', progress: current };
  if (current.balance < fee) {
    return { ok: false, message: 'FICHAS INSUFICIENTES', progress: current };
  }
  return {
    ok: true,
    message: 'Inscrição paga.',
    progress: { ...current, balance: current.balance - fee },
  };
}

/**
 * Credits race reward + XP idempotently using runId so reloading or double-firing
 * can NEVER duplicate Fichas payouts.
 */
export function claimRaceReward(
  current: PlayerProgress,
  params: {
    runId: string;
    eventType: 'free' | 'daily' | 'mundial';
    eventTitle: string;
    position: number;
    rewardAmount: number;
    xpAmount: number;
    carId: VehicleModelId;
    totalTimeMs: number;
    timestamp?: number;
  },
): { credited: boolean; progress: PlayerProgress } {
  if (!params.runId || current.claimedRunIds.includes(params.runId)) {
    return { credited: false, progress: current };
  }

  const reward = Math.max(0, Math.floor(params.rewardAmount));
  const xpGain = Math.max(0, Math.floor(params.xpAmount));
  let xp = current.xp + xpGain;
  let level = current.level;
  while (xp >= getXpForNextLevel(level)) {
    xp -= getXpForNextLevel(level);
    level += 1;
  }

  const bestFinishPos =
    current.bestFinishPos === null
      ? params.position
      : Math.min(current.bestFinishPos, params.position);

  const validCarId = getCatalogVehicle(params.carId).id;
  const record: RaceHistoryRecord = {
    runId: params.runId,
    eventType: params.eventType,
    eventTitle: params.eventTitle,
    position: params.position,
    rewardEarned: reward,
    xpEarned: xpGain,
    carId: validCarId,
    totalTimeMs: params.totalTimeMs,
    timestamp: params.timestamp ?? Date.now(),
  };

  return {
    credited: true,
    progress: {
      ...current,
      balance: current.balance + reward,
      xp,
      level,
      wins: params.position === 1 ? current.wins + 1 : current.wins,
      totalRaces: current.totalRaces + 1,
      bestFinishPos,
      raceHistory: [record, ...current.raceHistory].slice(0, 60),
      claimedRunIds: [...current.claimedRunIds, params.runId].slice(-120),
    },
  };
}

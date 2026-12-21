import type { VehicleModelId } from '../core/vehicleCatalog.js';

export const ONLINE_ROOM_NAME = 'fury_race';
export const ONLINE_MAX_PLAYERS = 8;
export const ONLINE_MIN_PLAYERS_TO_START = 2;
export const ONLINE_PREP_COUNTDOWN_SEC = 10;
export const ONLINE_RACE_COUNTDOWN_SEC = 3;
export const ONLINE_RECONNECT_WINDOW_SEC = 20;
export const ONLINE_DEFAULT_LAPS = 3;
export const ONLINE_INPUT_SEND_HZ = 20;
export const ONLINE_SIM_HZ = 30;
export const ONLINE_TRACK_NAME = 'CIRCUITO DE TESTES 01';

/** Official online race rewards calculated exclusively by the server */
export const ONLINE_RACE_REWARDS: Record<number, { fichas: number; xp: number }> = {
  1: { fichas: 120_000, xp: 650 },
  2: { fichas: 75_000, xp: 480 },
  3: { fichas: 50_000, xp: 360 },
  4: { fichas: 32_000, xp: 260 },
  5: { fichas: 24_000, xp: 210 },
  6: { fichas: 18_000, xp: 170 },
  7: { fichas: 14_000, xp: 140 },
  8: { fichas: 10_000, xp: 120 },
};

export type OnlineRoomPhase = 'waiting' | 'prep_countdown' | 'race_countdown' | 'racing' | 'finished';

export interface OnlineInputPayload {
  seq: number;
  throttle: boolean;
  reverse: boolean;
  left: boolean;
  right: boolean;
  brake: boolean;
  nitro: boolean;
}

export interface OnlinePlayerSnapshot {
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
  steering: number;
  wheelSpin: number;
  rpm: number;
  gear: number;
  nitroPercent: number;
  nitroActive: boolean;
  braking: boolean;
  lap: number;
  checkpoint: number;
  progress: number;
  progressPct: number;
  position: number;
  finished: boolean;
  finishTimeMs: number;
  bestLapMs: number;
  lastProcessedSeq: number;
}

export interface OnlineResultEntry {
  userId: string;
  pilotName: string;
  vehicleId: VehicleModelId;
  position: number;
  totalTimeMs: number;
  bestLapMs: number | null;
  lapsCompleted: number;
  rewardFichas: number;
  xpEarned: number;
}

export interface OnlineRoomSnapshot {
  roomId: string;
  runId: string;
  trackName: string;
  phase: OnlineRoomPhase;
  prepCountdownSec: number;
  raceCountdownSec: number;
  totalLaps: number;
  maxPlayers: number;
  raceElapsedMs: number;
  players: OnlinePlayerSnapshot[];
  results: OnlineResultEntry[];
  resultsPersisted: boolean;
  serverTimeMs: number;
}

export interface OnlineServerStatus {
  online: boolean;
  connectedPlayers: number | null;
  activeRooms: number | null;
  checkedAtMs: number;
  message: string;
}

/** Validates untrusted control payloads arriving on the WebSocket server */
export function sanitizeOnlineInput(raw: unknown): OnlineInputPayload {
  if (!raw || typeof raw !== 'object') {
    return { seq: 0, throttle: false, reverse: false, left: false, right: false, brake: false, nitro: false };
  }
  const obj = raw as Record<string, unknown>;
  const seq = typeof obj.seq === 'number' && Number.isFinite(obj.seq) && obj.seq >= 0 ? Math.floor(obj.seq) : 0;
  return {
    seq,
    throttle: obj.throttle === true,
    reverse: obj.reverse === true,
    left: obj.left === true,
    right: obj.right === true,
    brake: obj.brake === true,
    nitro: obj.nitro === true,
  };
}

/** Neutral angle interpolation helper (shortest arc across -PI/+PI) */
export function lerpAngleRad(from: number, to: number, t: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * t;
}

export function isValidPilotName(name: string): { ok: boolean; clean: string; error?: string } {
  const clean = name.trim();
  if (clean.length < 3 || clean.length > 24) {
    return { ok: false, clean, error: 'Nome de piloto deve ter entre 3 e 24 caracteres.' };
  }
  if (!/^[a-zA-Z0-9_À-ÿ -]+$/.test(clean)) {
    return { ok: false, clean, error: 'Use apenas letras, números, espaços, _ ou -.' };
  }
  return { ok: true, clean };
}

import type { VehicleModelId } from '../core/vehicleCatalog';

export interface OnlineRaceHistoryItem {
  raceId: string;
  position: number;
  vehicleId: VehicleModelId;
  totalTimeMs: number;
  bestLapMs: number | null;
  lapsCompleted: number;
  rewardFichas: number;
  xpEarned: number;
  createdAt: string;
}

/**
 * Permanent authenticated player profile loaded from Supabase PostgreSQL.
 * Note: email is strictly private and NEVER broadcast to public race rooms or leaderboards.
 */
export interface OnlinePlayerProfile {
  id: string;
  pilotName: string;
  privateEmail: string;
  emailConfirmed: boolean;
  level: number;
  xp: number;
  balance: number;
  ownedCarIds: VehicleModelId[];
  activeCarId: VehicleModelId;
  wins: number;
  racesPlayed: number;
  bestPosition: number | null;
  createdAt: string;
  recentRaces: OnlineRaceHistoryItem[];
}

import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { VehicleModelId } from '../../src/core/vehicleCatalog.js';
import type { OnlineResultEntry } from '../../src/shared/onlineProtocol.js';

let adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey || /SEU-PROJETO|SUA_CHAVE/i.test(url) || /SUA_CHAVE/i.test(serviceKey)) {
    return null;
  }
  adminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return adminClient;
}

export interface VerifiedPilotRecord {
  userId: string;
  pilotName: string;
  level: number;
  activeCarId: VehicleModelId;
}

const ALLOWED_VEHICLES = new Set<string>([
  'skyline-r34',
  'supra-mk4',
  'evo-ix',
  'gtr-r35',
  'porsche-gt3rs',
  'huracan',
  'mclaren-720s',
  'bugatti-chiron',
]);

/**
 * Loads the player's authoritative profile and verifies they actually own
 * their active car in PostgreSQL (never trusts client-supplied car/name/ID).
 */
export async function loadVerifiedPilot(userId: string): Promise<VerifiedPilotRecord | null> {
  const admin = getSupabaseAdmin();
  if (!admin) return null;

  const [profileRes, ownedRes] = await Promise.all([
    admin.from('profiles').select('id, pilot_name, level, active_car_id').eq('id', userId).single(),
    admin.from('owned_vehicles').select('vehicle_id').eq('user_id', userId),
  ]);

  if (profileRes.error || !profileRes.data) {
    return null;
  }

  const owned = new Set((ownedRes.data ?? []).map((r) => String(r.vehicle_id)));
  owned.add('skyline-r34');

  const requestedCar = String(profileRes.data.active_car_id);
  const safeCar: VehicleModelId =
    ALLOWED_VEHICLES.has(requestedCar) && owned.has(requestedCar)
      ? (requestedCar as VehicleModelId)
      : 'skyline-r34';

  return {
    userId: String(profileRes.data.id),
    pilotName: String(profileRes.data.pilot_name),
    level: Math.max(1, Number(profileRes.data.level ?? 1)),
    activeCarId: safeCar,
  };
}

/**
 * Records official validated online race results and idempotent rewards
 * using the service_role-only PostgreSQL RPC register_race_outcome.
 */
export async function persistRaceResults(params: {
  runId: string;
  trackName: string;
  totalLaps: number;
  startedAtIso: string;
  finishedAtIso: string;
  results: OnlineResultEntry[];
}): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (!admin) return false;
  if (params.results.length === 0) return false;

  const payload = params.results.map((r) => ({
    user_id: r.userId,
    pilot_name: r.pilotName,
    vehicle_id: r.vehicleId,
    position: r.position,
    total_time_ms: Math.round(r.totalTimeMs),
    best_lap_ms: r.bestLapMs !== null ? Math.round(r.bestLapMs) : null,
    laps_completed: r.lapsCompleted,
    reward_fichas: Math.round(r.rewardFichas),
    xp_earned: Math.round(r.xpEarned),
  }));

  const { error } = await admin.rpc('register_race_outcome', {
    p_run_id: params.runId,
    p_track_name: params.trackName,
    p_total_laps: params.totalLaps,
    p_started_at: params.startedAtIso,
    p_finished_at: params.finishedAtIso,
    p_results: payload,
  });

  if (error) {
    console.error('[FURY GRID SERVER] Failed to persist race results:', error.message);
    return false;
  }
  return true;
}

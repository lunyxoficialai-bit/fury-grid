import type { Session } from '@supabase/supabase-js';
import type { VehicleModelId } from '../core/vehicleCatalog';
import type { OnlinePlayerProfile, OnlineRaceHistoryItem } from './PlayerProfile';
import { getSupabaseClient } from './supabaseClient';

const VALID_CAR_IDS = new Set<string>([
  'skyline-r34',
  'supra-mk4',
  'evo-ix',
  'gtr-r35',
  'porsche-gt3rs',
  'huracan',
  'mclaren-720s',
  'bugatti-chiron',
]);

function safeCarId(id: unknown): VehicleModelId {
  return typeof id === 'string' && VALID_CAR_IDS.has(id) ? (id as VehicleModelId) : 'skyline-r34';
}

/**
 * Loads the authenticated player's full profile, wallet, owned cars, stats, and recent races
 * directly from Supabase PostgreSQL (protected by RLS).
 */
export async function fetchOnlineProfile(session: Session): Promise<OnlinePlayerProfile | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const userId = session.user.id;
  const [profileRes, walletRes, ownedRes, statsRes, historyRes] = await Promise.all([
    client.from('profiles').select('id, pilot_name, level, xp, active_car_id, created_at').eq('id', userId).single(),
    client.from('wallets').select('balance').eq('user_id', userId).single(),
    client.from('owned_vehicles').select('vehicle_id').eq('user_id', userId),
    client.from('player_stats').select('wins, races_played, best_position').eq('user_id', userId).single(),
    client
      .from('race_results')
      .select('race_id, position, vehicle_id, total_time_ms, best_lap_ms, laps_completed, reward_fichas, xp_earned, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  if (profileRes.error || !profileRes.data) {
    return null;
  }

  const ownedIds = (ownedRes.data ?? []).map((r) => safeCarId(r.vehicle_id));
  if (!ownedIds.includes('skyline-r34')) ownedIds.unshift('skyline-r34');

  const recentRaces: OnlineRaceHistoryItem[] = (historyRes.data ?? []).map((row) => ({
    raceId: String(row.race_id),
    position: Number(row.position),
    vehicleId: safeCarId(row.vehicle_id),
    totalTimeMs: Number(row.total_time_ms),
    bestLapMs: row.best_lap_ms !== null ? Number(row.best_lap_ms) : null,
    lapsCompleted: Number(row.laps_completed),
    rewardFichas: Number(row.reward_fichas),
    xpEarned: Number(row.xp_earned),
    createdAt: String(row.created_at),
  }));

  return {
    id: String(profileRes.data.id),
    pilotName: String(profileRes.data.pilot_name),
    privateEmail: session.user.email ?? '',
    emailConfirmed: Boolean(session.user.email_confirmed_at),
    level: Number(profileRes.data.level ?? 1),
    xp: Number(profileRes.data.xp ?? 0),
    balance: Number(walletRes.data?.balance ?? 0),
    ownedCarIds: ownedIds,
    activeCarId: safeCarId(profileRes.data.active_car_id),
    wins: Number(statsRes.data?.wins ?? 0),
    racesPlayed: Number(statsRes.data?.races_played ?? 0),
    bestPosition: statsRes.data?.best_position !== null && statsRes.data?.best_position !== undefined
      ? Number(statsRes.data.best_position)
      : null,
    createdAt: String(profileRes.data.created_at),
    recentRaces,
  };
}

/** Server-validated purchase via PostgreSQL SECURITY DEFINER RPC (zero direct balance edits!) */
export async function purchaseVehicleOnline(
  vehicleId: VehicleModelId,
): Promise<{ ok: boolean; newBalance?: number; message: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, message: 'Supabase não configurado.' };

  const { data, error } = await client.rpc('purchase_vehicle', { p_vehicle_id: vehicleId });
  if (error) {
    return { ok: false, message: error.message || 'Não foi possível concluir a compra.' };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return {
    ok: true,
    newBalance: row ? Number(row.new_balance) : undefined,
    message: 'Veículo adquirido na sua conta online!',
  };
}

/** Server-validated vehicle selection via RPC verifying ownership */
export async function selectVehicleOnline(
  vehicleId: VehicleModelId,
): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, message: 'Supabase não configurado.' };

  const { error } = await client.rpc('select_active_vehicle', { p_vehicle_id: vehicleId });
  if (error) {
    return { ok: false, message: error.message || 'Não foi possível selecionar o veículo.' };
  }
  return { ok: true, message: 'Veículo online atualizado!' };
}

/** Server-validated pilot name update (checks case-insensitive uniqueness) */
export async function updatePilotNameOnline(
  pilotName: string,
): Promise<{ ok: boolean; pilotName?: string; message: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, message: 'Supabase não configurado.' };

  const { data, error } = await client.rpc('update_pilot_name', { p_pilot_name: pilotName });
  if (error) {
    return { ok: false, message: error.message || 'Não foi possível atualizar o nome de piloto.' };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return {
    ok: true,
    pilotName: row ? String(row.pilot_name) : pilotName.trim(),
    message: 'Nome de piloto atualizado!',
  };
}

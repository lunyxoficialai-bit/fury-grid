import { VEHICLE_CATALOG, getCatalogVehicle } from './vehicleCatalog';
import type { VehicleModelId } from './vehicleCatalog';

export type DrivingPersonality = 'Agressivo' | 'Técnico' | 'Equilibrado' | 'Defensivo' | 'Veloz';

export interface AiPilotProfile {
  id: string;
  name: string;
  personality: DrivingPersonality;
  skill: number;           // 0.72..0.98
  maxSpeedBase: number;    // m/s scaled with car stats & mission difficulty
  accelRating: number;     // 0.75..1.15
  brakingRating: number;   // 0.8..1.2
  aggression: number;      // 0..1 willingness to overtake/defend
  cornerPrecision: number; // 0.75..1.0 higher = tighter apex & cleaner braking
  overtaking: number;      // 0..1 lateral responsiveness
  nitroStrategy: number;   // 0..1 straight-line boost frequency
  errorChance: number;     // occasional subtle wide-line or lift error
  carId: VehicleModelId;
}

export const BUGATTI_SPAWN_CHANCE = 0.30; // Exact 30% chance per race

const BASE_PILOTS: Array<Omit<AiPilotProfile, 'carId'>> = [
  {
    id: 'ai-1',
    name: 'Piloto 1',
    personality: 'Veloz',
    skill: 0.96,
    maxSpeedBase: 55.5,
    accelRating: 1.08,
    brakingRating: 1.12,
    aggression: 0.84,
    cornerPrecision: 0.94,
    overtaking: 0.88,
    nitroStrategy: 0.82,
    errorChance: 0.04,
  },
  {
    id: 'ai-2',
    name: 'Piloto 2',
    personality: 'Técnico',
    skill: 0.92,
    maxSpeedBase: 53.5,
    accelRating: 1.03,
    brakingRating: 1.15,
    aggression: 0.62,
    cornerPrecision: 0.97,
    overtaking: 0.76,
    nitroStrategy: 0.72,
    errorChance: 0.05,
  },
  {
    id: 'ai-3',
    name: 'Piloto 3',
    personality: 'Agressivo',
    skill: 0.89,
    maxSpeedBase: 52.0,
    accelRating: 1.02,
    brakingRating: 1.02,
    aggression: 0.94,
    cornerPrecision: 0.86,
    overtaking: 0.92,
    nitroStrategy: 0.88,
    errorChance: 0.09,
  },
  {
    id: 'ai-4',
    name: 'Piloto 4',
    personality: 'Equilibrado',
    skill: 0.86,
    maxSpeedBase: 50.5,
    accelRating: 0.98,
    brakingRating: 1.04,
    aggression: 0.58,
    cornerPrecision: 0.9,
    overtaking: 0.7,
    nitroStrategy: 0.64,
    errorChance: 0.08,
  },
  {
    id: 'ai-5',
    name: 'Piloto 5',
    personality: 'Defensivo',
    skill: 0.83,
    maxSpeedBase: 48.8,
    accelRating: 0.94,
    brakingRating: 1.06,
    aggression: 0.42,
    cornerPrecision: 0.88,
    overtaking: 0.58,
    nitroStrategy: 0.56,
    errorChance: 0.1,
  },
  {
    id: 'ai-6',
    name: 'Piloto 6',
    personality: 'Agressivo',
    skill: 0.80,
    maxSpeedBase: 47.4,
    accelRating: 0.92,
    brakingRating: 0.96,
    aggression: 0.86,
    cornerPrecision: 0.82,
    overtaking: 0.8,
    nitroStrategy: 0.76,
    errorChance: 0.12,
  },
  {
    id: 'ai-7',
    name: 'Piloto 7',
    personality: 'Equilibrado',
    skill: 0.76,
    maxSpeedBase: 45.8,
    accelRating: 0.88,
    brakingRating: 0.94,
    aggression: 0.5,
    cornerPrecision: 0.84,
    overtaking: 0.62,
    nitroStrategy: 0.5,
    errorChance: 0.14,
  },
];

/**
 * Generates the 7 AI pilot profiles for a single race.
 * Rolls the EXACT 30% chance ONCE per race for a Bugatti Chiron to appear among opponents.
 */
export function buildRaceAiRoster(
  difficultyScale = 1.0,
  rng: () => number = Math.random,
): { pilots: AiPilotProfile[]; hasBugatti: boolean } {
  const nonBugattiCars: VehicleModelId[] = VEHICLE_CATALOG.filter(
    (v) => v.id !== 'bugatti-chiron',
  ).map((v) => v.id);

  // Shuffle eligible non-Bugatti cars deterministically using rng
  const shuffled = [...nonBugattiCars];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Exact 30% Bugatti spawn roll calculated ONCE per race!
  const hasBugatti = rng() < BUGATTI_SPAWN_CHANCE;
  const bugattiIndex = hasBugatti ? Math.floor(rng() * Math.min(3, BASE_PILOTS.length)) : -1;

  const pilots: AiPilotProfile[] = BASE_PILOTS.map((p, idx) => {
    const carId: VehicleModelId =
      idx === bugattiIndex ? 'bugatti-chiron' : shuffled[idx % shuffled.length];
    const carSpec = getCatalogVehicle(carId);
    // Authentic car advantage blended gently with pilot skill & mission difficulty
    const carSpeedScale = carSpec.stats.topSpeedMs / 82.0;
    return {
      ...p,
      carId,
      maxSpeedBase: Math.max(38, p.maxSpeedBase * difficultyScale * (0.72 + carSpeedScale * 0.28)),
      accelRating: p.accelRating * (0.75 + carSpec.stats.accelFactor * 0.25),
    };
  });

  return { pilots, hasBugatti };
}

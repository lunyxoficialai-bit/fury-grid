import { getTodayDateKey } from './economy';
import type { VehicleCategory } from './vehicleCatalog';

export type MissionDifficulty = 'Fácil' | 'Médio' | 'Difícil' | 'Extremo';

export type MissionModeType =
  | 'sprint'
  | 'circuit'
  | 'endurance'
  | 'overtake'
  | 'checkpoints'
  | 'highspeed'
  | 'precision'
  | 'rival';

export interface DailyMissionConfig {
  id: string;
  name: string;
  description: string;
  modeType: MissionModeType;
  modeLabel: string;
  difficulty: MissionDifficulty;
  aiDifficultyScale: number; // 0.85 easy -> 1.16 extreme
  entryFee: number;          // In F
  reward: number;            // Primary win reward in F (scales smoothly for P2/P3)
  xpReward: number;
  laps: number;
  opponentsCount: number;    // Always 7 (+ player = 8)
  allowedCategories: VehicleCategory[];
  winCondition: string;
  targetPosition: number;    // Minimum finishing position for full mission reward
}

/**
 * Editable central table of EXACTLY 10 Daily Missions on Circuito de Testes 01.
 * Starter missions have F 0 entry so players starting at F 0 can progress immediately.
 */
export const DAILY_MISSIONS: ReadonlyArray<DailyMissionConfig> = [
  {
    id: 'daily-sprint-01',
    name: 'Sprint de Abertura',
    description: 'Arrancada explosiva de 1 volta no Circuito de Testes 01.',
    modeType: 'sprint',
    modeLabel: 'Sprint',
    difficulty: 'Fácil',
    aiDifficultyScale: 0.84,
    entryFee: 0,
    reward: 45_000,
    xpReward: 240,
    laps: 1,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Chegar entre os 3 primeiros',
    targetPosition: 3,
  },
  {
    id: 'daily-circuit-02',
    name: 'Circuito Clássico',
    description: 'Corrida completa de 2 voltas com ritmo constante nas curvas.',
    modeType: 'circuit',
    modeLabel: 'Circuito',
    difficulty: 'Fácil',
    aiDifficultyScale: 0.88,
    entryFee: 0,
    reward: 70_000,
    xpReward: 320,
    laps: 2,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Vencer ou ficar no pódio (Top 3)',
    targetPosition: 3,
  },
  {
    id: 'daily-overtake-03',
    name: 'Caça às Posições',
    description: 'Largada do fim do pelotão. Suba no ranking em 2 voltas limpas.',
    modeType: 'overtake',
    modeLabel: 'Ultrapassagem',
    difficulty: 'Médio',
    aiDifficultyScale: 0.94,
    entryFee: 10_000,
    reward: 95_000,
    xpReward: 380,
    laps: 2,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Terminar em 2º lugar ou superior',
    targetPosition: 2,
  },
  {
    id: 'daily-checkpoints-04',
    name: 'Rota de Checkpoints',
    description: 'Acerte todos os portais do circuito mantendo velocidade alta.',
    modeType: 'checkpoints',
    modeLabel: 'Checkpoints',
    difficulty: 'Médio',
    aiDifficultyScale: 0.95,
    entryFee: 15_000,
    reward: 115_000,
    xpReward: 420,
    laps: 2,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Terminar entre os 2 primeiros',
    targetPosition: 2,
  },
  {
    id: 'daily-speed-05',
    name: 'Reta de Alta Velocidade',
    description: 'Explore o nitro na reta principal para bater os rivais velozes.',
    modeType: 'highspeed',
    modeLabel: 'Alta Velocidade',
    difficulty: 'Médio',
    aiDifficultyScale: 0.98,
    entryFee: 20_000,
    reward: 140_000,
    xpReward: 460,
    laps: 2,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Conquistar o 1º lugar',
    targetPosition: 1,
  },
  {
    id: 'daily-precision-06',
    name: 'Pilotagem de Precisão',
    description: 'Domine o S rápido e o hairpin técnico em 3 voltas intensas.',
    modeType: 'precision',
    modeLabel: 'Precisão',
    difficulty: 'Médio',
    aiDifficultyScale: 1.0,
    entryFee: 25_000,
    reward: 165_000,
    xpReward: 500,
    laps: 3,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Terminar entre os 2 primeiros',
    targetPosition: 2,
  },
  {
    id: 'daily-endurance-07',
    name: 'Desafio de Resistência',
    description: 'Corrida longa de 3 voltas exigindo constância e gestão do nitro.',
    modeType: 'endurance',
    modeLabel: 'Múltiplas Voltas',
    difficulty: 'Difícil',
    aiDifficultyScale: 1.04,
    entryFee: 30_000,
    reward: 210_000,
    xpReward: 620,
    laps: 3,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Conquistar o 1º lugar',
    targetPosition: 1,
  },
  {
    id: 'daily-rival-08',
    name: 'Duelo de Elite',
    description: 'Sete pilotos em ritmo agressivo disputando cada centímetro.',
    modeType: 'rival',
    modeLabel: 'Rivais Difíceis',
    difficulty: 'Difícil',
    aiDifficultyScale: 1.08,
    entryFee: 35_000,
    reward: 250_000,
    xpReward: 680,
    laps: 3,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Conquistar o 1º lugar',
    targetPosition: 1,
  },
  {
    id: 'daily-sprint-09',
    name: 'Sprint Notório',
    description: 'Volta única no limite absoluto contra carros de alta potência.',
    modeType: 'sprint',
    modeLabel: 'Sprint',
    difficulty: 'Extremo',
    aiDifficultyScale: 1.12,
    entryFee: 40_000,
    reward: 280_000,
    xpReward: 740,
    laps: 1,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Vencer em 1º lugar',
    targetPosition: 1,
  },
  {
    id: 'daily-circuit-10',
    name: 'Grande Prova Diária',
    description: 'O desafio máximo do dia: 3 voltas com grid feroz e prêmio alto.',
    modeType: 'endurance',
    modeLabel: 'Circuito Elite',
    difficulty: 'Extremo',
    aiDifficultyScale: 1.15,
    entryFee: 50_000,
    reward: 350_000,
    xpReward: 900,
    laps: 3,
    opponentsCount: 7,
    allowedCategories: ['sports', 'supercar', 'hypercar'],
    winCondition: 'Vencer em 1º lugar',
    targetPosition: 1,
  },
];

/**
 * Official MUNDIAL International Championship Configuration.
 * Exclusive payouts (do not stack).
 */
export const MUNDIAL_CONFIG = {
  id: 'mundial-championship',
  name: 'MUNDIAL',
  subtitle: 'Campeonato Internacional Fury Grid',
  description:
    'A maior prova oficial do Fury Grid. Enfrente 7 pilotos de elite em 3 voltas no Circuito de Testes 01 pela premiação bilionária em Fichas de Corrida.',
  entryFee: 100_000,
  laps: 3,
  opponentsCount: 7,
  raceTypeLabel: 'Campeonato Internacional · 3 Voltas',
  allowedCategories: ['sports', 'supercar', 'hypercar'] as VehicleCategory[],
  payouts: {
    first: 1_000_000_000,
    second: 500_000_000,
    third: 250_000_000,
    participation: 500_000,
  },
  xpRewards: {
    first: 2500,
    second: 1600,
    third: 1100,
    participation: 450,
  },
} as const;

export function calculateMundialPayout(position: number, finishedRace: boolean): {
  fichas: number;
  xp: number;
} {
  if (!finishedRace) return { fichas: 0, xp: 0 };
  if (position === 1) return { fichas: MUNDIAL_CONFIG.payouts.first, xp: MUNDIAL_CONFIG.xpRewards.first };
  if (position === 2) return { fichas: MUNDIAL_CONFIG.payouts.second, xp: MUNDIAL_CONFIG.xpRewards.second };
  if (position === 3) return { fichas: MUNDIAL_CONFIG.payouts.third, xp: MUNDIAL_CONFIG.xpRewards.third };
  return { fichas: MUNDIAL_CONFIG.payouts.participation, xp: MUNDIAL_CONFIG.xpRewards.participation };
}

export function calculateDailyMissionPayout(
  mission: DailyMissionConfig,
  position: number,
  finishedRace: boolean,
): { fichas: number; xp: number; accomplished: boolean } {
  if (!finishedRace) return { fichas: 0, xp: 0, accomplished: false };
  if (position <= mission.targetPosition) {
    return { fichas: mission.reward, xp: mission.xpReward, accomplished: true };
  }
  // Consolation reward for finishing cleanly below target
  const frac = position <= 3 ? 0.45 : position <= 5 ? 0.25 : 0.12;
  return {
    fichas: Math.round(mission.reward * frac),
    xp: Math.round(mission.xpReward * 0.45),
    accomplished: false,
  };
}

/**
 * Computes time remaining until local 00:00 daily mission rollover.
 */
export function getCountdownToMidnight(now = new Date()): string {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, next.getTime() - now.getTime());
  const h = Math.floor(diffMs / 3_600_000);
  const m = Math.floor((diffMs % 3_600_000) / 60_000);
  const s = Math.floor((diffMs % 60_000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getActiveDailyMissions(dateKey = getTodayDateKey()): ReadonlyArray<DailyMissionConfig> {
  // Always returns exactly 10 available missions daily; deterministic order keyed by dateKey
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) | 0;
  }
  // Keep starter F 0 missions near the top so new players always see free entry options first
  void hash;
  return DAILY_MISSIONS;
}

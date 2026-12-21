export type AppMode = 'lobby' | 'race' | 'online_race';

export type RacePhase = 'countdown' | 'racing' | 'paused' | 'finished';

export interface RaceInputState {
  throttle: boolean; // W / ArrowUp
  reverse: boolean;  // S / ArrowDown
  left: boolean;     // A / ArrowLeft
  right: boolean;    // D / ArrowRight
  brake: boolean;    // Space
  nitro: boolean;    // ShiftLeft / ShiftRight
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = facing +Z
  speed: number;   // m/s signed (positive forward, negative reverse)
  vx: number;      // world velocity X
  vz: number;      // world velocity Z
  steering: number; // radians front wheel angle
  wheelSpin: number; // cumulative radians
  rpm: number;
  gear: number;    // -1 = R, 0 = N, 1..6 forward
  pitch: number;   // visual body pitch (rad)
  roll: number;    // visual body roll (rad)
  suspensionY: number; // subtle vertical bounce offset
  slipFactor: number;  // 0..1 tire drift/screech intensity
  nitroActive: boolean;
  absActive: boolean;
  espActive: boolean;
  tcsActive: boolean;
  justShifted: boolean;
  collisionImpulse: number; // 0..1 impact burst for audio/shake
}

export interface TrackCheckpoint {
  index: number;
  s: number; // normalized spline t in [0, 1)
  x: number;
  z: number;
  tx: number; // unit tangent X
  tz: number; // unit tangent Z
  nx: number; // unit right normal X
  nz: number; // unit right normal Z
  halfWidth: number;
}

export interface TrackPointSample {
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  lateralOffset: number; // signed distance from centerline (+ right)
  distance: number;
}

export interface RacerRankingItem {
  id: string;
  name: string;
  carName: string;
  isPlayer: boolean;
  position: number;
  progress: number; // total laps + fraction
  progressPct: number; // 0..100 display
  color: string;
  lap: number;
  finished: boolean;
}

export interface ProjectedBeacon {
  visible: boolean;
  screenX: number; // 0..1 normalized viewport
  screenY: number; // 0..1 normalized viewport
  distanceMeters: number;
  checkpointIndex: number;
  isFinishLine: boolean;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapRacer {
  id: string;
  x: number;
  z: number;
  heading: number;
  isPlayer: boolean;
  color: string;
}

export interface RaceFinishSummary {
  runId?: string;
  eventType?: 'free' | 'daily' | 'mundial';
  eventTitle?: string;
  position: number;
  totalTimeMs: number;
  bestLapMs: number | null;
  lapTimesMs: number[];
  standings: RacerRankingItem[];
  rewardEarned?: number;
  xpEarned?: number;
  missionAccomplished?: boolean;
}

export interface RaceHudSnapshot {
  phase: RacePhase;
  countdownLabel: string; // '3', '2', '1', 'GO!', ''
  speedKmh: number;
  rpm: number;
  gearLabel: string;
  nitroPercent: number;
  nitroActive: boolean;
  absActive: boolean;
  espActive: boolean;
  tcsActive: boolean;
  progressPercent: number;
  elapsedMs: number;
  currentLap: number;
  totalLaps: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  lapDeltaMs: number | null;
  ranking: RacerRankingItem[];
  playerPosition: number;
  beacon: ProjectedBeacon;
  input: RaceInputState;
  playerPos: { x: number; z: number; heading: number };
  minimapRacers: MinimapRacer[];
  finishSummary: RaceFinishSummary | null;
}

export const TOTAL_LAPS = 3;
export const MAX_RPM = 8400;
export const REDLINE_RPM = 7400;
export const IDLE_RPM = 950;

import { Room } from 'colyseus';
import type { Client } from 'colyseus';
import { getCatalogVehicle } from '../../src/core/vehicleCatalog.js';
import {
  ONLINE_DEFAULT_LAPS,
  ONLINE_MAX_PLAYERS,
  ONLINE_MIN_PLAYERS_TO_START,
  ONLINE_PREP_COUNTDOWN_SEC,
  ONLINE_RACE_COUNTDOWN_SEC,
  ONLINE_RACE_REWARDS,
  ONLINE_RECONNECT_WINDOW_SEC,
  ONLINE_SIM_HZ,
  ONLINE_TRACK_NAME,
  sanitizeOnlineInput,
} from '../../src/shared/onlineProtocol.js';
import type {
  OnlineResultEntry,
  OnlineRoomPhase,
  OnlineRoomSnapshot,
} from '../../src/shared/onlineProtocol.js';
import { getSharedTrackData } from '../../src/shared/trackSpline.js';
import type { SharedTrackData } from '../../src/shared/trackSpline.js';
import { authenticateSocketJoin } from './auth.js';
import type { VerifiedPilotRecord } from './db.js';
import { persistRaceResults } from './db.js';
import { resolveCarCollisions, stepServerRacer } from './physics.js';
import type { ServerRacerState } from './physics.js';

// Global tracker preventing the same account from opening duplicate live slots
const activeAccountRooms = new Map<string, string>();
let totalConnectedHumans = 0;

export function getRealServerMetrics(): { connectedPlayers: number } {
  return { connectedPlayers: totalConnectedHumans };
}

export class RaceRoom extends Room {
  public maxClients = ONLINE_MAX_PLAYERS;
  private track: SharedTrackData = getSharedTrackData();
  private racers = new Map<string, ServerRacerState>();
  private userToSession = new Map<string, string>();
  private phase: OnlineRoomPhase = 'waiting';
  private prepCountdownSec = ONLINE_PREP_COUNTDOWN_SEC;
  private raceCountdownSec = ONLINE_RACE_COUNTDOWN_SEC;
  private raceElapsedMs = 0;
  private totalLaps = ONLINE_DEFAULT_LAPS;
  private runId = '';
  private startedAtIso = '';
  private results: OnlineResultEntry[] = [];
  private resultsPersisted = false;
  private simAccum = 0;
  private broadcastAccum = 0;

  onCreate(): void {
    this.autoDispose = true;
    this.runId = `mp-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

    this.onMessage('input', (client, raw) => {
      const r = this.racers.get(client.sessionId);
      if (!r || r.finished) return;
      const clean = sanitizeOnlineInput(raw);
      if (clean.seq >= r.lastProcessedSeq) {
        r.input = clean;
        r.lastProcessedSeq = clean.seq;
      }
    });

    this.onMessage('ping', (client, payload: { clientTimeMs?: number }) => {
      const clientTimeMs =
        payload && typeof payload.clientTimeMs === 'number' ? payload.clientTimeMs : Date.now();
      const r = this.racers.get(client.sessionId);
      if (r && clientTimeMs > 0) {
        const rough = Date.now() - clientTimeMs;
        if (rough >= 0 && rough < 5000) r.pingMs = Math.round(rough);
      }
      client.send('pong', { clientTimeMs });
    });

    this.setSimulationInterval((deltaMs) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
      this.stepRoom(dt);
    }, 1000 / ONLINE_SIM_HZ);
  }

  async onAuth(_client: Client, options: unknown): Promise<VerifiedPilotRecord> {
    const pilot = await authenticateSocketJoin(options);

    // Block duplicate active sessions for the same account
    const existingRoomId = activeAccountRooms.get(pilot.userId);
    if (existingRoomId && existingRoomId !== this.roomId) {
      throw new Error('Esta conta já está conectada em outra corrida ativa.');
    }
    if (this.userToSession.has(pilot.userId)) {
      throw new Error('Esta conta já está presente nesta sala.');
    }
    if (this.phase === 'racing' || this.phase === 'finished') {
      throw new Error('Esta corrida já está em andamento. Tente novamente em instantes.');
    }

    return pilot;
  }

  onJoin(client: Client, _options: unknown, auth?: VerifiedPilotRecord): void {
    if (!auth) {
      client.leave(4001);
      return;
    }

    const usedSlots = new Set(Array.from(this.racers.values()).map((r) => r.gridSlot));
    let slot = 0;
    while (usedSlots.has(slot) && slot < ONLINE_MAX_PLAYERS) slot++;
    const gridPose = this.track.getStartGridSlot(slot);
    const carInfo = getCatalogVehicle(auth.activeCarId);

    const racer: ServerRacerState = {
      sessionId: client.sessionId,
      userId: auth.userId,
      pilotName: auth.pilotName,
      level: auth.level,
      vehicleId: auth.activeCarId,
      color: carInfo.primaryColor,
      gridSlot: slot,
      connected: true,
      reconnecting: false,
      pingMs: 0,
      x: gridPose.x,
      z: gridPose.z,
      heading: gridPose.heading,
      speed: 0,
      vx: 0,
      vz: 0,
      steering: 0,
      wheelSpin: 0,
      rpm: 950,
      gear: 1,
      nitroPercent: 100,
      nitroActive: false,
      nitroExhaustedLock: false,
      braking: false,
      lap: 1,
      nextCheckpoint: 1,
      hintS: 0.99,
      progress: -0.01 - slot * 0.001,
      progressPct: 0,
      position: slot + 1,
      finished: false,
      finishTimeMs: 0,
      lapStartMs: 0,
      bestLapMs: 0,
      lastProcessedSeq: 0,
      input: { seq: 0, throttle: false, reverse: false, left: false, right: false, brake: false, nitro: false },
    };

    this.racers.set(client.sessionId, racer);
    this.userToSession.set(auth.userId, client.sessionId);
    activeAccountRooms.set(auth.userId, this.roomId);
    totalConnectedHumans += 1;

    if (this.phase === 'waiting' && this.connectedCount() >= ONLINE_MIN_PLAYERS_TO_START) {
      this.phase = 'prep_countdown';
      this.prepCountdownSec = ONLINE_PREP_COUNTDOWN_SEC;
    }

    this.broadcastState();
  }

  async onLeave(client: Client, code?: number): Promise<void> {
    const consented = code === 1000 || code === 4000;
    const racer = this.racers.get(client.sessionId);
    if (!racer) return;

    racer.connected = false;
    totalConnectedHumans = Math.max(0, totalConnectedHumans - 1);

    if (!consented && this.phase !== 'finished') {
      racer.reconnecting = true;
      this.broadcastState();
      try {
        await this.allowReconnection(client, ONLINE_RECONNECT_WINDOW_SEC);
        racer.connected = true;
        racer.reconnecting = false;
        totalConnectedHumans += 1;
        this.broadcastState();
        return;
      } catch {
        // Reconnection window expired (20 s)
      }
    }

    this.racers.delete(client.sessionId);
    if (this.userToSession.get(racer.userId) === client.sessionId) {
      this.userToSession.delete(racer.userId);
    }
    if (activeAccountRooms.get(racer.userId) === this.roomId) {
      activeAccountRooms.delete(racer.userId);
    }

    if (this.phase === 'prep_countdown' && this.connectedCount() < ONLINE_MIN_PLAYERS_TO_START) {
      this.phase = 'waiting';
      this.prepCountdownSec = ONLINE_PREP_COUNTDOWN_SEC;
    }

    this.broadcastState();
  }

  onDispose(): void {
    for (const r of this.racers.values()) {
      if (r.connected) {
        totalConnectedHumans = Math.max(0, totalConnectedHumans - 1);
      }
      if (activeAccountRooms.get(r.userId) === this.roomId) {
        activeAccountRooms.delete(r.userId);
      }
    }
    this.racers.clear();
    this.userToSession.clear();
  }

  private connectedCount(): number {
    let n = 0;
    for (const r of this.racers.values()) {
      if (r.connected) n++;
    }
    return n;
  }

  private stepRoom(dt: number): void {
    const racerList = Array.from(this.racers.values());

    if (this.phase === 'prep_countdown') {
      if (this.connectedCount() < ONLINE_MIN_PLAYERS_TO_START) {
        this.phase = 'waiting';
        this.prepCountdownSec = ONLINE_PREP_COUNTDOWN_SEC;
      } else {
        this.prepCountdownSec = Math.max(0, this.prepCountdownSec - dt);
        if (this.prepCountdownSec <= 0) {
          this.phase = 'race_countdown';
          this.raceCountdownSec = ONLINE_RACE_COUNTDOWN_SEC;
          this.lock().catch(() => undefined);
          // Place all real participants cleanly on the starting grid
          racerList.forEach((r, idx) => {
            r.gridSlot = idx;
            const slot = this.track.getStartGridSlot(idx);
            r.x = slot.x;
            r.z = slot.z;
            r.heading = slot.heading;
            r.speed = 0;
            r.vx = 0;
            r.vz = 0;
            r.lap = 1;
            r.nextCheckpoint = 1;
            r.progress = -0.01 - idx * 0.001;
            r.progressPct = 0;
            r.finished = false;
            r.finishTimeMs = 0;
            r.bestLapMs = 0;
            r.nitroPercent = 100;
            r.nitroExhaustedLock = false;
          });
        }
      }
    } else if (this.phase === 'race_countdown') {
      this.raceCountdownSec = Math.max(0, this.raceCountdownSec - dt);
      if (this.raceCountdownSec <= 0) {
        this.phase = 'racing';
        this.raceElapsedMs = 0;
        this.startedAtIso = new Date().toISOString();
        racerList.forEach((r) => {
          r.lapStartMs = 0;
        });
      }
    } else if (this.phase === 'racing') {
      this.raceElapsedMs += dt * 1000;
      for (const r of racerList) {
        stepServerRacer(r, dt, this.track, true, this.totalLaps, this.raceElapsedMs);
      }
      resolveCarCollisions(racerList);

      // Update live ranking strictly by authoritative server state
      const sorted = [...racerList].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
      });
      sorted.forEach((r, idx) => {
        r.position = idx + 1;
      });

      const allFinished = racerList.length > 0 && racerList.every((r) => r.finished || !r.connected);
      if (allFinished) {
        this.finalizeRace(sorted);
      }
    }

    this.simAccum += dt;
    this.broadcastAccum += dt;
    if (this.broadcastAccum >= 1 / 20) {
      this.broadcastAccum = 0;
      this.broadcastState();
    }
  }

  private finalizeRace(sorted: ServerRacerState[]): void {
    if (this.phase === 'finished') return;
    this.phase = 'finished';

    const finishedAtIso = new Date().toISOString();
    this.results = sorted.map((r, idx) => {
      const pos = idx + 1;
      const reward = ONLINE_RACE_REWARDS[pos] ?? ONLINE_RACE_REWARDS[8];
      return {
        userId: r.userId,
        pilotName: r.pilotName,
        vehicleId: r.vehicleId,
        position: pos,
        totalTimeMs: r.finished ? r.finishTimeMs : Math.round(this.raceElapsedMs),
        bestLapMs: r.bestLapMs > 0 ? r.bestLapMs : null,
        lapsCompleted: r.finished ? this.totalLaps : Math.max(0, r.lap - 1),
        rewardFichas: r.finished ? reward.fichas : Math.round(reward.fichas * 0.25),
        xpEarned: r.finished ? reward.xp : Math.round(reward.xp * 0.25),
      };
    });

    this.broadcastState();

    // Persist authoritative results once (idempotent RPC via service_role)
    void persistRaceResults({
      runId: this.runId,
      trackName: ONLINE_TRACK_NAME,
      totalLaps: this.totalLaps,
      startedAtIso: this.startedAtIso || finishedAtIso,
      finishedAtIso,
      results: this.results,
    }).then((ok: boolean) => {
      this.resultsPersisted = ok;
      this.broadcastState();
    });
  }

  private broadcastState(): void {
    const snap: OnlineRoomSnapshot = {
      roomId: this.roomId,
      runId: this.runId,
      trackName: ONLINE_TRACK_NAME,
      phase: this.phase,
      prepCountdownSec: Number(this.prepCountdownSec.toFixed(1)),
      raceCountdownSec: Number(this.raceCountdownSec.toFixed(1)),
      totalLaps: this.totalLaps,
      maxPlayers: ONLINE_MAX_PLAYERS,
      raceElapsedMs: Math.round(this.raceElapsedMs),
      serverTimeMs: Date.now(),
      results: this.results,
      resultsPersisted: this.resultsPersisted,
      players: Array.from(this.racers.values()).map((r) => ({
        sessionId: r.sessionId,
        userId: r.userId,
        pilotName: r.pilotName,
        level: r.level,
        vehicleId: r.vehicleId,
        color: r.color,
        gridSlot: r.gridSlot,
        connected: r.connected,
        reconnecting: r.reconnecting,
        pingMs: r.pingMs,
        x: Number(r.x.toFixed(2)),
        z: Number(r.z.toFixed(2)),
        heading: Number(r.heading.toFixed(3)),
        speed: Number(r.speed.toFixed(2)),
        steering: Number(r.steering.toFixed(3)),
        wheelSpin: Number(r.wheelSpin.toFixed(2)),
        rpm: r.rpm,
        gear: r.gear,
        nitroPercent: Math.round(r.nitroPercent),
        nitroActive: r.nitroActive,
        braking: r.braking,
        lap: r.lap,
        checkpoint: r.nextCheckpoint,
        progress: Number(r.progress.toFixed(4)),
        progressPct: r.progressPct,
        position: r.position,
        finished: r.finished,
        finishTimeMs: r.finishTimeMs,
        bestLapMs: r.bestLapMs,
        lastProcessedSeq: r.lastProcessedSeq,
      })),
    };

    this.broadcast('state', snap);
  }
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { CarCatalogModal } from './components/CarCatalogModal';
import { FuryLobbyHUD } from './components/FuryLobbyHUD';
import { MaintenanceModal, SettingsModal } from './components/MaintenanceModal';
import { MissionsModal } from './components/MissionsModal';
import { OnlineMenu } from './components/OnlineMenu';
import { OnlineRaceScene } from './components/OnlineRaceScene';
import { RaceHUD } from './components/RaceHUD';
import { RacePauseMenu } from './components/RacePauseMenu';
import { ShowroomCanvas } from './components/ShowroomCanvas';
import { getCurrentSession, subscribeAuthChanges } from './online/AuthSystem';
import { fetchOnlineProfile } from './online/CloudSaveSystem';
import type { ConnectionStatusInfo } from './online/ConnectionManager';
import { MultiplayerClient } from './online/MultiplayerClient';
import type { OnlinePlayerProfile } from './online/PlayerProfile';
import type { OnlineRoomSnapshot } from './shared/onlineProtocol';
import { DEFAULT_SHOWROOM_STATE } from './core/carSpecs';
import {
  QUICK_RACE_REWARDS,
  QUICK_RACE_XP,
  chargeEntryFee,
  claimRaceReward,
  getTodayDateKey,
  loadProgress,
  purchaseVehicle,
  saveProgress,
  selectActiveVehicle,
} from './core/economy';
import type { PlayerProgress } from './core/economy';
import { loadGraphicsQuality, saveGraphicsQuality } from './core/graphicsSettings';
import type { GraphicsQuality } from './core/graphicsSettings';
import {
  DAILY_MISSIONS,
  MUNDIAL_CONFIG,
  calculateDailyMissionPayout,
  calculateMundialPayout,
} from './core/missions';
import type { DailyMissionConfig } from './core/missions';
import { getCatalogVehicle, isVehicleEligibleForRace } from './core/vehicleCatalog';
import type { VehicleModelId } from './core/vehicleCatalog';
import { RaceScene } from './race/RaceScene';
import type { ActiveRaceConfig, RaceTrackMeta } from './race/RaceScene';
import { IDLE_RPM, TOTAL_LAPS } from './race/types';
import type { AppMode, RaceFinishSummary, RaceHudSnapshot, RacePhase } from './race/types';

function getInitialAppMode(): AppMode {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'race';
  } catch {
    // Ignore URL parsing issues
  }
  return 'lobby';
}

function makeRunId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

const INITIAL_RACE_SNAPSHOT: RaceHudSnapshot = {
  phase: 'countdown',
  countdownLabel: '3',
  speedKmh: 0,
  rpm: IDLE_RPM,
  gearLabel: '1',
  nitroPercent: 100,
  nitroActive: false,
  absActive: false,
  espActive: false,
  tcsActive: false,
  progressPercent: 0,
  elapsedMs: 0,
  currentLap: 1,
  totalLaps: TOTAL_LAPS,
  lastLapMs: null,
  bestLapMs: null,
  lapDeltaMs: null,
  ranking: [],
  playerPosition: 8,
  beacon: {
    visible: false,
    screenX: 0.5,
    screenY: 0.3,
    distanceMeters: 0,
    checkpointIndex: 1,
    isFinishLine: false,
  },
  input: {
    throttle: false,
    reverse: false,
    left: false,
    right: false,
    brake: false,
    nitro: false,
  },
  playerPos: { x: 0, z: 0, heading: 0 },
  minimapRacers: [],
  finishSummary: null,
};

type LobbyOverlay =
  | { type: 'none' }
  | { type: 'online' }
  | { type: 'cars' }
  | { type: 'missions'; tab: 'daily' | 'mundial' }
  | { type: 'maintenance'; title: string }
  | { type: 'settings' };

export default function App() {
  const [appMode, setAppMode] = useState<AppMode>(getInitialAppMode);
  const [transitioning, setTransitioning] = useState(false);
  const [overlay, setOverlay] = useState<LobbyOverlay>({ type: 'none' });

  // Persistent FURY GRID player progress (balance, owned cars, active car, XP, history)
  const [progress, setProgress] = useState<PlayerProgress>(() => {
    const loaded = loadProgress();
    const today = getTodayDateKey();
    if (loaded.dailyResetDateKey !== today) {
      return { ...loaded, dailyResetDateKey: today };
    }
    return loaded;
  });

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Persistent graphics quality preset (BAIXA / ALTA / ULTRA)
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(loadGraphicsQuality);

  const handleChangeGraphics = useCallback((next: GraphicsQuality) => {
    setGraphicsQuality(next);
    saveGraphicsQuality(next);
  }, []);

  // Preserve default pit garage environment/camera configuration for 3D Lobby scene
  const [showroomState] = useState(DEFAULT_SHOWROOM_STATE);

  // Race state
  const [raceConfig, setRaceConfig] = useState<ActiveRaceConfig>(() => ({
    runId: makeRunId('free'),
    eventType: 'free',
    eventTitle: 'Corrida Livre',
    totalLaps: TOTAL_LAPS,
    difficultyScale: 1.0,
  }));
  const [racePaused, setRacePaused] = useState(false);
  const [raceMuted, setRaceMuted] = useState(false);
  const [racePhase, setRacePhase] = useState<RacePhase>('countdown');
  const [raceRestartTrigger, setRaceRestartTrigger] = useState(0);
  const [raceHud, setRaceHud] = useState<RaceHudSnapshot>(INITIAL_RACE_SNAPSHOT);
  const [finalSummaryWithReward, setFinalSummaryWithReward] = useState<RaceFinishSummary | null>(null);
  const [trackMeta, setTrackMeta] = useState<RaceTrackMeta | null>(null);

  // Real Online Multiplayer state (Supabase Auth + Colyseus WebSocket)
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  if (!mpClientRef.current) {
    mpClientRef.current = new MultiplayerClient();
  }
  const [onlineSession, setOnlineSession] = useState<Session | null>(null);
  const [onlineProfile, setOnlineProfile] = useState<OnlinePlayerProfile | null>(null);
  const [onlineProfileLoading, setOnlineProfileLoading] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatusInfo>(() =>
    mpClientRef.current!.connection.getStatus(),
  );
  const [onlineSnapshot, setOnlineSnapshot] = useState<OnlineRoomSnapshot | null>(null);

  const loadProfileForSession = useCallback(async (session: Session | null) => {
    if (!session) {
      setOnlineProfile(null);
      setOnlineProfileLoading(false);
      return;
    }
    setOnlineProfileLoading(true);
    try {
      const loaded = await fetchOnlineProfile(session);
      setOnlineProfile(loaded);
    } finally {
      setOnlineProfileLoading(false);
    }
  }, []);

  const handleRefreshOnlineProfile = useCallback(async () => {
    const active = (await getCurrentSession()) ?? onlineSession;
    setOnlineSession(active);
    await loadProfileForSession(active);
  }, [loadProfileForSession, onlineSession]);

  useEffect(() => {
    let mounted = true;
    void getCurrentSession().then((session) => {
      if (!mounted) return;
      setOnlineSession(session);
      void loadProfileForSession(session);
    });
    const unsubAuth = subscribeAuthChanges((session) => {
      if (!mounted) return;
      setOnlineSession(session);
      void loadProfileForSession(session);
    });
    return () => {
      mounted = false;
      unsubAuth();
    };
  }, [loadProfileForSession]);

  useEffect(() => {
    const client = mpClientRef.current!;
    const unsubConn = client.connection.subscribe((st) => {
      setConnectionStatus(st);
      if (st.state === 'disconnected' || st.state === 'idle') {
        // Keep finished snapshot visible if user is still viewing results
        setOnlineSnapshot((prev) => (prev && prev.phase === 'finished' ? prev : null));
      }
    });
    const unsubSnap = client.onSnapshot((snap) => {
      setOnlineSnapshot(snap);
      if (snap.phase === 'race_countdown' || snap.phase === 'racing') {
        setOverlay({ type: 'none' });
        setAppMode((prev) => (prev === 'online_race' ? prev : 'online_race'));
      }
    });
    return () => {
      unsubConn();
      unsubSnap();
    };
  }, []);

  const handleJoinQuickMatch = useCallback(async () => {
    const res = await mpClientRef.current!.joinQuickMatch();
    return res;
  }, []);

  const handleCancelMatchmaking = useCallback(async () => {
    await mpClientRef.current!.leaveRoom();
    setOnlineSnapshot(null);
  }, []);

  const handleExitOnlineRace = useCallback(() => {
    setTransitioning(true);
    window.setTimeout(() => {
      void mpClientRef.current!.leaveRoom();
      setOnlineSnapshot(null);
      setAppMode('lobby');
      setOverlay({ type: 'online' });
      void handleRefreshOnlineProfile();
      window.setTimeout(() => setTransitioning(false), 180);
    }, 180);
  }, [handleRefreshOnlineProfile]);

  // Smooth transition helper
  const launchRace = useCallback((nextConfig: ActiveRaceConfig) => {
    setOverlay({ type: 'none' });
    setTransitioning(true);
    window.setTimeout(() => {
      setRaceConfig(nextConfig);
      setRacePaused(false);
      setRacePhase('countdown');
      setRaceHud({ ...INITIAL_RACE_SNAPSHOT, totalLaps: nextConfig.totalLaps });
      setFinalSummaryWithReward(null);
      setAppMode('race');
      window.setTimeout(() => setTransitioning(false), 180);
    }, 200);
  }, []);

  const handleBackToLobby = useCallback(() => {
    setTransitioning(true);
    window.setTimeout(() => {
      setRacePaused(false);
      setFinalSummaryWithReward(null);
      setAppMode('lobby');
      window.setTimeout(() => setTransitioning(false), 180);
    }, 200);
  }, []);

  // Quick free race from CORRIDA button
  const handleStartQuickRace = useCallback(() => {
    const activeCar = getCatalogVehicle(progress.activeCarId);
    if (!isVehicleEligibleForRace(activeCar)) return;
    launchRace({
      runId: makeRunId('free'),
      eventType: 'free',
      eventTitle: 'Corrida Rápida',
      totalLaps: TOTAL_LAPS,
      difficultyScale: 1.0,
    });
  }, [launchRace, progress.activeCarId]);

  // Daily mission entry (validates vehicle & charges authoritative entry fee)
  const handleStartDailyMission = useCallback(
    (mission: DailyMissionConfig): { ok: boolean; message: string } => {
      const authoritative = DAILY_MISSIONS.find((m) => m.id === mission.id);
      if (!authoritative) return { ok: false, message: 'Missão inválida.' };
      const activeCar = getCatalogVehicle(progress.activeCarId);
      if (!isVehicleEligibleForRace(activeCar)) {
        return { ok: false, message: 'Veículo não permitido nesta competição.' };
      }
      const feeRes = chargeEntryFee(progress, authoritative.entryFee);
      if (!feeRes.ok) return { ok: false, message: feeRes.message };
      setProgress(feeRes.progress);
      launchRace({
        runId: makeRunId('daily'),
        eventType: 'daily',
        eventTitle: authoritative.name,
        missionId: authoritative.id,
        totalLaps: authoritative.laps,
        difficultyScale: authoritative.aiDifficultyScale,
      });
      return { ok: true, message: 'Inscrição confirmada!' };
    },
    [launchRace, progress],
  );

  // MUNDIAL championship entry (charges F 100.000 once when confirmed)
  const handleStartMundial = useCallback((): { ok: boolean; message: string } => {
    const activeCar = getCatalogVehicle(progress.activeCarId);
    if (!isVehicleEligibleForRace(activeCar)) {
      return { ok: false, message: 'Apenas carros esportivos, superesportivos ou hypercars podem participar.' };
    }
    const feeRes = chargeEntryFee(progress, MUNDIAL_CONFIG.entryFee);
    if (!feeRes.ok) return { ok: false, message: feeRes.message };
    setProgress(feeRes.progress);
    launchRace({
      runId: makeRunId('mundial'),
      eventType: 'mundial',
      eventTitle: MUNDIAL_CONFIG.name,
      totalLaps: MUNDIAL_CONFIG.laps,
      difficultyScale: 1.06,
    });
    return { ok: true, message: 'Inscrição confirmada!' };
  }, [launchRace, progress]);

  // Idempotent race finish payout handler
  const handleRaceFinished = useCallback(
    (summary: RaceFinishSummary) => {
      const runId = summary.runId ?? raceConfig.runId;
      let rewardFichas = 0;
      let xpGain = 0;
      let missionAccomplished: boolean | undefined;

      if (raceConfig.eventType === 'mundial') {
        const res = calculateMundialPayout(summary.position, true);
        rewardFichas = res.fichas;
        xpGain = res.xp;
      } else if (raceConfig.eventType === 'daily' && raceConfig.missionId) {
        const mission = DAILY_MISSIONS.find((m) => m.id === raceConfig.missionId);
        if (mission) {
          const res = calculateDailyMissionPayout(mission, summary.position, true);
          rewardFichas = res.fichas;
          xpGain = res.xp;
          missionAccomplished = res.accomplished;
        }
      } else {
        rewardFichas = QUICK_RACE_REWARDS[summary.position] ?? 5_000;
        xpGain = QUICK_RACE_XP[summary.position] ?? 75;
      }

      setProgress((prev) => {
        const claim = claimRaceReward(prev, {
          runId,
          eventType: raceConfig.eventType,
          eventTitle: raceConfig.eventTitle,
          position: summary.position,
          rewardAmount: rewardFichas,
          xpAmount: xpGain,
          carId: prev.activeCarId,
          totalTimeMs: summary.totalTimeMs,
        });
        return claim.progress;
      });

      setFinalSummaryWithReward({
        ...summary,
        rewardEarned: rewardFichas,
        xpEarned: xpGain,
        missionAccomplished,
      });
    },
    [raceConfig],
  );

  // Car Catalog actions
  const handlePurchaseCar = useCallback(
    (carId: VehicleModelId): { ok: boolean; message: string } => {
      const res = purchaseVehicle(progress, carId);
      if (res.ok) {
        setProgress(res.progress);
      }
      return { ok: res.ok, message: res.message };
    },
    [progress],
  );

  const handleSelectCar = useCallback((carId: VehicleModelId) => {
    setProgress((prev) => selectActiveVehicle(prev, carId));
  }, []);

  const handleToggleRacePause = useCallback(() => {
    setRacePaused((p) => !p);
  }, []);

  const handleRestartRace = useCallback(() => {
    setRaceConfig((prev) => ({
      ...prev,
      runId: prev.eventType === 'free' ? makeRunId('free') : prev.runId,
    }));
    setRacePaused(false);
    setRacePhase('countdown');
    setFinalSummaryWithReward(null);
    setRaceRestartTrigger((n) => n + 1);
  }, []);

  const handleToggleRaceMute = useCallback(() => {
    setRaceMuted((m) => !m);
  }, []);

  return (
    <main
      className="relative w-full h-full overflow-hidden bg-[#070b12]"
      data-state={appMode === 'lobby' ? 'lobby' : racePhase}
      data-active-car={progress.activeCarId}
    >
      {appMode === 'lobby' ? (
        <>
          <ShowroomCanvas
            state={showroomState}
            activeCarId={progress.activeCarId}
            presetTrigger={0}
          />
          <FuryLobbyHUD
            progress={progress}
            onStartRace={handleStartQuickRace}
            onOpenOnline={() => setOverlay({ type: 'online' })}
            onOpenCars={() => setOverlay({ type: 'cars' })}
            onOpenMissions={() => setOverlay({ type: 'missions', tab: 'daily' })}
            onOpenMundial={() => setOverlay({ type: 'missions', tab: 'mundial' })}
            onOpenMaintenance={(title) => setOverlay({ type: 'maintenance', title })}
            onOpenSettings={() => setOverlay({ type: 'settings' })}
          />

          {overlay.type === 'online' && (
            <OnlineMenu
              profile={onlineProfile}
              profileLoading={onlineProfileLoading}
              connectionStatus={connectionStatus}
              roomSnapshot={onlineSnapshot}
              localSessionId={mpClientRef.current!.getSessionId()}
              onJoinQuickMatch={handleJoinQuickMatch}
              onCancelMatchmaking={handleCancelMatchmaking}
              onRefreshProfile={handleRefreshOnlineProfile}
              onClose={() => setOverlay({ type: 'none' })}
            />
          )}

          {overlay.type === 'cars' && (
            <CarCatalogModal
              progress={progress}
              onClose={() => setOverlay({ type: 'none' })}
              onPurchase={handlePurchaseCar}
              onSelect={handleSelectCar}
            />
          )}

          {overlay.type === 'missions' && (
            <MissionsModal
              initialTab={overlay.tab}
              progress={progress}
              onClose={() => setOverlay({ type: 'none' })}
              onStartDailyMission={handleStartDailyMission}
              onStartMundial={handleStartMundial}
            />
          )}

          {overlay.type === 'maintenance' && (
            <MaintenanceModal
              title={overlay.title}
              onClose={() => setOverlay({ type: 'none' })}
            />
          )}

          {overlay.type === 'settings' && (
            <SettingsModal
              muted={raceMuted}
              graphicsQuality={graphicsQuality}
              onToggleMute={handleToggleRaceMute}
              onChangeGraphics={handleChangeGraphics}
              onClose={() => setOverlay({ type: 'none' })}
            />
          )}
        </>
      ) : appMode === 'online_race' && onlineSnapshot ? (
        <OnlineRaceScene
          client={mpClientRef.current!}
          initialSnapshot={onlineSnapshot}
          connectionStatus={connectionStatus}
          graphicsQuality={graphicsQuality}
          muted={raceMuted}
          onToggleMute={handleToggleRaceMute}
          onExitOnlineRace={handleExitOnlineRace}
        />
      ) : (
        <>
          <RaceScene
            activeCarId={progress.activeCarId}
            raceConfig={raceConfig}
            graphicsQuality={graphicsQuality}
            restartTrigger={raceRestartTrigger}
            paused={racePaused}
            muted={raceMuted}
            headlightsOn={showroomState.headlightsOn}
            underglowMode={showroomState.underglowMode}
            onPauseToggle={handleToggleRacePause}
            onHudUpdate={setRaceHud}
            onTrackReady={setTrackMeta}
            onPhaseChange={setRacePhase}
            onRaceFinished={handleRaceFinished}
          />
          <RaceHUD
            snapshot={raceHud}
            trackMeta={trackMeta}
            muted={raceMuted}
            onToggleMute={handleToggleRaceMute}
            onOpenPause={handleToggleRacePause}
          />
          {(racePaused || racePhase === 'finished') && (
            <RacePauseMenu
              mode={racePhase === 'finished' ? 'finished' : 'paused'}
              finishSummary={finalSummaryWithReward ?? raceHud.finishSummary}
              onResume={() => setRacePaused(false)}
              onRestart={handleRestartRace}
              onBackToLobby={handleBackToLobby}
            />
          )}
        </>
      )}

      {/* Smooth black fade transition curtain between Lobby & Race */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[70] bg-[#070b12] transition-opacity duration-200 ${
          transitioning ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Trophy, WifiOff } from 'lucide-react';
import type { GraphicsQuality } from '../core/graphicsSettings';
import { formatFichasBare, getCatalogVehicle } from '../core/vehicleCatalog';
import { getConnectionLabel } from '../online/ConnectionManager';
import type { ConnectionStatusInfo } from '../online/ConnectionManager';
import type { MultiplayerClient } from '../online/MultiplayerClient';
import { NetworkInterpolationBuffer } from '../online/NetworkInterpolation';
import { NetworkVehicleController } from '../online/NetworkVehicleController';
import { formatOnlineResultRow } from '../online/OnlineResults';
import { RaceAudioSystem } from '../race/AudioSystem';
import { RaceCamera } from '../race/RaceCamera';
import type { RaceTrackMeta } from '../race/RaceScene';
import { buildRaceTrack } from '../race/TrackBuilder';
import { getGearLabel, speedMsToKmh } from '../race/VehiclePhysics';
import type { RaceHudSnapshot, VehicleState } from '../race/types';
import { createCatalogVehicleRig } from '../three/vehicleModels';
import type { VehicleRig } from '../three/vehicleModels';
import { RaceHUD } from './RaceHUD';

interface OnlineRaceSceneProps {
  client: MultiplayerClient;
  initialSnapshot: import('../shared/onlineProtocol').OnlineRoomSnapshot;
  connectionStatus: ConnectionStatusInfo;
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  onToggleMute: () => void;
  onExitOnlineRace: () => void;
}

interface RemoteRigEntry {
  rig: VehicleRig;
  vehicleId: string;
  pilotName: string;
  labelEl: HTMLDivElement;
}

const _proj = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function OnlineRaceScene({
  client,
  initialSnapshot,
  connectionStatus,
  graphicsQuality,
  muted,
  onToggleMute,
  onExitOnlineRace,
}: OnlineRaceSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsRef = useRef<HTMLDivElement | null>(null);
  const [snap, setSnap] = useState(initialSnapshot);
  const [trackMeta, setTrackMeta] = useState<RaceTrackMeta | null>(null);
  const [pausedMenu, setPausedMenu] = useState(false);

  const latestSnapRef = useRef(initialSnapshot);
  const audioRef = useRef<RaceAudioSystem | null>(null);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const container = mountRef.current;
    const labelsLayer = labelsRef.current;
    if (!container || !labelsLayer) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.8));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 1180);
    const raceCamera = new RaceCamera(camera);

    const track = buildRaceTrack(scene, maxAniso, isSoftwareGl, graphicsQuality);
    setTrackMeta({
      minimapPoints: track.minimapPoints,
      minimapBounds: track.minimapBounds,
      checkpoints: track.checkpoints.map((c) => ({ index: c.index, x: c.x, z: c.z })),
    });

    const audio = new RaceAudioSystem();
    audio.setMuted(muted);
    audioRef.current = audio;
    const unlockAudio = () => audio.start();
    window.addEventListener('keydown', unlockAudio, { once: true });

    const interp = new NetworkInterpolationBuffer();
    const rigs = new Map<string, RemoteRigEntry>();
    let serverOffsetMs = 0;
    let lastHudPushMs = 0;

    const controller = new NetworkVehicleController(
      (payload) => client.sendInput(payload),
      () => setPausedMenu((p) => !p),
    );
    controller.mount();

    const ensureRig = (sessionId: string, vehicleId: string, pilotName: string): RemoteRigEntry => {
      const existing = rigs.get(sessionId);
      if (existing) return existing;
      const rig = createCatalogVehicleRig(vehicleId as import('../core/vehicleCatalog').VehicleModelId, maxAniso, isSoftwareGl);
      scene.add(rig.root);
      const labelEl = document.createElement('div');
      labelEl.className = 'absolute -translate-x-1/2 -translate-y-full px-2 py-0.5 rounded bg-[#0b1220]/85 border border-[#38bdf8]/45 text-[10px] font-bold text-white whitespace-nowrap pointer-events-none';
      labelEl.textContent = pilotName;
      labelsLayer.appendChild(labelEl);
      const entry: RemoteRigEntry = { rig, vehicleId, pilotName, labelEl };
      rigs.set(sessionId, entry);
      return entry;
    };

    const unsubSnap = client.onSnapshot((nextSnap) => {
      latestSnapRef.current = nextSnap;
      serverOffsetMs = nextSnap.serverTimeMs - Date.now();
      for (const p of nextSnap.players) {
        interp.push(
          p.sessionId,
          { x: p.x, z: p.z, heading: p.heading, speed: p.speed, steering: p.steering, wheelSpin: p.wheelSpin },
          nextSnap.serverTimeMs,
        );
      }
      controller.setActive(nextSnap.phase === 'racing');

      if (nextSnap.phase === 'race_countdown') {
        const s = Math.ceil(nextSnap.raceCountdownSec);
        track.setStartLights(s >= 3 ? 'red1' : s === 2 ? 'red2' : 'red3');
      } else if (nextSnap.phase === 'racing' && nextSnap.raceElapsedMs < 1400) {
        track.setStartLights('green');
      } else {
        track.setStartLights('off');
      }

      const now = performance.now();
      if (now - lastHudPushMs > 85 || nextSnap.phase === 'finished') {
        lastHudPushMs = now;
        setSnap(nextSnap);
      }
    });

    const camState: VehicleState = {
      x: 0, y: 0, z: 0, heading: 0, speed: 0, vx: 0, vz: 0, steering: 0, wheelSpin: 0,
      rpm: 950, gear: 1, pitch: 0, roll: 0, suspensionY: 0, slipFactor: 0,
      nitroActive: false, absActive: false, espActive: false, tcsActive: false,
      justShifted: false, collisionImpulse: 0,
    };

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = latestSnapRef.current;
      const renderServerTime = Date.now() + serverOffsetMs;
      const localId = client.getSessionId();
      const aliveIds = new Set(s.players.map((p) => p.sessionId));

      // Remove disconnected players whose 20s window expired
      for (const [sid, entry] of rigs.entries()) {
        if (!aliveIds.has(sid)) {
          scene.remove(entry.rig.root);
          entry.rig.dispose();
          entry.labelEl.remove();
          rigs.delete(sid);
          interp.remove(sid);
        }
      }

      let focusX = 0;
      let focusZ = 0;

      for (const p of s.players) {
        const entry = ensureRig(p.sessionId, p.vehicleId, p.pilotName);
        const pose = interp.sample(p.sessionId, renderServerTime) ?? {
          x: p.x, z: p.z, heading: p.heading, speed: p.speed, steering: p.steering, wheelSpin: p.wheelSpin,
        };
        entry.rig.root.position.set(pose.x, 0, pose.z);
        entry.rig.root.rotation.y = pose.heading;
        entry.rig.setSteeringDeg(THREE.MathUtils.radToDeg(pose.steering));
        entry.rig.setHeadlights(p.braking || p.nitroActive);

        if (p.sessionId === localId) {
          entry.labelEl.style.display = 'none';
          focusX = pose.x;
          focusZ = pose.z;
          camState.x = pose.x;
          camState.z = pose.z;
          camState.heading = pose.heading;
          camState.speed = pose.speed;
          camState.nitroActive = p.nitroActive;
          audio.update({
            rpm: p.rpm,
            speedKmh: speedMsToKmh(p.speed),
            throttle: controller.input.throttle && s.phase === 'racing',
            brake: p.braking,
            slipFactor: 0,
            nitroActive: p.nitroActive,
            justShifted: false,
            collisionImpulse: 0,
          });
        } else {
          _proj.set(pose.x, 2.35, pose.z);
          _proj.project(camera);
          const visible = _proj.z >= -1 && _proj.z <= 1;
          entry.labelEl.style.display = visible ? 'block' : 'none';
          if (visible) {
            entry.labelEl.style.left = `${(_proj.x * 0.5 + 0.5) * 100}%`;
            entry.labelEl.style.top = `${(-_proj.y * 0.5 + 0.5) * 100}%`;
          }
        }
      }

      track.update(now * 0.001, focusX, focusZ);
      raceCamera.update(camState, dt);
      renderer.render(scene, camera);

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', unlockAudio);
      unsubSnap();
      controller.unmount();
      audio.stop();
      audioRef.current = null;
      for (const entry of rigs.values()) {
        scene.remove(entry.rig.root);
        entry.rig.dispose();
        entry.labelEl.remove();
      }
      rigs.clear();
      track.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, graphicsQuality]);

  const localId = client.getSessionId();
  const me = snap.players.find((p) => p.sessionId === localId) ?? snap.players[0];

  const hudSnapshot: RaceHudSnapshot = {
    phase: snap.phase === 'race_countdown' ? 'countdown' : snap.phase === 'finished' ? 'finished' : 'racing',
    countdownLabel:
      snap.phase === 'race_countdown'
        ? String(Math.max(1, Math.ceil(snap.raceCountdownSec)))
        : snap.phase === 'racing' && snap.raceElapsedMs < 1100
          ? 'VAI!'
          : '',
    speedKmh: me ? speedMsToKmh(me.speed) : 0,
    rpm: me?.rpm ?? 950,
    gearLabel: getGearLabel(me?.gear ?? 1),
    nitroPercent: me?.nitroPercent ?? 100,
    nitroActive: me?.nitroActive ?? false,
    absActive: false,
    espActive: false,
    tcsActive: me?.nitroActive ?? false,
    progressPercent: me?.progressPct ?? 0,
    elapsedMs: snap.raceElapsedMs,
    currentLap: me?.lap ?? 1,
    totalLaps: snap.totalLaps,
    lastLapMs: null,
    bestLapMs: me && me.bestLapMs > 0 ? me.bestLapMs : null,
    lapDeltaMs: null,
    ranking: [...snap.players]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({
        id: p.sessionId,
        name: p.pilotName, // public pilot name ONLY (never email!)
        carName: getCatalogVehicle(p.vehicleId).shortName,
        isPlayer: p.sessionId === localId,
        position: p.position,
        progress: p.progress,
        progressPct: p.progressPct,
        color: p.color,
        lap: p.lap,
        finished: p.finished,
      })),
    playerPosition: me?.position ?? 1,
    beacon: {
      visible: false,
      screenX: 0.5,
      screenY: 0.3,
      distanceMeters: 0,
      checkpointIndex: me?.checkpoint ?? 1,
      isFinishLine: false,
    },
    input: { throttle: false, reverse: false, left: false, right: false, brake: false, nitro: false },
    playerPos: { x: me?.x ?? 0, z: me?.z ?? 0, heading: me?.heading ?? 0 },
    minimapRacers: snap.players.map((p) => ({
      id: p.sessionId,
      x: p.x,
      z: p.z,
      heading: p.heading,
      isPlayer: p.sessionId === localId,
      color: p.color,
    })),
    finishSummary: null,
  };

  return (
    <div className="fixed inset-0 z-0">
      <div ref={mountRef} className="fixed inset-0 z-0 w-full h-full" />
      <div ref={labelsRef} className="pointer-events-none fixed inset-0 z-10 overflow-hidden" />

      <RaceHUD
        snapshot={hudSnapshot}
        trackMeta={trackMeta}
        muted={muted}
        onToggleMute={onToggleMute}
        onOpenPause={() => setPausedMenu((p) => !p)}
      />

      {/* Live Reconnection Warning Banner (20 s recovery window) */}
      {(connectionStatus.state === 'reconnecting' || connectionStatus.state === 'disconnected') && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-amber-600/95 border border-amber-300/70 text-white shadow-xl flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider">
          <WifiOff className="w-4 h-4" aria-hidden="true" />
          <span>{getConnectionLabel(connectionStatus.state)} · {connectionStatus.message}</span>
        </div>
      )}

      {/* Online Pause Overlay */}
      {pausedMenu && snap.phase !== 'finished' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4">
          <div className="w-full max-w-xs rounded-xl bg-[#0d131d] border border-white/15 p-6 text-center space-y-3 text-white">
            <h3 className="font-display text-2xl font-extrabold italic">CORRIDA ONLINE</h3>
            <p className="text-xs text-[#94a3b8]">A corrida continua em tempo real no servidor para os demais pilotos.</p>
            <button
              type="button"
              onClick={() => setPausedMenu(false)}
              className="w-full py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Continuar
            </button>
            <button
              type="button"
              onClick={onExitOnlineRace}
              className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-red-600/80 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Sair da corrida
            </button>
          </div>
        </div>
      )}

      {/* Official Server-Validated Results Modal */}
      {snap.phase === 'finished' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#0d131d] border border-[#38bdf8]/45 p-6 text-white space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-[#2563eb]/25 border border-[#38bdf8]/50 flex items-center justify-center text-[#38bdf8]">
                <Trophy className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#38bdf8]">
                  Resultado oficial validado pelo servidor
                </div>
                <h3 className="font-display text-2xl font-extrabold italic">FIM DE CORRIDA</h3>
              </div>
            </div>

            <div className="space-y-1.5">
              {snap.results.map((raw) => {
                const r = formatOnlineResultRow(raw);
                return (
                  <div
                    key={r.userId}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs ${
                      r.position === 1 ? 'bg-[#172c52] border border-[#38bdf8]/55' : 'bg-white/6'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num font-bold text-sm w-6">{r.position}º</span>
                      <div>
                        <div className="font-semibold text-white">{r.pilotName}</div>
                        <div className="text-[10px] text-[#94a3b8]">{getCatalogVehicle(r.vehicleId).shortName}</div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-white">{r.formattedTime}</div>
                      <div className="text-[10px] text-[#facc15]">+F {formatFichasBare(r.rewardFichas)}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-[11px] text-[#94a3b8]">
                {snap.resultsPersisted
                  ? 'Recompensas salvas no banco de dados Supabase.'
                  : 'Registrando resultado oficial no servidor...'}
              </span>
              <button
                type="button"
                onClick={onExitOnlineRace}
                className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Voltar ao Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

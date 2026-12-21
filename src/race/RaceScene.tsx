import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { getGraphicsPreset } from '../core/graphicsSettings';
import type { GraphicsQuality } from '../core/graphicsSettings';
import { getCatalogVehicle } from '../core/vehicleCatalog';
import type { VehicleModelId } from '../core/vehicleCatalog';
import { createCatalogVehicleRig } from '../three/vehicleModels';
import type { UnderglowMode } from '../types/showroom';
import { RaceAudioSystem } from './AudioSystem';
import { CheckpointSystem } from './CheckpointSystem';
import { LapSystem } from './LapSystem';
import { NitroSystem } from './NitroSystem';
import { RaceCamera } from './RaceCamera';
import { BARRIER_HALF_WIDTH, ROAD_HALF_WIDTH, buildRaceTrack } from './TrackBuilder';
import { KeyboardController, OpponentManager } from './VehicleController';
import {
  createInitialVehicleState,
  getGearLabel,
  speedMsToKmh,
  stepVehiclePhysics,
} from './VehiclePhysics';
import type {
  MinimapPoint,
  ProjectedBeacon,
  RaceFinishSummary,
  RaceHudSnapshot,
  RacePhase,
} from './types';

export interface ActiveRaceConfig {
  runId: string;
  eventType: 'free' | 'daily' | 'mundial';
  eventTitle: string;
  missionId?: string;
  totalLaps: number;
  difficultyScale: number;
}

export interface RaceTrackMeta {
  minimapPoints: MinimapPoint[];
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  checkpoints: Array<{ index: number; x: number; z: number }>;
}

interface RaceSceneProps {
  activeCarId: VehicleModelId;
  raceConfig: ActiveRaceConfig;
  graphicsQuality: GraphicsQuality;
  restartTrigger: number;
  paused: boolean;
  muted: boolean;
  headlightsOn: boolean;
  underglowMode: UnderglowMode;
  onPauseToggle: () => void;
  onHudUpdate: (snapshot: RaceHudSnapshot) => void;
  onTrackReady: (meta: RaceTrackMeta) => void;
  onPhaseChange: (phase: RacePhase) => void;
  onRaceFinished: (summary: RaceFinishSummary) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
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

const _projVec = new THREE.Vector3();

function createNitroFlameGroup(exhaustOffsets: Array<[number, number, number]>): {
  group: THREE.Group;
  pointLight: THREE.PointLight;
  setActive: (active: boolean, timeSec: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.visible = false;
  const disposables: Array<{ dispose: () => void }> = [];
  const animated: THREE.Mesh[] = [];

  const makeCone = (radius: number, length: number, color: string, opacity: number) => {
    const geo = new THREE.ConeGeometry(radius, length, 14, 1, true);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -length * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(geo, mat);
    return new THREE.Mesh(geo, mat);
  };

  exhaustOffsets.forEach(([ox, oy, oz], idx) => {
    const scale = idx === 0 ? 1.0 : 0.72;
    const outer = makeCone(0.15 * scale, 1.48 * scale, '#0284c7', 0.85);
    outer.position.set(ox, oy, oz);
    const mid = makeCone(0.105 * scale, 1.12 * scale, '#38bdf8', 0.92);
    mid.position.set(ox, oy, oz);
    const core = makeCone(0.055 * scale, 0.70 * scale, '#e0f2fe', 1.0);
    core.position.set(ox, oy, oz);
    group.add(outer, mid, core);
    animated.push(outer, mid, core);
  });

  const primary = exhaustOffsets[0] ?? [0, 0.25, -2.4];
  const pointLight = new THREE.PointLight('#38bdf8', 0, 9.5, 1.6);
  pointLight.position.set(primary[0], primary[1] + 0.14, primary[2] - 0.25);

  const setActive = (active: boolean, timeSec: number) => {
    group.visible = active;
    if (!active) {
      pointLight.intensity = 0;
      return;
    }
    const flicker = 0.86 + Math.sin(timeSec * 52) * 0.14 + Math.cos(timeSec * 37) * 0.08;
    animated.forEach((m, i) => {
      m.scale.set(1, 1, flicker * (i % 3 === 0 ? 1.15 : 1.0));
    });
    pointLight.intensity = 6.5 * flicker;
  };

  return {
    group,
    pointLight,
    setActive,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

interface DustSystem {
  points: THREE.Points;
  update: (
    dt: number,
    spawnRate: number,
    x: number,
    z: number,
    heading: number,
    speed: number,
    isOffRoad: boolean,
    isNitro: boolean,
  ) => void;
  reset: () => void;
  dispose: () => void;
}

function createDustTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.5, 'rgba(240,235,220,0.42)');
  g.addColorStop(1, 'rgba(240,235,220,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDustParticles(): DustSystem {
  const count = 160;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const ages = new Float32Array(count);
  const lifetimes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 1] = -999;
    ages[i] = 1;
    lifetimes[i] = 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const tex = createDustTexture();
  const mat = new THREE.PointsMaterial({
    size: 1.35,
    map: tex,
    vertexColors: true,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  let cursor = 0;
  let spawnAccum = 0;

  const spawn = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    life: number,
  ) => {
    const i = cursor;
    cursor = (cursor + 1) % count;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    velocities[i * 3] = vx;
    velocities[i * 3 + 1] = vy;
    velocities[i * 3 + 2] = vz;
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    ages[i] = 0;
    lifetimes[i] = life;
  };

  const reset = () => {
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 1] = -999;
      ages[i] = 1;
      lifetimes[i] = 1;
    }
    spawnAccum = 0;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };

  const update = (
    dt: number,
    spawnRate: number,
    x: number,
    z: number,
    heading: number,
    speed: number,
    isOffRoad: boolean,
    isNitro: boolean,
  ) => {
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const rightX = cosH;
    const rightZ = -sinH;

    if (spawnRate > 0 && Math.abs(speed) > 4) {
      spawnAccum += spawnRate * dt;
      let spawned = 0;
      while (spawnAccum >= 1 && spawned < 6) {
        spawnAccum -= 1;
        spawned++;
        const side = Math.random() < 0.5 ? -0.88 : 0.88;
        const backDist = 1.9 + Math.random() * 0.45;
        const px = x - sinH * backDist + rightX * side + (Math.random() - 0.5) * 0.35;
        const pz = z - cosH * backDist + rightZ * side + (Math.random() - 0.5) * 0.35;
        const py = 0.14 + Math.random() * 0.12;
        const vx = (Math.random() - 0.5) * 1.4 - sinH * 1.8;
        const vy = 0.65 + Math.random() * 1.15;
        const vz = (Math.random() - 0.5) * 1.4 - cosH * 1.8;
        if (isNitro) {
          spawn(px, py + 0.08, pz, vx, vy * 0.7, vz, 0.45, 0.82, 1.0, 0.36 + Math.random() * 0.18);
        } else if (isOffRoad) {
          spawn(px, py, pz, vx, vy * 1.2, vz, 0.72, 0.62, 0.45, 0.65 + Math.random() * 0.35);
        } else {
          spawn(px, py, pz, vx, vy * 0.85, vz, 0.86, 0.86, 0.88, 0.5 + Math.random() * 0.28);
        }
      }
    }

    for (let i = 0; i < count; i++) {
      if (ages[i] >= lifetimes[i]) continue;
      ages[i] += dt;
      const t = ages[i] / lifetimes[i];
      if (t >= 1) {
        positions[i * 3 + 1] = -999;
        continue;
      }
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
      velocities[i * 3] *= 1 - dt * 1.8;
      velocities[i * 3 + 2] *= 1 - dt * 1.8;
      velocities[i * 3 + 1] = Math.max(0.15, velocities[i * 3 + 1] - dt * 0.6);
      const fade = 1 - t * t;
      colors[i * 3] *= 0.99;
      colors[i * 3 + 1] *= 0.99;
      colors[i * 3 + 2] *= 0.99;
      if (fade <= 0.02) positions[i * 3 + 1] = -999;
    }

    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };

  return {
    points,
    update,
    reset,
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

export function RaceScene({
  activeCarId,
  raceConfig,
  graphicsQuality,
  restartTrigger,
  paused,
  muted,
  headlightsOn,
  underglowMode,
  onPauseToggle,
  onHudUpdate,
  onTrackReady,
  onPhaseChange,
  onRaceFinished,
}: RaceSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);

  const callbacksRef = useRef({
    onPauseToggle,
    onHudUpdate,
    onTrackReady,
    onPhaseChange,
    onRaceFinished,
  });
  callbacksRef.current = {
    onPauseToggle,
    onHudUpdate,
    onTrackReady,
    onPhaseChange,
    onRaceFinished,
  };

  const configRef = useRef(raceConfig);
  configRef.current = raceConfig;

  const controlsApiRef = useRef<{
    setPaused: (p: boolean) => void;
    setMuted: (m: boolean) => void;
    setCarLights: (hl: boolean, glow: UnderglowMode) => void;
    restart: () => void;
  } | null>(null);

  useEffect(() => {
    controlsApiRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    controlsApiRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    controlsApiRef.current?.setCarLights(headlightsOn, underglowMode);
  }, [headlightsOn, underglowMode]);

  useEffect(() => {
    if (restartTrigger > 0) {
      controlsApiRef.current?.restart();
    }
  }, [restartTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const preset = getGraphicsPreset(graphicsQuality);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setContextError('Não foi possível inicializar a renderização 3D WebGL da corrida.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, preset.pixelRatioCap));
    renderer.shadowMap.enabled = !isSoftwareGl && preset.enableShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.position = 'relative';
    renderer.domElement.style.zIndex = '0';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextError('Contexto gráfico 3D perdido. Recarregue para continuar.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 1180);
    const raceCamera = new RaceCamera(camera);

    const track = buildRaceTrack(scene, maxAniso, isSoftwareGl, graphicsQuality);
    callbacksRef.current.onTrackReady({
      minimapPoints: track.minimapPoints,
      minimapBounds: track.minimapBounds,
      checkpoints: track.checkpoints.map((c) => ({ index: c.index, x: c.x, z: c.z })),
    });

    // Optional GPU-only cinematic bloom pass for ULTRA preset
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl && preset.enablePostBloom) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.35, 0.90);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Tire dust / off-road gravel / nitro wake particle pool
    const dustSystem = preset.enableDustParticles ? createDustParticles() : null;
    if (dustSystem) {
      scene.add(dustSystem.points);
    }

    // Spawn player's ACTUAL ACTIVE vehicle from catalog
    const playerCarInfo = getCatalogVehicle(activeCarId);
    const car = createCatalogVehicleRig(activeCarId, maxAniso, isSoftwareGl);
    scene.add(car.root);
    const nitroFlame = createNitroFlameGroup(car.exhaustOffsets);
    car.bodyGroup.add(nitroFlame.group);
    car.bodyGroup.add(nitroFlame.pointLight);

    const setCarLights = (hl: boolean, glow: UnderglowMode) => {
      car.setHeadlights(hl);
      const intensity = glow === 'off' ? 0 : glow === 'low' ? 0.35 : 0.72;
      car.setUnderglow(intensity);
    };
    setCarLights(headlightsOn, underglowMode);

    // Core race systems (Piloto 1..7 + 30% Bugatti spawn roll!)
    const opponents = new OpponentManager(
      scene,
      track,
      maxAniso,
      isSoftwareGl,
      configRef.current.totalLaps,
      configRef.current.difficultyScale,
    );
    const checkpointSystem = new CheckpointSystem(track.checkpoints);
    let lapSystem = new LapSystem(configRef.current.totalLaps);
    const nitroSystem = new NitroSystem();
    const audio = new RaceAudioSystem();
    audio.setMuted(muted);

    const keyboard = new KeyboardController(() => {
      if (phase === 'finished') return;
      callbacksRef.current.onPauseToggle();
    });
    keyboard.mount();

    const unlockAudio = () => {
      audio.start();
    };
    window.addEventListener('keydown', unlockAudio, { once: true });
    window.addEventListener('pointerdown', unlockAudio, { once: true });

    let phase: RacePhase = 'countdown';
    let countdownSec = 2.8;
    let goBannerSec = 0;
    let isPaused = paused;
    let lastHintS: number | undefined;
    let vehicle = createInitialVehicleState();
    let finishSummary: RaceFinishSummary | null = null;
    let finishNotified = false;
    let prevWheelSpin = 0;
    let lastHudEmitMs = 0;
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const applyCarTransform = () => {
      car.root.position.set(vehicle.x, 0, vehicle.z);
      car.root.rotation.y = vehicle.heading;
      car.bodyGroup.rotation.x = vehicle.pitch;
      car.bodyGroup.rotation.z = vehicle.roll;
      car.bodyGroup.position.y = vehicle.suspensionY;
      car.setSteeringDeg(THREE.MathUtils.radToDeg(vehicle.steering));
      const spinDelta = vehicle.wheelSpin - prevWheelSpin;
      if (Math.abs(spinDelta) > 0.0001) {
        car.spinWheels(spinDelta);
        prevWheelSpin = vehicle.wheelSpin;
      }
    };

    const emitHud = (force = false) => {
      const now = performance.now();
      if (!force && now - lastHudEmitMs < 95) return;
      lastHudEmitMs = now;

      const nearest = track.findNearestTrackPoint(vehicle.x, vehicle.z, lastHintS);
      lastHintS = nearest.s;
      const behindStartOnLap1 = lapSystem.currentLap === 1 && nearest.s > 0.9;
      const lapFrac = behindStartOnLap1 ? 0 : nearest.s;
      const playerProgress = behindStartOnLap1
        ? nearest.s - 1
        : lapSystem.getContinuousProgress(lapFrac);
      const progressPct = lapSystem.getProgressPercent(lapFrac);

      const ranking = opponents.getRanking(
        playerProgress,
        lapSystem.currentLap,
        lapSystem.finished,
        playerCarInfo.shortName,
        progressPct,
      );
      const playerRow = ranking.find((r) => r.isPlayer);
      const playerPosition = playerRow ? playerRow.position : 8;

      const nextCp = checkpointSystem.getNextCheckpoint();
      const distMeters = Math.round(checkpointSystem.distanceToNext(vehicle.x, vehicle.z));

      _projVec.set(nextCp.x, 6.8, nextCp.z);
      _projVec.project(camera);
      const inFront = _projVec.z >= -1 && _projVec.z <= 1;
      const screenX = Math.max(0.08, Math.min(0.92, _projVec.x * 0.5 + 0.5));
      const screenY = Math.max(0.11, Math.min(0.62, -_projVec.y * 0.5 + 0.5));
      const beacon: ProjectedBeacon = {
        visible: inFront && phase === 'racing',
        screenX,
        screenY,
        distanceMeters: distMeters,
        checkpointIndex: nextCp.index,
        isFinishLine: checkpointSystem.isFinishGateNext(),
      };

      const countdownLabel =
        phase === 'countdown'
          ? String(Math.max(1, Math.ceil(countdownSec)))
          : goBannerSec > 0
            ? 'VAI!'
            : '';

      if (phase === 'finished' && !finishSummary) {
        finishSummary = {
          runId: configRef.current.runId,
          eventType: configRef.current.eventType,
          eventTitle: configRef.current.eventTitle,
          position: playerPosition,
          totalTimeMs: lapSystem.elapsedMs,
          bestLapMs: lapSystem.bestLapMs,
          lapTimesMs: [...lapSystem.lapTimesMs],
          standings: ranking,
        };
        if (!finishNotified) {
          finishNotified = true;
          callbacksRef.current.onRaceFinished(finishSummary);
        }
      }

      callbacksRef.current.onHudUpdate({
        phase,
        countdownLabel,
        speedKmh: speedMsToKmh(vehicle.speed),
        rpm: Math.round(vehicle.rpm),
        gearLabel: getGearLabel(vehicle.gear),
        nitroPercent: nitroSystem.getPercent(),
        nitroActive: vehicle.nitroActive,
        absActive: vehicle.absActive,
        espActive: vehicle.espActive,
        tcsActive: vehicle.tcsActive,
        progressPercent: progressPct,
        elapsedMs: lapSystem.elapsedMs,
        currentLap: lapSystem.currentLap,
        totalLaps: lapSystem.totalLaps,
        lastLapMs: lapSystem.lastLapMs,
        bestLapMs: lapSystem.bestLapMs,
        lapDeltaMs: lapSystem.lastDeltaMs,
        ranking,
        playerPosition,
        beacon,
        input: { ...keyboard.input },
        playerPos: { x: vehicle.x, z: vehicle.z, heading: vehicle.heading },
        minimapRacers: opponents.getMinimapRacers(vehicle.x, vehicle.z, vehicle.heading),
        finishSummary,
      });
    };

    const setPhaseInternal = (next: RacePhase) => {
      if (phase === next) return;
      phase = next;
      callbacksRef.current.onPhaseChange(next);
    };

    const resetRace = (skipCountdown = false) => {
      const playerSlot = track.getStartGridSlot(7);
      vehicle = createInitialVehicleState(playerSlot.x, playerSlot.z, playerSlot.heading);
      prevWheelSpin = 0;
      const near = track.findNearestTrackPoint(vehicle.x, vehicle.z);
      lastHintS = near.s;

      opponents.rebuildRoster(configRef.current.difficultyScale, configRef.current.totalLaps);
      checkpointSystem.reset();
      lapSystem = new LapSystem(configRef.current.totalLaps);
      nitroSystem.reset(100);
      track.updateCheckpointHighlight(checkpointSystem.getNextIndex());
      track.setStartLights(skipCountdown ? 'off' : 'red1');
      dustSystem?.reset();
      keyboard.clearAll();
      finishSummary = null;
      finishNotified = false;
      countdownSec = skipCountdown ? 0 : 2.8;
      goBannerSec = 0;
      nitroFlame.setActive(false, 0);

      applyCarTransform();
      track.update(0, vehicle.x, vehicle.z);
      raceCamera.resetToCar(vehicle);

      const startPhase: RacePhase = isPaused ? 'paused' : skipCountdown ? 'racing' : 'countdown';
      setPhaseInternal(startPhase);
      keyboard.setActive(startPhase === 'racing');
      emitHud(true);
    };

    const setPausedInternal = (nextPaused: boolean) => {
      isPaused = nextPaused;
      audio.setPaused(nextPaused);
      if (nextPaused) {
        keyboard.setActive(false);
        if (phase !== 'finished') setPhaseInternal('paused');
      } else if (phase === 'paused') {
        const resumePhase: RacePhase = countdownSec > 0 ? 'countdown' : 'racing';
        setPhaseInternal(resumePhase);
        keyboard.setActive(resumePhase === 'racing');
      }
      lastTime = performance.now();
      emitHud(true);
    };

    controlsApiRef.current = {
      setPaused: setPausedInternal,
      setMuted: (m: boolean) => audio.setMuted(m),
      setCarLights,
      restart: () => resetRace(false),
    };

    let skipCountdownInitially = false;
    try {
      skipCountdownInitially = new URLSearchParams(window.location.search).get('autostart') === '1';
    } catch {
      skipCountdownInitially = false;
    }
    resetRace(skipCountdownInitially);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 50);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 40);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick(now: number) {
      if (disposed) return;
      const wallDt = Math.max(0.001, (now - lastTime) / 1000);
      const rawDt = Math.min(0.05, wallDt);
      lastTime = now;

      let dustRate = 0;
      let dustOffRoad = false;

      if (!isPaused && phase !== 'finished') {
        if (phase === 'countdown') {
          countdownSec -= Math.min(0.45, wallDt);
          vehicle.rpm = 1450 + Math.sin(now * 0.015) * 320;
          if (countdownSec > 1.85) {
            track.setStartLights('red1');
          } else if (countdownSec > 0.95) {
            track.setStartLights('red2');
          } else if (countdownSec > 0) {
            track.setStartLights('red3');
          }
          if (countdownSec <= 0) {
            countdownSec = 0;
            goBannerSec = 1.05;
            track.setStartLights('green');
            setPhaseInternal('racing');
            keyboard.setActive(true);
            emitHud(true);
          }
        } else if (phase === 'racing') {
          if (goBannerSec > 0) {
            goBannerSec = Math.max(0, goBannerSec - Math.min(0.35, wallDt));
            if (goBannerSec === 0) {
              track.setStartLights('off');
            }
          }

          const nearest = track.findNearestTrackPoint(vehicle.x, vehicle.z, lastHintS);
          lastHintS = nearest.s;

          const canNitro = keyboard.input.throttle && vehicle.speed > -0.5;
          nitroSystem.update(rawDt, keyboard.input.nitro, canNitro);

          const physRes = stepVehiclePhysics(
            vehicle,
            keyboard.input,
            rawDt,
            nitroSystem.getBoostMultiplier(),
            nearest,
            ROAD_HALF_WIDTH,
            BARRIER_HALF_WIDTH,
            true,
            playerCarInfo.stats,
          );
          if (physRes.collided) {
            raceCamera.addShake(physRes.impactStrength * 0.85);
          }

          dustOffRoad = Math.abs(nearest.lateralOffset) > ROAD_HALF_WIDTH - 0.6;
          if (vehicle.nitroActive) {
            dustRate = 55;
          } else if (dustOffRoad && Math.abs(vehicle.speed) > 5) {
            dustRate = 48;
          } else if (vehicle.slipFactor > 0.25 && Math.abs(vehicle.speed) > 7) {
            dustRate = 34;
          }

          lapSystem.tick(rawDt, true);

          const cpRes = checkpointSystem.update(vehicle.x, vehicle.z);
          if (cpRes.crossedCheckpoint) {
            track.updateCheckpointHighlight(checkpointSystem.getNextIndex());
            if (cpRes.crossedFinishLap) {
              const finishedRace = lapSystem.completeLap();
              if (finishedRace) {
                keyboard.setActive(false);
                nitroFlame.setActive(false, 0);
                setPhaseInternal('finished');
                emitHud(true);
              }
            }
          }

          opponents.update(rawDt, true, vehicle.x, vehicle.z, nearest.s);
        }

        applyCarTransform();
        nitroFlame.setActive(vehicle.nitroActive && phase === 'racing', now * 0.001);
        raceCamera.update(vehicle, rawDt);

        audio.update({
          rpm: vehicle.rpm,
          speedKmh: speedMsToKmh(vehicle.speed),
          throttle: keyboard.input.throttle && phase === 'racing',
          brake: keyboard.input.brake,
          slipFactor: vehicle.slipFactor,
          nitroActive: vehicle.nitroActive,
          justShifted: vehicle.justShifted,
          collisionImpulse: vehicle.collisionImpulse,
        });

        emitHud(false);
      } else if (phase === 'finished') {
        opponents.update(rawDt, true, vehicle.x, vehicle.z, lastHintS ?? 0);
        raceCamera.update(vehicle, rawDt);
      }

      if (!isPaused) {
        track.update(now * 0.001, vehicle.x, vehicle.z);
        dustSystem?.update(
          rawDt,
          dustRate,
          vehicle.x,
          vehicle.z,
          vehicle.heading,
          vehicle.speed,
          dustOffRoad,
          vehicle.nitroActive && phase === 'racing',
        );
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(() => {
          frameId = requestAnimationFrame(tick);
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      bloomPass?.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      controlsApiRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('pointerdown', unlockAudio);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      keyboard.unmount();
      audio.stop();
      dustSystem?.dispose();
      bloomPass?.dispose();
      composer?.dispose();
      nitroFlame.dispose();
      opponents.dispose();
      track.dispose();
      car.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Mount race once per activeCarId / raceConfig runId / graphicsQuality
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCarId, raceConfig.runId, graphicsQuality]);

  if (contextError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0d1118] text-[#f4f6f9] p-6 text-center">
        <p className="font-display text-xl font-semibold mb-2">Corrida 3D Indisponível</p>
        <p className="text-sm text-[#98a3b3] max-w-md">{contextError}</p>
      </div>
    );
  }

  return <div ref={mountRef} data-testid="race-canvas" className="fixed inset-0 z-0 isolate w-full h-full" />;
}

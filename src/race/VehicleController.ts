import * as THREE from 'three';
import { buildRaceAiRoster } from '../core/aiPilots';
import type { AiPilotProfile } from '../core/aiPilots';
import { getCatalogVehicle } from '../core/vehicleCatalog';
import type { VehicleRig } from '../three/vehicleModels';
import { createCatalogVehicleRig } from '../three/vehicleModels';
import { BARRIER_HALF_WIDTH } from './TrackBuilder';
import type { BuiltTrack } from './TrackBuilder';
import type { MinimapRacer, RaceInputState, RacerRankingItem } from './types';

export class KeyboardController {
  public readonly input: RaceInputState = {
    throttle: false,
    reverse: false,
    left: false,
    right: false,
    brake: false,
    nitro: false,
  };

  private active = false;
  private readonly onPauseToggle: () => void;

  constructor(onPauseToggle: () => void) {
    this.onPauseToggle = onPauseToggle;
  }

  public setActive(enabled: boolean): void {
    this.active = enabled;
    if (!enabled) this.clearAll();
  }

  public clearAll(): void {
    this.input.throttle = false;
    this.input.reverse = false;
    this.input.left = false;
    this.input.right = false;
    this.input.brake = false;
    this.input.nitro = false;
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.clearAll();
      this.onPauseToggle();
      return;
    }

    if (!this.active) return;

    // Prevent browser page scroll on Space & Arrow keys during driving
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    this.setKey(e.code, true);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.setKey(e.code, false);
  };

  private readonly handleBlur = (): void => {
    this.clearAll();
  };

  private setKey(code: string, down: boolean): void {
    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.throttle = down;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.reverse = down;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = down;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = down;
        break;
      case 'Space':
        this.input.brake = down;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.nitro = down;
        break;
      default:
        break;
    }
  }

  public mount(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public unmount(): void {
    this.clearAll();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}

interface AiOpponent {
  profile: AiPilotProfile;
  carName: string;
  color: string;
  gridSlot: number;
  rig: VehicleRig;
  nitroGlow: THREE.Mesh;
  s: number;
  lastS: number;
  lap: number;
  finished: boolean;
  lateral: number;
  targetLateral: number;
  speed: number;
  heading: number;
  x: number;
  z: number;
  nitroEnergy: number;
  nitroActive: boolean;
  errorTimer: number;
  errorActiveSec: number;
  preferredLane: number;
}

export class OpponentManager {
  private readonly track: BuiltTrack;
  private readonly scene: THREE.Scene;
  private readonly maxAniso: number;
  private readonly isSoftwareGl: boolean;
  private totalLaps: number;
  private opponents: AiOpponent[] = [];
  private readonly sharedGlowGeo: THREE.ConeGeometry;
  private readonly sharedGlowMat: THREE.MeshBasicMaterial;
  public hasBugatti = false;

  constructor(
    scene: THREE.Scene,
    track: BuiltTrack,
    maxAniso: number,
    isSoftwareGl: boolean,
    totalLaps: number,
    difficultyScale: number,
  ) {
    this.scene = scene;
    this.track = track;
    this.maxAniso = maxAniso;
    this.isSoftwareGl = isSoftwareGl;
    this.totalLaps = totalLaps;

    this.sharedGlowGeo = new THREE.ConeGeometry(0.11, 0.9, 10, 1, true);
    this.sharedGlowGeo.rotateX(-Math.PI / 2);
    this.sharedGlowGeo.translate(0, 0, -0.45);
    this.sharedGlowMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.rebuildRoster(difficultyScale, totalLaps);
  }

  /**
   * Builds/re-rolls the 7 AI opponents (Piloto 1..7) with the exact 30% Bugatti Chiron probability
   * rolled ONCE per race, each mounted with its own genuine 3D VehicleRig.
   */
  public rebuildRoster(difficultyScale: number, totalLaps: number): void {
    this.totalLaps = totalLaps;
    this.opponents.forEach((op) => {
      this.scene.remove(op.rig.root);
      op.rig.dispose();
    });
    this.opponents = [];

    const { pilots, hasBugatti } = buildRaceAiRoster(difficultyScale);
    this.hasBugatti = hasBugatti;

    // Player starts in slot 7 (P8), so AI pilots occupy slots 0..6 ahead
    const gridSlots = [0, 1, 2, 3, 4, 5, 6];

    pilots.forEach((profile, idx) => {
      const carInfo = getCatalogVehicle(profile.carId);
      const rig = createCatalogVehicleRig(profile.carId, this.maxAniso, this.isSoftwareGl);
      rig.setHeadlights(true);
      rig.setUnderglow(0);

      const nitroGlow = new THREE.Mesh(this.sharedGlowGeo, this.sharedGlowMat);
      const ex = rig.exhaustOffsets[0] ?? [0, 0.25, -2.3];
      nitroGlow.position.set(ex[0], ex[1], ex[2]);
      nitroGlow.visible = false;
      rig.bodyGroup.add(nitroGlow);

      this.scene.add(rig.root);
      const preferredLane = ((idx % 3) - 1) * 2.2;

      this.opponents.push({
        profile,
        carName: carInfo.shortName,
        color: carInfo.primaryColor,
        gridSlot: gridSlots[idx],
        rig,
        nitroGlow,
        s: 0.99,
        lastS: 0.99,
        lap: 1,
        finished: false,
        lateral: 0,
        targetLateral: preferredLane,
        speed: 0,
        heading: 0,
        x: 0,
        z: 0,
        nitroEnergy: 100,
        nitroActive: false,
        errorTimer: 4 + idx * 1.3,
        errorActiveSec: 0,
        preferredLane,
      });
    });

    this.resetPositions();
  }

  public resetPositions(): void {
    this.opponents.forEach((op) => {
      const slot = this.track.getStartGridSlot(op.gridSlot);
      const nearest = this.track.findNearestTrackPoint(slot.x, slot.z);
      op.x = slot.x;
      op.z = slot.z;
      op.s = nearest.s;
      op.lastS = nearest.s;
      op.lap = 1;
      op.finished = false;
      op.lateral = slot.lateral;
      op.targetLateral = slot.lateral;
      op.speed = 0;
      op.heading = slot.heading;
      op.nitroEnergy = 100;
      op.nitroActive = false;
      op.errorActiveSec = 0;
      op.nitroGlow.visible = false;
      op.rig.root.position.set(op.x, 0, op.z);
      op.rig.root.rotation.y = op.heading;
    });
  }

  public update(
    dt: number,
    racing: boolean,
    playerX: number,
    playerZ: number,
    playerS: number,
  ): void {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    const totalLen = this.track.totalLength;
    const maxLat = BARRIER_HALF_WIDTH - 2.6;

    this.opponents.forEach((op) => {
      if (!racing) {
        op.speed = 0;
        op.nitroActive = false;
        op.nitroGlow.visible = false;
        return;
      }

      // 1. Lookahead curvature braking & apex line precision
      const nearAhead = this.track.getFrameAt((op.s + 0.025) % 1);
      const farAhead = this.track.getFrameAt((op.s + 0.055) % 1);
      const maxCurv = Math.max(Math.abs(nearAhead.curvature), Math.abs(farAhead.curvature) * 0.85);
      const precisionMod = 1.15 - op.profile.cornerPrecision * 0.25;
      const cornerPenalty = Math.min(26, maxCurv * 145 * precisionMod);

      // 2. Occasional subtle realistic pilot error (brief lift / slight wide line)
      op.errorTimer -= safeDt;
      if (op.errorTimer <= 0) {
        op.errorTimer = 6.5 + Math.random() * 8.0;
        if (Math.random() < op.profile.errorChance) {
          op.errorActiveSec = 0.85;
        }
      }
      if (op.errorActiveSec > 0) op.errorActiveSec -= safeDt;

      // 3. Strategic straight-line Nitro use
      const onStraight = maxCurv < 0.05;
      if (
        onStraight &&
        !op.finished &&
        op.nitroEnergy > (op.nitroActive ? 8 : 35) &&
        Math.random() < (op.nitroActive ? 0.99 : op.profile.nitroStrategy * safeDt * 1.4)
      ) {
        op.nitroActive = true;
        op.nitroEnergy = Math.max(0, op.nitroEnergy - 24 * safeDt);
      } else {
        op.nitroActive = false;
        op.nitroEnergy = Math.min(100, op.nitroEnergy + 7.5 * safeDt);
      }
      op.nitroGlow.visible = op.nitroActive;

      // 4. Overtaking & Defensive positioning against other AI bots & player
      let desiredLane = op.preferredLane;
      if (maxCurv > 0.075) {
        // Cut toward inside apex on turns
        desiredLane = (nearAhead.curvature > 0 ? -1 : 1) * 3.8 * op.profile.cornerPrecision;
      }
      for (const other of this.opponents) {
        if (other === op) continue;
        let ds = other.s - op.s;
        if (ds < -0.5) ds += 1;
        if (ds > 0 && ds < 0.025 && Math.abs(other.lateral - op.lateral) < 2.8) {
          // Overtake cleanly on whichever side has more room
          const dodgeDir = other.lateral > 0 ? -1 : 1;
          desiredLane = Math.max(-maxLat, Math.min(maxLat, other.lateral + dodgeDir * 3.6));
          break;
        }
      }
      // Subtle defense if player is closing quickly right behind
      let dsPlayer = op.s - playerS;
      if (dsPlayer < -0.5) dsPlayer += 1;
      if (dsPlayer > 0 && dsPlayer < 0.02 && op.profile.aggression > 0.65) {
        const distPlayer = Math.hypot(op.x - playerX, op.z - playerZ);
        if (distPlayer < 14) {
          desiredLane = Math.max(-maxLat, Math.min(maxLat, op.lateral * 0.65));
        }
      }
      if (op.errorActiveSec > 0) {
        desiredLane += 1.6;
      }

      op.targetLateral = Math.max(-maxLat, Math.min(maxLat, desiredLane));
      const laneRate = (1.6 + op.profile.overtaking * 1.4) * safeDt;
      op.lateral += (op.targetLateral - op.lateral) * Math.min(1, laneRate);

      // 5. Speed target & acceleration/braking
      const nitroMul = op.nitroActive ? 1.24 : 1.0;
      const errMul = op.errorActiveSec > 0 ? 0.86 : 1.0;
      const targetSpeed = Math.max(20, (op.profile.maxSpeedBase - cornerPenalty) * nitroMul * errMul);
      const rate =
        op.speed < targetSpeed
          ? 11.2 * op.profile.accelRating * nitroMul
          : 15.5 * op.profile.brakingRating;
      op.speed += Math.sign(targetSpeed - op.speed) * Math.min(Math.abs(targetSpeed - op.speed), rate * safeDt);

      // 6. Advance legally along spline (zero teleportation)
      op.lastS = op.s;
      op.s = (op.s + (op.speed * safeDt) / totalLen) % 1;

      if (op.lastS > 0.85 && op.s < 0.15) {
        if (op.lap >= this.totalLaps) {
          op.finished = true;
        } else {
          op.lap += 1;
        }
      }

      const frame = this.track.getFrameAt(op.s);
      const nextFrame = this.track.getFrameAt((op.s + 0.015) % 1);
      op.x = frame.x + frame.nx * op.lateral;
      op.z = frame.z + frame.nz * op.lateral;
      op.heading = Math.atan2(nextFrame.tx, nextFrame.tz);

      op.rig.root.position.set(op.x, 0, op.z);
      op.rig.root.rotation.y = op.heading;
      op.rig.spinWheels((op.speed / 0.34) * safeDt);
    });
  }

  public getRanking(
    playerProgress: number,
    playerLap: number,
    playerFinished: boolean,
    playerCarName: string,
    playerProgressPct: number,
  ): RacerRankingItem[] {
    const items: RacerRankingItem[] = [
      {
        id: 'player',
        name: 'Você',
        carName: playerCarName,
        isPlayer: true,
        position: 1,
        progress: playerProgress,
        progressPct: playerProgressPct,
        color: '#38bdf8',
        lap: playerLap,
        finished: playerFinished,
      },
      ...this.opponents.map((op) => {
        const behindStart = op.lap === 1 && op.s > 0.9;
        const prog = op.finished ? this.totalLaps + 1 : behindStart ? op.s - 1 : op.lap - 1 + op.s;
        const pct = op.finished
          ? 100
          : Math.max(0, Math.min(99, Math.round(((op.lap - 1 + (behindStart ? 0 : op.s)) / this.totalLaps) * 100)));
        return {
          id: op.profile.id,
          name: op.profile.name,
          carName: op.carName,
          isPlayer: false,
          position: 1,
          progress: prog,
          progressPct: pct,
          color: op.color,
          lap: op.lap,
          finished: op.finished,
        };
      }),
    ];

    items.sort((a, b) => b.progress - a.progress);
    items.forEach((it, idx) => {
      it.position = idx + 1;
    });
    return items;
  }

  public getMinimapRacers(playerX: number, playerZ: number, playerHeading: number): MinimapRacer[] {
    return [
      ...this.opponents.map((op) => ({
        id: op.profile.id,
        x: op.x,
        z: op.z,
        heading: op.heading,
        isPlayer: false,
        color: op.color,
      })),
      {
        id: 'player',
        x: playerX,
        z: playerZ,
        heading: playerHeading,
        isPlayer: true,
        color: '#38bdf8',
      },
    ];
  }

  public dispose(): void {
    this.opponents.forEach((op) => {
      this.scene.remove(op.rig.root);
      op.rig.dispose();
    });
    this.sharedGlowGeo.dispose();
    this.sharedGlowMat.dispose();
  }
}

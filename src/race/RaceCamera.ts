import * as THREE from 'three';
import type { VehicleState } from './types';

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();

/**
 * Smooth Simcade 3rd-person chase camera.
 * Keeps the player R34 anchored in the lower center of the frame
 * with wide forward road visibility, speed-based FOV kick, corner lead,
 * trauma-based shake on nitro/collisions, and ground safety clamping.
 */
export class RaceCamera {
  private readonly camera: THREE.PerspectiveCamera;
  private currentPos = new THREE.Vector3();
  private currentLook = new THREE.Vector3();
  private smoothHeading = 0;
  private shakeTrauma = 0;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  public resetToCar(car: VehicleState): void {
    this.smoothHeading = car.heading;
    this.shakeTrauma = 0;
    const fwdX = Math.sin(car.heading);
    const fwdZ = Math.cos(car.heading);
    this.currentPos.set(car.x - fwdX * 7.6, 2.55, car.z - fwdZ * 7.6);
    this.currentLook.set(car.x + fwdX * 9.5, 1.05, car.z + fwdZ * 9.5);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
    this.camera.fov = 58;
    this.camera.updateProjectionMatrix();
  }

  public addShake(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  public update(car: VehicleState, rawDt: number, instant = false): void {
    const dt = Math.max(0.001, Math.min(0.05, rawDt));

    // Shortest-angle heading interpolation so turns feel buttery & lag gently behind chassis
    let deltaAngle = car.heading - this.smoothHeading;
    while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
    while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;

    if (instant) {
      this.smoothHeading = car.heading;
    } else {
      this.smoothHeading += deltaAngle * Math.min(1, 5.2 * dt);
    }

    const fwdX = Math.sin(this.smoothHeading);
    const fwdZ = Math.cos(this.smoothHeading);
    const speedRatio = Math.min(1, Math.abs(car.speed) / 78);

    // Dynamic chase distance pulls slightly further back under nitro / high speed
    const chaseDist = 7.4 + speedRatio * 1.15 + (car.nitroActive ? 0.85 : 0);
    const chaseHeight = 2.45 + speedRatio * 0.25;

    _desiredPos.set(car.x - fwdX * chaseDist, Math.max(1.25, chaseHeight), car.z - fwdZ * chaseDist);
    // Look down the track ahead of the R34 to maximize sightline for corners
    _desiredLook.set(car.x + fwdX * (10.5 + speedRatio * 4.5), 1.08, car.z + fwdZ * (10.5 + speedRatio * 4.5));

    if (instant) {
      this.currentPos.copy(_desiredPos);
      this.currentLook.copy(_desiredLook);
    } else {
      const posK = 8.5;
      const lookK = 10.5;
      this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, _desiredPos.x, posK, dt);
      this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, _desiredPos.y, posK, dt);
      this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, _desiredPos.z, posK, dt);
      this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, _desiredLook.x, lookK, dt);
      this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, _desiredLook.y, lookK, dt);
      this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, _desiredLook.z, lookK, dt);
    }

    // Never dip below ground plane
    if (this.currentPos.y < 1.2) this.currentPos.y = 1.2;

    // Trauma decay + micro vibration on nitro & collisions
    if (car.nitroActive) {
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.14);
    }
    this.shakeTrauma = Math.max(0, this.shakeTrauma - 2.6 * dt);
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 0.22;
    const now = performance.now() * 0.045;
    const sx = shakeMag > 0 ? Math.sin(now * 2.1) * shakeMag : 0;
    const sy = shakeMag > 0 ? Math.cos(now * 2.7) * shakeMag * 0.7 : 0;

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.currentLook.x, this.currentLook.y, this.currentLook.z);

    // Dynamic FOV rush with speed & nitro
    const targetFov = 58 + speedRatio * 12 + (car.nitroActive ? 6.5 : 0);
    if (instant) {
      this.camera.fov = targetFov;
    } else {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.8, dt);
    }
    this.camera.updateProjectionMatrix();
  }
}

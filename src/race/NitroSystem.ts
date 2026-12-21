/**
 * Pure Nitro Energy System.
 * Consumes energy while SHIFT is held and regenerates gradually after a brief cooldown.
 * Never activates when empty.
 */
export class NitroSystem {
  public energy = 100; // 0..100
  public active = false;
  private rechargeDelay = 0;

  private readonly drainPerSec = 26;
  private readonly regenPerSec = 9.5;
  private readonly regenCooldownSec = 1.1;

  public reset(initialEnergy = 100): void {
    this.energy = Math.max(0, Math.min(100, initialEnergy));
    this.active = false;
    this.rechargeDelay = 0;
  }

  public update(dt: number, requested: boolean, canBoost: boolean): boolean {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    const shouldActivate = requested && canBoost && (this.active ? this.energy > 0 : this.energy > 4);

    if (shouldActivate) {
      this.active = true;
      this.energy = Math.max(0, this.energy - this.drainPerSec * safeDt);
      this.rechargeDelay = this.regenCooldownSec;
      if (this.energy <= 0.1) {
        this.energy = 0;
        this.active = false;
      }
    } else {
      this.active = false;
      if (this.rechargeDelay > 0) {
        this.rechargeDelay = Math.max(0, this.rechargeDelay - safeDt);
      } else if (this.energy < 100) {
        this.energy = Math.min(100, this.energy + this.regenPerSec * safeDt);
      }
    }

    return this.active;
  }

  public getBoostMultiplier(): number {
    return this.active ? 1.52 : 1.0;
  }

  public getPercent(): number {
    return Math.round(this.energy);
  }
}

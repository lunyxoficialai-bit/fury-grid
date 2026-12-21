import { ONLINE_INPUT_SEND_HZ } from '../shared/onlineProtocol';
import type { OnlineInputPayload } from '../shared/onlineProtocol';

/**
 * Captures keyboard racing commands during an online match and sends them
 * cleanly to the authoritative Colyseus server at a fixed rate (20 Hz).
 * Never lets the client declare its own position, speed, or race finish!
 */
export class NetworkVehicleController {
  private seq = 0;
  private active = false;
  private timerId: number | null = null;
  private onSend: (payload: OnlineInputPayload) => void;
  private onPause?: () => void;

  public input = {
    throttle: false,
    reverse: false,
    left: false,
    right: false,
    brake: false,
    nitro: false,
  };

  private lastSentJson = '';

  constructor(onSend: (payload: OnlineInputPayload) => void, onPause?: () => void) {
    this.onSend = onSend;
    this.onPause = onPause;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      this.onPause?.();
      return;
    }
    if (!this.active) return;

    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault();
    }

    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.input.throttle = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.input.reverse = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = true;
    if (e.code === 'Space') this.input.brake = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.nitro = true;
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.input.throttle = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.input.reverse = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = false;
    if (e.code === 'Space') this.input.brake = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.nitro = false;
  };

  private handleBlur = () => {
    this.clear();
  };

  mount(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const intervalMs = Math.round(1000 / ONLINE_INPUT_SEND_HZ);
    this.timerId = window.setInterval(() => {
      if (!this.active) return;
      this.flush();
    }, intervalMs);
  }

  setActive(next: boolean): void {
    this.active = next;
    if (!next) {
      this.clear();
      this.flush(true);
    }
  }

  clear(): void {
    this.input.throttle = false;
    this.input.reverse = false;
    this.input.left = false;
    this.input.right = false;
    this.input.brake = false;
    this.input.nitro = false;
  }

  flush(force = false): void {
    const key = `${this.input.throttle}${this.input.reverse}${this.input.left}${this.input.right}${this.input.brake}${this.input.nitro}`;
    if (!force && key === this.lastSentJson && !this.input.throttle && !this.input.reverse && !this.input.brake) {
      return;
    }
    this.lastSentJson = key;
    this.seq += 1;
    this.onSend({
      seq: this.seq,
      throttle: this.input.throttle,
      reverse: this.input.reverse,
      left: this.input.left,
      right: this.input.right,
      brake: this.input.brake,
      nitro: this.input.nitro,
    });
  }

  unmount(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}

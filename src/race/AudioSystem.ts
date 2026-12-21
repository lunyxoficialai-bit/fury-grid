/**
 * Full Web Audio API procedural racing sound engine:
 *  - Inline-6 turbo engine (RB26DETT character) mapped to real RPM
 *  - Turbo spool whistle on throttle
 *  - Gear-shift blip/whoosh
 *  - Tire screech (bandpassed noise driven by slipFactor)
 *  - Braking air/pad hiss
 *  - Nitro jet roar when SHIFT is active
 *  - Collision impact thud
 *  - Soft track wind ambience
 */
export interface RaceAudioParams {
  rpm: number;
  speedKmh: number;
  throttle: boolean;
  brake: boolean;
  slipFactor: number;
  nitroActive: boolean;
  justShifted: boolean;
  collisionImpulse: number;
}

export class RaceAudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  private nitroFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;

  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private started = false;
  private muted = false;
  private paused = false;

  public start(): boolean {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return true;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted || this.paused ? 0 : 0.28;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared white noise buffer for screech, nitro jet, wind, and brake hiss
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuf;

      // 1. Inline-6 engine harmonics (sawtooth + triangle)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 110;

      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 340;
      engFilter.Q.value = 2.6;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.26;

      osc1.connect(engFilter);
      osc2.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // 2. Subtle turbo spool whine
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1200;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // 3. Tire screech noise loop
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1480;
      screechFilter.Q.value = 5.0;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();
      this.screechFilter = screechFilter;
      this.screechGain = screechGain;

      // 4. Nitro jet flame roar
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 460;
      nitroFilter.Q.value = 0.9;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();
      this.nitroFilter = nitroFilter;
      this.nitroGain = nitroGain;

      // 5. Soft high-speed wind ambience
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 380;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.02;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      this.started = true;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      return true;
    } catch {
      return false;
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.applyMasterGain();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted || this.paused ? 0 : 0.28;
    this.masterGain.gain.setTargetAtTime(target, now, 0.04);
  }

  public update(params: RaceAudioParams): void {
    if (!this.started || !this.ctx || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, (params.rpm - 900) / 7500));

    // Inline-6 firing frequency: RPM / 60 * 3
    const baseFreq = Math.max(36, (params.rpm / 60) * 3.0 * 0.52);
    this.engineOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.engineOsc2?.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.03);
    this.engineFilter?.frequency.setTargetAtTime(260 + rpmNorm * 1450 + (params.nitroActive ? 450 : 0), now, 0.05);
    this.engineGain?.gain.setTargetAtTime(
      params.throttle ? 0.36 + rpmNorm * 0.24 : 0.16 + rpmNorm * 0.12,
      now,
      0.04,
    );

    // Turbo spool whistle
    this.turboOsc?.frequency.setTargetAtTime(900 + rpmNorm * 1950, now, 0.07);
    this.turboGain?.gain.setTargetAtTime(
      params.throttle ? Math.max(0, rpmNorm - 0.3) * 0.045 : 0,
      now,
      0.08,
    );

    // Tire screech & braking hiss
    const screechAmt = Math.min(
      1,
      params.slipFactor * 0.9 + (params.brake && params.speedKmh > 35 ? 0.35 : 0),
    );
    this.screechGain?.gain.setTargetAtTime(screechAmt * 0.22, now, 0.04);
    this.screechFilter?.frequency.setTargetAtTime(1250 + screechAmt * 420, now, 0.05);

    // Nitro roar
    this.nitroGain?.gain.setTargetAtTime(params.nitroActive ? 0.42 : 0, now, 0.04);
    this.nitroFilter?.frequency.setTargetAtTime(params.nitroActive ? 680 + rpmNorm * 520 : 280, now, 0.05);

    // Speed wind
    const speedNorm = Math.min(1, params.speedKmh / 280);
    this.windGain?.gain.setTargetAtTime(0.015 + speedNorm * 0.14, now, 0.08);
    this.windFilter?.frequency.setTargetAtTime(280 + speedNorm * 950, now, 0.08);

    // Shift pop/blip
    if (params.justShifted) {
      this.triggerShiftPop();
    }

    // Barrier collision thud
    if (params.collisionImpulse > 0.12) {
      this.triggerCollisionThud(params.collisionImpulse);
    }
  }

  private triggerShiftPop(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  private triggerCollisionThud(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.65, intensity * 0.6), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public stop(): void {
    if (!this.ctx) return;
    try {
      void this.ctx.close();
    } catch {
      // Ignore close error
    }
    this.ctx = null;
    this.masterGain = null;
    this.started = false;
  }
}

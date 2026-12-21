/**
 * Procedural RB26DETT 2.6L Inline-6 Twin-Turbo Audio Synthesizer (Web Audio API).
 * Starts only after an explicit user interaction to satisfy browser autoplay rules.
 */
export class EngineAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscFundamental: OscillatorNode | null = null;
  private oscHarmonic2: OscillatorNode | null = null;
  private oscHarmonic3: OscillatorNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private isRunning = false;
  private lastThrottle = 0;
  private bovCooldown = 0;

  public start(): boolean {
    if (this.isRunning) return true;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.ctx.destination);

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 340;
      this.filter.Q.value = 2.4;
      this.filter.connect(this.masterGain);

      // Inline-6 firing order produces smooth 3rd-order harmonics
      this.oscFundamental = this.ctx.createOscillator();
      this.oscFundamental.type = 'sawtooth';
      this.oscFundamental.frequency.value = 46;

      this.oscHarmonic2 = this.ctx.createOscillator();
      this.oscHarmonic2.type = 'triangle';
      this.oscHarmonic2.frequency.value = 92;

      this.oscHarmonic3 = this.ctx.createOscillator();
      this.oscHarmonic3.type = 'sawtooth';
      this.oscHarmonic3.frequency.value = 138;

      const g1 = this.ctx.createGain();
      const g2 = this.ctx.createGain();
      const g3 = this.ctx.createGain();
      g1.gain.value = 0.36;
      g2.gain.value = 0.3;
      g3.gain.value = 0.14;

      this.oscFundamental.connect(g1).connect(this.filter);
      this.oscHarmonic2.connect(g2).connect(this.filter);
      this.oscHarmonic3.connect(g3).connect(this.filter);

      // Subtle intake/exhaust rasp noise
      const noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 420;
      noiseFilter.Q.value = 1.2;

      this.noiseGain = this.ctx.createGain();
      this.noiseGain.gain.value = 0.04;
      noise.connect(noiseFilter).connect(this.noiseGain).connect(this.masterGain);

      // Twin-turbo spool whistle
      this.oscTurbo = this.ctx.createOscillator();
      this.oscTurbo.type = 'sine';
      this.oscTurbo.frequency.value = 1400;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0.0;
      this.oscTurbo.connect(this.turboGain).connect(this.masterGain);

      this.oscFundamental.start();
      this.oscHarmonic2.start();
      this.oscHarmonic3.start();
      this.oscTurbo.start();
      noise.start();

      this.masterGain.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.08);
      this.isRunning = true;
      return true;
    } catch {
      return false;
    }
  }

  public updateThrottle(throttlePercent: number): void {
    if (!this.isRunning || !this.ctx) return;
    const t = Math.max(0, Math.min(1, throttlePercent / 100));
    const now = this.ctx.currentTime;

    // Trigger blow-off flutter if releasing high boost quickly
    if (this.lastThrottle > 0.55 && t < 0.25 && now > this.bovCooldown) {
      this.triggerBlowOff();
      this.bovCooldown = now + 0.8;
    }
    this.lastThrottle = t;

    const rpm = 920 + t * 7280;
    const baseFreq = (rpm / 60) * 3; // 3 firings per crank rev on I6

    this.oscFundamental?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.oscHarmonic2?.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.05);
    this.oscHarmonic3?.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.05);

    this.filter?.frequency.setTargetAtTime(280 + t * 1850, now, 0.06);
    this.noiseGain?.gain.setTargetAtTime(0.03 + t * 0.14, now, 0.06);
    this.oscTurbo?.frequency.setTargetAtTime(1250 + t * 2600, now, 0.09);
    this.turboGain?.gain.setTargetAtTime(t > 0.28 ? (t - 0.28) * 0.045 : 0, now, 0.08);
    this.masterGain?.gain.setTargetAtTime(0.14 + t * 0.14, now, 0.05);
  }

  private triggerBlowOff(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.36);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (this.ctx.sampleRate * 0.09));
      const flutter = 0.55 + 0.45 * Math.sin((i / this.ctx.sampleRate) * 78);
      ch[i] = (Math.random() * 2 - 1) * env * flutter;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.35);
    bp.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.18;

    src.connect(bp).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  public stop(): void {
    if (!this.isRunning) return;
    try {
      this.masterGain?.gain.setTargetAtTime(0.0, this.ctx?.currentTime ?? 0, 0.04);
      const oldCtx = this.ctx;
      setTimeout(() => {
        void oldCtx?.close();
      }, 120);
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.masterGain = null;
    this.oscFundamental = null;
    this.oscHarmonic2 = null;
    this.oscHarmonic3 = null;
    this.oscTurbo = null;
    this.turboGain = null;
    this.filter = null;
    this.noiseGain = null;
    this.isRunning = false;
  }
}

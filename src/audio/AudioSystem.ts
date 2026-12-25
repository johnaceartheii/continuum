/**
 * Fully procedural audio — no sound files. Everything is synthesized with
 * the Web Audio API: engine drone, mining laser, footsteps, FTL sweeps,
 * UI clicks and a quiet ambient bed.
 *
 * Must be started from a user gesture (browser autoplay policy): call
 * ensureStarted() from a keydown/click handler.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private started = false;
  private muted = false;

  // Engine
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;

  // Mining laser
  private miningGain: GainNode | null = null;
  private miningFilter: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  ensureStarted(): void {
    if (this.started) {
      void this.ctx?.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.started = true;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    this.noiseBuffer = this.makeNoiseBuffer(2);
    this.startEngine();
    this.startMining();
    this.startAmbient();
  }

  private makeNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private startEngine(): void {
    const ctx = this.ctx!;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 300;
    this.engineFilter.Q.value = 2;

    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 55.7; // detuned for thickness

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master!);
    this.engineOsc1.start();
    this.engineOsc2.start();
  }

  /** throttle 0-1, boosting bool, speedRatio 0-1 */
  setEngine(throttle: number, boosting: boolean, speedRatio: number): void {
    if (!this.ctx || !this.engineGain || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const freq = 45 + throttle * 60 + speedRatio * 40 + (boosting ? 25 : 0);
    this.engineOsc1!.frequency.setTargetAtTime(freq, t, 0.08);
    this.engineOsc2!.frequency.setTargetAtTime(freq * 1.013, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(200 + throttle * 700 + (boosting ? 900 : 0), t, 0.1);
    const gain = throttle > 0 ? 0.07 + throttle * 0.1 + (boosting ? 0.05 : 0) : 0.015;
    this.engineGain.gain.setTargetAtTime(gain, t, 0.12);
  }

  private startMining(): void {
    const ctx = this.ctx!;
    this.miningGain = ctx.createGain();
    this.miningGain.gain.value = 0;
    this.miningFilter = ctx.createBiquadFilter();
    this.miningFilter.type = 'bandpass';
    this.miningFilter.frequency.value = 1400;
    this.miningFilter.Q.value = 6;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    noise.connect(this.miningFilter);
    this.miningFilter.connect(this.miningGain);
    this.miningGain.connect(this.master!);
    noise.start();

    // Low motor hum under the laser
    const hum = ctx.createOscillator();
    hum.type = 'square';
    hum.frequency.value = 95;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.25;
    hum.connect(humGain);
    humGain.connect(this.miningGain);
    hum.start();
  }

  setMining(active: boolean): void {
    if (!this.ctx || !this.miningGain) return;
    this.miningGain.gain.setTargetAtTime(active ? 0.16 : 0, this.ctx.currentTime, 0.05);
  }

  /** Short filtered noise burst + low thump for a footstep. */
  footstep(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500 + Math.random() * 300;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    src.start(t);
    src.stop(t + 0.15);

    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(90, t);
    thump.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.08, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    thump.connect(thumpGain);
    thumpGain.connect(this.master!);
    thump.start(t);
    thump.stop(t + 0.15);
  }

  /** Rising charge tone for FTL spool-up. */
  ftlCharge(duration = 3): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(900, t + duration);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(4000, t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + duration * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    osc.start(t);
    osc.stop(t + duration + 0.1);
  }

  /** Whoosh + boom for the hyperspace jump. */
  ftlJump(duration = 2): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(6000, t + duration * 0.5);
    filter.frequency.exponentialRampToValueAtTime(200, t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + duration * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    src.start(t);
    src.stop(t + duration + 0.1);

    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(120, t + duration * 0.45);
    boom.frequency.exponentialRampToValueAtTime(35, t + duration);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, t + duration * 0.45);
    boomGain.gain.exponentialRampToValueAtTime(0.3, t + duration * 0.5);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + duration + 0.3);
    boom.connect(boomGain);
    boomGain.connect(this.master!);
    boom.start(t + duration * 0.45);
    boom.stop(t + duration + 0.4);
  }

  /** Docking clamp / UI confirmation thump. */
  thump(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(35, t + 0.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.master!);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  /** Short UI blip. */
  click(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 720;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain);
    gain.connect(this.master!);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  private startAmbient(): void {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.value = 0.012;
    gain.connect(this.master!);
    for (const freq of [38, 55.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }
}

export type MetronomeSound = 'woodblock' | 'click' | 'beep';

export interface MetronomeConfig {
  bpm: number;
  beatsPerMeasure: number;
  accentFirstBeat: boolean;
  sound: MetronomeSound;
}

export type BeatCallback = (beatIndex: number, isAccent: boolean) => void;

/**
 * Precision Web Audio metronome engine using lookahead scheduling
 * driven by AudioContext.currentTime for rock-solid timing without drift.
 */
export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private schedulerId: number | null = null;
  private visualTimers: Set<number> = new Set();

  private isRunning = false;
  private currentBeat = 0;
  private nextNoteTime = 0;

  private config: MetronomeConfig;
  private onBeat: BeatCallback;

  private readonly lookaheadMs = 25;
  private readonly scheduleAheadSec = 0.1;

  constructor(initialConfig: MetronomeConfig, onBeat: BeatCallback) {
    this.config = { ...initialConfig };
    this.onBeat = onBeat;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.03);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
    }
    return buffer;
  }

  updateConfig(partial: Partial<MetronomeConfig>): void {
    const prevBeats = this.config.beatsPerMeasure;
    this.config = { ...this.config, ...partial };
    if (partial.beatsPerMeasure && partial.beatsPerMeasure !== prevBeats) {
      this.currentBeat = this.currentBeat % this.config.beatsPerMeasure;
    }
  }

  start(): void {
    if (this.isRunning) return;

    const ctx = this.ensureContext();
    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;

    this.scheduler();
    this.schedulerId = window.setInterval(() => this.scheduler(), this.lookaheadMs);
  }

  stop(): void {
    this.isRunning = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    for (const timerId of this.visualTimers) {
      window.clearTimeout(timerId);
    }
    this.visualTimers.clear();
  }

  dispose(): void {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.noiseBuffer = null;
  }

  private scheduler(): void {
    if (!this.isRunning || !this.ctx) return;

    while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadSec) {
      const beatIndex = this.currentBeat;
      const isAccent = this.config.accentFirstBeat && beatIndex === 0;

      this.scheduleSound(this.nextNoteTime, isAccent);
      this.scheduleVisual(this.nextNoteTime, beatIndex, isAccent);

      const secondsPerBeat = 60 / this.config.bpm;
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.config.beatsPerMeasure;
    }
  }

  private scheduleVisual(noteTime: number, beatIndex: number, isAccent: boolean): void {
    if (!this.ctx) return;
    const delayMs = Math.max(0, (noteTime - this.ctx.currentTime) * 1000);
    const timerId = window.setTimeout(() => {
      this.visualTimers.delete(timerId);
      if (this.isRunning) {
        this.onBeat(beatIndex, isAccent);
      }
    }, delayMs);
    this.visualTimers.add(timerId);
  }

  private scheduleSound(time: number, isAccent: boolean): void {
    if (!this.ctx) return;

    switch (this.config.sound) {
      case 'woodblock':
        this.playWoodblock(this.ctx, time, isAccent);
        break;
      case 'click':
        this.playClick(this.ctx, time, isAccent);
        break;
      case 'beep':
        this.playBeep(this.ctx, time, isAccent);
        break;
    }
  }

  private playWoodblock(ctx: AudioContext, time: number, isAccent: boolean): void {
    // Resonant woodblock tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = isAccent ? 980 : 720;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.12, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.015);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(isAccent ? 0.8 : 0.55, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.07);

    // Subtle percussive strike transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isAccent ? 2400 : 1800, time);
      filter.Q.setValueAtTime(3, time);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(isAccent ? 0.35 : 0.22, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(time);
      noise.stop(time + 0.025);
    }
  }

  private playClick(ctx: AudioContext, time: number, isAccent: boolean): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 2200 : 1500, time);
    osc.frequency.exponentialRampToValueAtTime(isAccent ? 900 : 650, time + 0.018);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(isAccent ? 0.85 : 0.55, time + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.024);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.028);
  }

  private playBeep(ctx: AudioContext, time: number, isAccent: boolean): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccent ? 1100 : 780, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(isAccent ? 0.65 : 0.42, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.055);
  }
}

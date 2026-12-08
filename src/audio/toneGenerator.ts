/**
 * Clean, warm reference pitch generator for tuning by ear.
 * Uses a fundamental sine + gentle filtered triangle harmonic so low guitar
 * strings (like E2 = 82.4 Hz) remain audible even on small phone speakers.
 */
export class ToneGenerator {
  private ctx: AudioContext | null = null;
  private fundamentalOsc: OscillatorNode | null = null;
  private harmonicOsc: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private isPlaying = false;

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  play(frequency: number): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    if (this.isPlaying && this.fundamentalOsc && this.harmonicOsc) {
      this.fundamentalOsc.frequency.setTargetAtTime(frequency, now, 0.015);
      this.harmonicOsc.frequency.setTargetAtTime(frequency * 2, now, 0.015);
      return;
    }

    this.cleanupNodes();

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.22, now + 0.03);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2400, frequency * 5), now);

    // Fundamental sine wave
    const fundamentalOsc = ctx.createOscillator();
    fundamentalOsc.type = 'sine';
    fundamentalOsc.frequency.setValueAtTime(frequency, now);
    const fundamentalGain = ctx.createGain();
    fundamentalGain.gain.setValueAtTime(0.75, now);

    // Subtle 2nd harmonic so low notes (E2/D2) cut through tiny phone speakers
    const harmonicOsc = ctx.createOscillator();
    harmonicOsc.type = 'triangle';
    harmonicOsc.frequency.setValueAtTime(frequency * 2, now);
    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.25, now);

    fundamentalOsc.connect(fundamentalGain);
    harmonicOsc.connect(harmonicGain);
    fundamentalGain.connect(filter);
    harmonicGain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    fundamentalOsc.start(now);
    harmonicOsc.start(now);

    this.fundamentalOsc = fundamentalOsc;
    this.harmonicOsc = harmonicOsc;
    this.masterGain = masterGain;
    this.isPlaying = true;
  }

  updateFrequency(frequency: number): void {
    if (!this.isPlaying || !this.ctx || !this.fundamentalOsc || !this.harmonicOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    this.fundamentalOsc.frequency.setTargetAtTime(frequency, now, 0.015);
    this.harmonicOsc.frequency.setTargetAtTime(frequency * 2, now, 0.015);
  }

  stop(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) {
      this.cleanupNodes();
      return;
    }

    const now = this.ctx.currentTime;
    const gain = this.masterGain;
    const osc1 = this.fundamentalOsc;
    const osc2 = this.harmonicOsc;

    this.masterGain = null;
    this.fundamentalOsc = null;
    this.harmonicOsc = null;
    this.isPlaying = false;

    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc1?.stop(now + 0.04);
      osc2?.stop(now + 0.04);
    } catch {
      // Ignore already stopped oscillators
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
  }

  private cleanupNodes(): void {
    try {
      this.fundamentalOsc?.stop();
      this.harmonicOsc?.stop();
    } catch {
      // Ignore
    }
    this.fundamentalOsc = null;
    this.harmonicOsc = null;
    this.masterGain = null;
    this.isPlaying = false;
  }
}

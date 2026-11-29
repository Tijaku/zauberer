import type { CardKind } from '@wizcord/shared';

/**
 * Procedural, dependency-free sound engine for the Wizcord table.
 *
 * All sounds are synthesised with the native Web Audio API – no asset files,
 * no network requests, no Discord proxy complications. The AudioContext is
 * created lazily and resumed on the first real user interaction.
 */

const VOLUME_KEY = 'wizcord.audio.volume';
const MUTED_KEY = 'wizcord.audio.muted';
const DEFAULT_VOLUME = 0.4;

type NoiseColor = 'white' | 'pink';
type FilterKind = 'highpass' | 'bandpass' | 'lowpass';

interface ToneOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  duration: number;
  gain: number;
  attack?: number;
  delay?: number;
  vibrato?: { rate: number; depth: number };
}

interface NoiseOptions {
  color?: NoiseColor;
  duration: number;
  filter: FilterKind;
  frequency: number;
  q?: number;
  gain: number;
  attack?: number;
  playbackRate?: number;
  delay?: number;
}

type AudioContextConstructor = typeof AudioContext;

function readVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_VOLUME;
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (raw === null) return DEFAULT_VOLUME;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

function readMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in restricted Discord/iframe contexts.
  }
}

class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private volume = DEFAULT_VOLUME;
  private muted = false;
  private readonly listeners = new Set<() => void>();
  private readonly lastPlayed = new Map<string, number>();

  constructor() {
    this.volume = readVolume();
    this.muted = readMuted();
  }

  /* ------------------------------------------------------------------ */
  /* Settings & lifecycle                                               */
  /* ------------------------------------------------------------------ */

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getVolume(): number {
    return this.volume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setVolume(value: number): void {
    this.volume = Math.min(1, Math.max(0, value));
    writeStorage(VOLUME_KEY, String(this.volume));
    if (this.volume > 0 && this.muted) this.muted = false;
    writeStorage(MUTED_KEY, String(this.muted));
    this.applyMaster();
    this.emit();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeStorage(MUTED_KEY, String(this.muted));
    this.applyMaster();
    this.emit();
  }

  toggleMuted(): void {
    this.setMuted(!this.muted);
  }

  /** Creates/resumes the context. Safe to call on every user interaction. */
  unlock(): AudioContext | null {
    return this.ensureContext();
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  private applyMaster(): void {
    if (!this.context || !this.master) return;
    this.master.gain.setTargetAtTime(
      this.muted ? 0 : this.volume,
      this.context.currentTime,
      0.02,
    );
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.context) {
      const Ctor: AudioContextConstructor | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
      if (!Ctor) return null;

      try {
        this.context = new Ctor();
      } catch {
        return null;
      }

      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.context.destination);
      this.whiteNoise = this.createNoiseBuffer('white');
      this.pinkNoise = this.createNoiseBuffer('pink');
    }

    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
    return this.context;
  }

  /** Per-sound throttle plus a small random detune keeps repeats organic. */
  private ready(key: string, throttleMs: number): boolean {
    if (this.muted || this.volume <= 0) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastPlayed.get(key) ?? -Number.POSITIVE_INFINITY;
    if (now - last < throttleMs) return false;
    this.lastPlayed.set(key, now);
    return this.ensureContext() !== null;
  }

  private variation(): number {
    return 0.95 + Math.random() * 0.1;
  }

  private createNoiseBuffer(color: NoiseColor): AudioBuffer {
    const ctx = this.context!;
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (color === 'white') {
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return buffer;
    }

    // Paul Kellet's pink-noise approximation – softer than plain white noise.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private noise(options: NoiseOptions): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + (options.delay ?? 0);
    const duration = Math.max(0.02, options.duration);
    const attack = Math.min(options.attack ?? 0.002, duration * 0.5);

    const source = ctx.createBufferSource();
    source.buffer = options.color === 'pink' ? this.pinkNoise : this.whiteNoise;
    source.playbackRate.value = (options.playbackRate ?? 1) * this.variation();

    const filter = ctx.createBiquadFilter();
    filter.type = options.filter;
    filter.frequency.value = options.frequency * this.variation();
    filter.Q.value = options.q ?? 0.7;

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start(start);
    source.stop(start + duration + 0.03);
  }

  private tone(options: ToneOptions): void {
    const ctx = this.context;
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + (options.delay ?? 0);
    const duration = Math.max(0.04, options.duration);
    const attack = Math.min(options.attack ?? 0.008, duration * 0.5);
    const pitch = options.freq * this.variation();
    const ratio = options.freq > 0 ? pitch / options.freq : 1;

    const oscillator = ctx.createOscillator();
    oscillator.type = options.type ?? 'sine';
    oscillator.frequency.setValueAtTime(pitch, start);
    if (options.endFreq) {
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, options.endFreq * ratio),
        start + duration,
      );
    }

    let lfo: OscillatorNode | null = null;
    if (options.vibrato) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = options.vibrato.rate;
      const depth = ctx.createGain();
      depth.gain.value = options.vibrato.depth;
      lfo.connect(depth);
      depth.connect(oscillator.detune);
      lfo.start(start);
      lfo.stop(start + duration + 0.03);
    }

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  /* ------------------------------------------------------------------ */
  /* Game sounds                                                        */
  /* ------------------------------------------------------------------ */

  /** Soft paper brush when hovering a playable hand card (~30 ms). */
  playCardHover(): void {
    if (!this.ready('hover', 70)) return;
    this.noise({
      color: 'pink',
      duration: 0.03,
      filter: 'highpass',
      frequency: 2400,
      q: 0.5,
      gain: 0.05,
      attack: 0.004,
    });
  }

  /** Card flicking onto the wooden table (~120 ms). */
  playCardPlay(): void {
    if (!this.ready('play', 55)) return;
    this.noise({
      color: 'white',
      duration: 0.07,
      filter: 'bandpass',
      frequency: 1300,
      q: 0.8,
      gain: 0.15,
      attack: 0.002,
    });
    this.tone({
      freq: 110,
      endFreq: 55,
      type: 'triangle',
      duration: 0.12,
      gain: 0.2,
      attack: 0.002,
    });
  }

  /** Crisp deal/snip at the start of a round (~80 ms). */
  playCardDeal(): void {
    if (!this.ready('deal', 120)) return;
    this.noise({
      color: 'white',
      duration: 0.075,
      filter: 'bandpass',
      frequency: 2700,
      q: 1.2,
      gain: 0.2,
      attack: 0.001,
    });
    this.tone({ freq: 420, endFreq: 260, type: 'triangle', duration: 0.045, gain: 0.05 });
  }

  /** Damped brass/coin confirmation for a placed bid (~250 ms). */
  playBidSelect(): void {
    if (!this.ready('bid', 90)) return;
    this.tone({ freq: 523.25, type: 'triangle', duration: 0.25, gain: 0.12, attack: 0.004 });
    this.tone({ freq: 783.99, type: 'sine', duration: 0.22, gain: 0.09, attack: 0.005, delay: 0.012 });
    this.tone({ freq: 1567.98, type: 'sine', duration: 0.16, gain: 0.025, attack: 0.003, delay: 0.008 });
  }

  /** Warm arcane harp/bell cue when it becomes your turn (~400 ms). */
  playYourTurn(): void {
    if (!this.ready('turn', 400)) return;
    const chord = [293.66, 440, 587.33]; // D4 + A4 + D5
    chord.forEach((freq, index) => {
      this.tone({
        freq,
        type: index === 1 ? 'sine' : 'triangle',
        duration: 0.4,
        gain: 0.1 - index * 0.02,
        attack: 0.018,
        delay: index * 0.015,
      });
      this.tone({
        freq,
        type: 'sine',
        duration: 0.32,
        gain: 0.028 - index * 0.006,
        attack: 0.02,
        delay: 0.13 + index * 0.015,
      });
    });
  }

  /** Shimmering ascending chime when a wizard is played (~600 ms). */
  playWizardCard(): void {
    if (!this.ready('wizard', 250)) return;
    const notes = [293.66, 440, 587.33, 880, 1174.66];
    notes.forEach((freq, index) => {
      const delay = index * 0.075;
      this.tone({
        freq,
        type: 'sine',
        duration: 0.6 - index * 0.05,
        gain: 0.085 - index * 0.009,
        attack: 0.012,
        delay,
        vibrato: { rate: 6.2, depth: 5 },
      });
      this.tone({
        freq: freq * 2,
        type: 'sine',
        duration: 0.3,
        gain: 0.014,
        attack: 0.01,
        delay: delay + 0.02,
      });
    });
    this.noise({
      color: 'pink',
      duration: 0.35,
      filter: 'bandpass',
      frequency: 4200,
      q: 0.6,
      gain: 0.035,
      attack: 0.08,
    });
  }

  /** Playful descending jester bells (~350 ms). */
  playJesterCard(): void {
    if (!this.ready('jester', 200)) return;
    this.tone({ freq: 660, endFreq: 440, type: 'triangle', duration: 0.1, gain: 0.11, attack: 0.003 });
    this.tone({
      freq: 520,
      endFreq: 330,
      type: 'triangle',
      duration: 0.14,
      gain: 0.09,
      attack: 0.003,
      delay: 0.09,
    });
    this.noise({
      color: 'white',
      duration: 0.05,
      filter: 'bandpass',
      frequency: 1900,
      q: 1.1,
      gain: 0.08,
      delay: 0.09,
    });
  }

  /** Gathering rustle; a warm gold chord is added when you win the trick. */
  playTrickWon(ownTrick: boolean): void {
    if (!this.ready('trick', 260)) return;
    this.noise({
      color: 'pink',
      duration: 0.08,
      filter: 'highpass',
      frequency: 1800,
      q: 0.5,
      gain: 0.11,
      attack: 0.003,
    });
    this.noise({
      color: 'pink',
      duration: 0.09,
      filter: 'highpass',
      frequency: 2100,
      q: 0.5,
      gain: 0.09,
      attack: 0.003,
      delay: 0.11,
    });
    if (!ownTrick) return;

    [261.63, 329.63, 392].forEach((freq, index) => {
      this.tone({
        freq,
        type: index === 1 ? 'sine' : 'triangle',
        duration: 0.48,
        gain: 0.08,
        attack: 0.02,
        delay: 0.04 + index * 0.012,
      });
    });
  }

  /** Quiet tavern/parchment chord for the round summary (~700 ms). */
  playRoundEnd(): void {
    if (!this.ready('roundEnd', 700)) return;
    this.noise({
      color: 'pink',
      duration: 0.14,
      filter: 'lowpass',
      frequency: 900,
      q: 0.4,
      gain: 0.06,
      attack: 0.03,
    });
    [196, 293.66, 392, 493.88].forEach((freq, index) => {
      this.tone({
        freq,
        type: index % 2 === 0 ? 'triangle' : 'sine',
        duration: 0.7,
        gain: 0.075 - index * 0.01,
        attack: 0.035,
        delay: index * 0.025,
      });
    });
  }

  /** Dispatch helper used for newly observed cards in the trick. */
  playCardForKind(kind: CardKind): void {
    if (kind === 'wizard') this.playWizardCard();
    else if (kind === 'jester') this.playJesterCard();
    else this.playCardPlay();
  }
}

export const soundEngine = new SoundEngine();

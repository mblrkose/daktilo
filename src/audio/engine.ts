import type { AmbienceId } from '../settings/defaults';

export interface EngineSettings {
  sound: boolean;
  keySounds: boolean;
  bell: boolean;
  carriageReturn: boolean;
  volume: number;
  ambience: AmbienceId;
}

interface BurstOptions {
  type?: BiquadFilterType;
  f: number;
  f2?: number;
  q?: number;
  duration: number;
  gain: number;
  rate?: number;
  delay?: number;
  to?: AudioNode;
}

interface ToneOptions {
  wave?: OscillatorType;
  f: number;
  f2?: number;
  duration: number;
  gain: number;
  delay?: number;
  to?: AudioNode;
}

/**
 * Every typewriter and ambience sound is synthesised with the Web Audio API:
 * no audio files, nothing to download. The context is created lazily on the
 * first key press or pointer gesture, as browsers require.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fx: GainNode | null = null;
  private bed: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private brown: AudioBuffer | null = null;
  private volume = 0.7;
  private soundOn = true;
  private keySounds = true;
  private bellOn = true;
  private carriageOn = true;
  private ambience: AmbienceId = 'silence';
  private ambienceTimers: number[] = [];
  private ambienceGeneration = 0;

  get running(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Creates/resumes the audio context. Returns true when sound can play. */
  async wake(): Promise<boolean> {
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      let ctx: AudioContext;
      try {
        ctx = new Ctor();
      } catch {
        return false;
      }
      const compressor = ctx.createDynamicsCompressor();
      this.master = ctx.createGain();
      this.fx = ctx.createGain();
      this.bed = ctx.createGain();
      this.fx.connect(this.master);
      this.bed.connect(this.master);
      this.master.connect(compressor);
      compressor.connect(ctx.destination);

      const seconds = 2 * ctx.sampleRate;
      this.noise = ctx.createBuffer(1, seconds, ctx.sampleRate);
      this.brown = ctx.createBuffer(1, seconds, ctx.sampleRate);
      const white = this.noise.getChannelData(0);
      const brown = this.brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < seconds; i += 1) {
        const n = 2 * Math.random() - 1;
        white[i] = n;
        last = (last + 0.02 * n) / 1.02;
        brown[i] = last * 3.5;
      }
      this.ctx = ctx;
      this.applyVolume();
      this.syncAmbience();
    }
    try {
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch {
      return false;
    }
    return this.ctx.state === 'running';
  }

  configure(partial: Partial<EngineSettings>): void {
    if (partial.sound !== undefined) this.soundOn = partial.sound;
    if (partial.keySounds !== undefined) this.keySounds = partial.keySounds;
    if (partial.bell !== undefined) this.bellOn = partial.bell;
    if (partial.carriageReturn !== undefined) this.carriageOn = partial.carriageReturn;
    if (partial.volume !== undefined) this.volume = Math.max(0, Math.min(100, partial.volume)) / 100;
    this.applyVolume();
    if (partial.sound !== undefined) this.syncAmbience();
    if (partial.ambience !== undefined && partial.ambience !== this.ambience) {
      this.ambience = partial.ambience;
      this.syncAmbience();
    }
  }

  private applyVolume(): void {
    if (!this.master || !this.ctx) return;
    const target = this.soundOn ? Math.pow(this.volume, 1.6) : 0;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  private get audible(): boolean {
    return this.ctx !== null && this.ctx.state === 'running' && this.soundOn && this.master !== null;
  }

  private rand(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  private burst(o: BurstOptions): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const at = ctx.currentTime + (o.delay ?? 0);
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.playbackRate.value = o.rate ?? 1;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'bandpass';
    filter.Q.value = o.q ?? 1;
    filter.frequency.setValueAtTime(o.f, at);
    if (o.f2) filter.frequency.exponentialRampToValueAtTime(o.f2, at + o.duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(o.gain, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + o.duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(o.to ?? this.fx ?? this.master!);
    source.start(at, Math.random() * 1.5);
    source.stop(at + o.duration + 0.03);
  }

  private tone(o: ToneOptions): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const at = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.wave ?? 'sine';
    osc.frequency.setValueAtTime(o.f, at);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, at + o.duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(o.gain, at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + o.duration);
    osc.connect(gain);
    gain.connect(o.to ?? this.fx ?? this.master!);
    osc.start(at);
    osc.stop(at + o.duration + 0.03);
  }

  /** One typewriter key: a bright click, a short body knock, a tiny second tick. */
  key(): void {
    if (!this.audible || !this.keySounds) return;
    const pitch = this.rand(0.93, 1.08);
    this.burst({ f: this.rand(2100, 3200), q: 0.9, duration: 0.036, gain: 0.5, rate: pitch });
    this.burst({ type: 'highpass', f: 6000, duration: 0.012, gain: 0.16 });
    this.tone({ wave: 'triangle', f: 200 * pitch, f2: 88, duration: 0.06, gain: 0.26 });
    this.burst({ f: 1700, q: 1.4, duration: 0.02, gain: 0.07, delay: 0.045 });
  }

  /** Space bar: heavier, duller. */
  space(): void {
    if (!this.audible || !this.keySounds) return;
    this.burst({ type: 'lowpass', f: this.rand(520, 760), duration: 0.075, gain: 0.5 });
    this.tone({ f: 112, f2: 64, duration: 0.085, gain: 0.3 });
    this.burst({ f: 1500, q: 1.2, duration: 0.02, gain: 0.06, delay: 0.04 });
  }

  erase(): void {
    if (!this.audible || !this.keySounds) return;
    this.burst({ f: 1350, q: 2, duration: 0.03, gain: 0.2 });
  }

  /** A key that does nothing in forward-only mode: a soft wooden thud. */
  blocked(): void {
    if (!this.audible) return;
    this.tone({ wave: 'triangle', f: 92, f2: 58, duration: 0.09, gain: 0.25 });
  }

  /** The margin bell, eight characters before the edge. */
  bell(): void {
    if (!this.audible || !this.bellOn) return;
    const f = 2637;
    this.tone({ f, duration: 1.4, gain: 0.15 });
    this.tone({ f: f * 2.006, duration: 0.6, gain: 0.045 });
    this.tone({ f: f * 2.98, duration: 0.25, gain: 0.02 });
    this.burst({ type: 'highpass', f: 5200, duration: 0.01, gain: 0.1 });
  }

  /** Carriage return: the ratchet run and the thump at the left margin. */
  carriageReturn(): void {
    if (!this.audible || !this.carriageOn) return;
    this.burst({ f: 900, f2: 2500, q: 1.5, duration: 0.2, gain: 0.13 });
    for (let i = 0; i < 11; i += 1) {
      this.burst({ f: 2900, q: 4, duration: 0.01, gain: 0.15, delay: 0.016 * i });
    }
    this.tone({ wave: 'triangle', f: 150, f2: 62, duration: 0.1, gain: 0.42, delay: 0.2 });
    this.burst({ type: 'lowpass', f: 500, duration: 0.08, gain: 0.4, delay: 0.2 });
  }

  /** Reconciles the ambience bed with the current sound/ambience selection. */
  syncAmbience(): void {
    if (!this.ctx) return;
    if (!this.soundOn) this.stopAmbience();
    else this.startAmbience();
  }

  /** Starts the currently selected ambience (called once the context exists). */
  startAmbience(): void {
    if (!this.ctx) return;
    this.stopAmbience();
    const generation = this.ambienceGeneration;
    const id = this.ambience;
    if (id === 'silence' || !this.soundOn) return;
    if (id === 'rain') this.buildRain(generation);
    else if (id === 'fire') this.buildFire(generation);
    else if (id === 'nature') this.buildNature(generation);
  }

  private ambienceGains: GainNode[] = [];
  private ambienceSources: AudioScheduledSourceNode[] = [];

  private stopAmbience(): void {
    this.ambienceGeneration += 1;
    const ctx = this.ctx;
    for (const timer of this.ambienceTimers) {
      window.clearInterval(timer);
      window.clearTimeout(timer);
    }
    this.ambienceTimers = [];
    const gains = this.ambienceGains;
    const sources = this.ambienceSources;
    this.ambienceGains = [];
    this.ambienceSources = [];
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const gain of gains) {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.12);
      } catch {
        // ignore
      }
    }
    for (const source of sources) {
      try {
        source.stop(now + 0.8);
      } catch {
        // already stopped
      }
    }
    window.setTimeout(() => {
      for (const node of [...gains, ...sources]) {
        try {
          node.disconnect();
        } catch {
          // disconnected
        }
      }
    }, 1000);
  }

  private loop(buffer: AudioBuffer, filters: [BiquadFilterType, number][], gainValue: number): void {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    let tail: AudioNode = source;
    for (const [type, frequency] of filters) {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.5;
      tail.connect(filter);
      tail = filter;
    }
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + 1.4);
    tail.connect(gain);
    gain.connect(this.bed!);
    source.start();
    this.ambienceSources.push(source);
    this.ambienceGains.push(gain);
  }

  private buildRain(generation: number): void {
    this.loop(this.noise!, [['highpass', 1400], ['lowpass', 7500]], 0.035);
    this.loop(this.brown!, [['lowpass', 420]], 0.24);
    // Occasional heavier gusts.
    this.ambienceTimers.push(
      window.setInterval(() => {
        if (generation !== this.ambienceGeneration || !this.audible) return;
        if (Math.random() > 0.35) return;
        const at = this.ctx!.currentTime;
        const gain = this.ctx!.createGain();
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(this.rand(0.02, 0.05), at + 0.6);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
        gain.connect(this.bed!);
        this.ambienceGains.push(gain);
        window.setTimeout(() => gain.disconnect(), 2600);
      }, 3200),
    );
  }

  private buildFire(generation: number): void {
    this.loop(this.brown!, [['lowpass', 520]], 0.3);
    this.loop(this.noise!, [['bandpass', 240], ['lowpass', 900]], 0.02);
    this.ambienceTimers.push(
      window.setInterval(() => {
        if (generation !== this.ambienceGeneration || !this.audible) return;
        if (Math.random() > 0.6) return;
        this.burst({
          type: 'highpass',
          f: this.rand(1800, 4200),
          duration: this.rand(0.008, 0.03),
          gain: this.rand(0.03, 0.11),
          to: this.bed!,
        });
        if (Math.random() > 0.8) {
          this.burst({
            type: 'bandpass',
            f: this.rand(500, 900),
            q: 2,
            duration: this.rand(0.02, 0.05),
            gain: this.rand(0.05, 0.12),
            to: this.bed!,
          });
        }
      }, 110),
    );
  }

  private buildNature(generation: number): void {
    // Wind: filtered noise whose filter drifts slowly.
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise!;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 1.5);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.bed!);
    source.start();
    this.ambienceSources.push(source);
    this.ambienceGains.push(gain);

    const swell = window.setInterval(() => {
      if (generation !== this.ambienceGeneration) return;
      const t = ctx.currentTime;
      filter.frequency.setTargetAtTime(this.rand(360, 760), t, 1.8);
      gain.gain.setTargetAtTime(this.rand(0.03, 0.07), t, 1.6);
    }, 2200);
    this.ambienceTimers.push(swell);

    // Leaf rustle: a very soft high band.
    this.loop(this.noise!, [['highpass', 3800], ['lowpass', 9000]], 0.008);

    const chirp = (): void => {
      if (generation !== this.ambienceGeneration || !this.audible) return;
      const notes = 1 + Math.floor(Math.random() * 3);
      const base = this.rand(2500, 3600);
      for (let i = 0; i < notes; i += 1) {
        this.tone({
          f: base + this.rand(-200, 300),
          f2: base + this.rand(500, 1100),
          duration: this.rand(0.06, 0.11),
          gain: this.rand(0.025, 0.045),
          delay: i * 0.13,
          to: this.bed!,
        });
      }
    };
    const schedule = (): void => {
      if (generation !== this.ambienceGeneration) return;
      if (Math.random() > 0.35) chirp();
      this.ambienceTimers.push(window.setTimeout(schedule, this.rand(2600, 7500)));
    };
    this.ambienceTimers.push(window.setTimeout(schedule, this.rand(1200, 3500)));
  }

  dispose(): void {
    this.stopAmbience();
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}

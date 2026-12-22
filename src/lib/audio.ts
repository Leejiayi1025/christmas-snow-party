/**
 * Tiny Web Audio synth: an original cozy sleigh-bell loop plus all game sound effects.
 * No audio files — everything is generated on the fly after the first user gesture.
 */

type Wave = OscillatorType;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

// Original 8-bar melody (MIDI notes) — a simple, bouncy winter tune. [step, note, lengthInSteps]
const MELODY: Array<[number, number, number]> = [
  // bar 1 (C)
  [0, 79, 2], [2, 76, 2], [4, 79, 2], [6, 84, 4], [10, 83, 2], [12, 79, 2], [14, 76, 2],
  // bar 2 (Am)
  [16, 81, 2], [18, 77, 2], [20, 81, 2], [22, 84, 4], [26, 83, 2], [28, 79, 2], [30, 74, 2],
  // bar 3 (F)
  [32, 72, 2], [34, 77, 2], [36, 81, 2], [38, 84, 2], [40, 81, 2], [42, 84, 2], [44, 86, 2], [46, 84, 2],
  // bar 4 (G)
  [48, 83, 2], [50, 79, 2], [52, 74, 2], [54, 79, 2], [56, 86, 2], [58, 83, 2], [60, 79, 4],
  // bar 5 (C)
  [64, 84, 2], [66, 79, 2], [68, 76, 2], [70, 79, 2], [72, 84, 4], [76, 86, 2], [78, 88, 2],
  // bar 6 (Am)
  [80, 88, 2], [82, 84, 2], [84, 81, 2], [86, 84, 2], [88, 83, 2], [90, 81, 2], [92, 79, 2], [94, 76, 2],
  // bar 7 (F → G)
  [96, 81, 2], [98, 84, 2], [100, 81, 2], [102, 77, 2], [104, 79, 2], [106, 83, 2], [108, 86, 2], [110, 83, 2],
  // bar 8 (C)
  [112, 84, 4], [116, 79, 2], [118, 76, 2], [120, 72, 6],
];

const BASS_ROOTS = [48, 45, 41, 43, 48, 45, 41, 43];
const TOTAL_STEPS = 128;
const STEP_DURATION = 60 / 112 / 4; // 112 BPM, 16th notes

export interface SfxMap {
  tap: [];
  select: [];
  back: [];
  whoosh: [];
  splat: [];
  hurt: [];
  ko: [];
  pickup: [];
  power: [];
  beep: [];
  go: [];
  win: [];
  lose: [];
  match: [];
  mismatch: [];
  crash: [];
  slide: [];
  tick: [];
  join: [];
  pop: [];
  drop: [];
  flip: [];
  ding: [];
  err: [];
}

export type SfxName = keyof SfxMap;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextStepTime = 0;
  private step = 0;
  private musicWanted = false;
  private muted = false;
  private musicVolume = 0.5;

  get supported(): boolean {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  }

  /** Must be called from a user gesture at least once. */
  unlock(): void {
    if (!this.supported) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.musicWanted) this.startMusic();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
    if (!muted && this.musicWanted && this.ctx) this.startMusic();
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = volume;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.1);
  }

  playMusic(): void {
    this.musicWanted = true;
    if (this.ctx) this.startMusic();
  }

  stopMusic(): void {
    this.musicWanted = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private init(): void {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 12;
    limiter.ratio.value = 6;
    this.master.connect(limiter);
    limiter.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.85;
    this.sfxBus.connect(this.master);

    // shared white-noise buffer for bells, whooshes and crashes
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private startMusic(): void {
    if (!this.ctx || this.timer !== null || !this.musicWanted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.timer = window.setInterval(() => this.scheduler(), 60);
  }

  private scheduler(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicWanted) return;
    if (ctx.state !== 'running') return;
    while (this.nextStepTime < ctx.currentTime + 0.22) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.nextStepTime += STEP_DURATION;
      this.step = (this.step + 1) % TOTAL_STEPS;
    }
  }

  private scheduleStep(step: number, time: number): void {
    const inBar = step % 16;
    const bar = Math.floor(step / 16);

    // melody (music box tone)
    for (const [s, note, len] of MELODY) {
      if (s === step) this.bell(midi(note), time, 0.16, Math.min(0.9, 0.16 + len * 0.09), this.musicBus);
    }

    // bass — bouncy root/fifth pattern on 8ths
    const root = BASS_ROOTS[bar % BASS_ROOTS.length];
    const bassPattern: Record<number, number> = { 0: root, 3: root, 6: root + 12, 8: root + 7, 11: root, 14: root + 12 };
    if (inBar in bassPattern) this.bass(midi(bassPattern[inBar]), time, 0.2);

    // sleigh bells on off-beats
    if (inBar % 4 === 2 || inBar === 15) this.sleigh(time, inBar === 15 ? 0.045 : 0.03);

    // soft kick on 1 & 3, soft snare-ish noise on 2 & 4
    if (inBar === 0 || inBar === 8) this.kick(time, 0.22);
    if (inBar === 4 || inBar === 12) this.brush(time, 0.05);

    // chord pad swell at the start of each bar (very quiet)
    if (inBar === 0) this.pad(root, time);
  }

  private pad(rootMidi: number, time: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const chord = [0, 12, 16, 19].map((d) => rootMidi + 12 + d);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.035, time + 0.4);
    gain.gain.linearRampToValueAtTime(0.0001, time + STEP_DURATION * 16);
    gain.connect(this.musicBus);
    for (const note of chord) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midi(note);
      osc.detune.value = (Math.random() - 0.5) * 8;
      osc.connect(gain);
      osc.start(time);
      osc.stop(time + STEP_DURATION * 16 + 0.1);
    }
  }

  private bell(freq: number, time: number, gainValue: number, duration: number, bus: AudioNode | null = null): void {
    const ctx = this.ctx;
    const target = bus || this.musicBus;
    if (!ctx || !target) return;
    const out = ctx.createGain();
    out.gain.setValueAtTime(gainValue, time);
    out.gain.exponentialRampToValueAtTime(0.0008, time + duration);
    out.connect(target);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = freq * 2.01;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    osc.connect(out);
    osc2.connect(g2);
    g2.connect(out);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + duration + 0.05);
    osc2.stop(time + duration + 0.05);
  }

  private bass(freq: number, time: number, duration: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, time);
    out.gain.linearRampToValueAtTime(0.2, time + 0.015);
    out.gain.exponentialRampToValueAtTime(0.0008, time + duration);
    out.connect(this.musicBus);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    osc.connect(out);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  private sleigh(time: number, gainValue: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.musicBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1.4;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const out = ctx.createGain();
    out.gain.setValueAtTime(gainValue, time);
    out.gain.exponentialRampToValueAtTime(0.0005, time + 0.09);
    src.connect(hp);
    hp.connect(out);
    out.connect(this.musicBus);
    src.start(time, Math.random() * 0.5, 0.12);
  }

  private kick(time: number, gainValue: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.12);
    const out = ctx.createGain();
    out.gain.setValueAtTime(gainValue, time);
    out.gain.exponentialRampToValueAtTime(0.0006, time + 0.15);
    osc.connect(out);
    out.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private brush(time: number, gainValue: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.musicBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.9;
    const out = ctx.createGain();
    out.gain.setValueAtTime(gainValue, time);
    out.gain.exponentialRampToValueAtTime(0.0005, time + 0.12);
    src.connect(bp);
    bp.connect(out);
    out.connect(this.musicBus);
    src.start(time, Math.random() * 0.4, 0.14);
  }

  // ───────────────────────── SFX ─────────────────────────

  private tone(freq: number, time: number, duration: number, type: Wave = 'sine', gainValue = 0.2, endFreq?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), time + duration);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, time);
    out.gain.linearRampToValueAtTime(gainValue, time + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    osc.connect(out);
    out.connect(this.sfxBus);
    osc.start(time);
    osc.stop(time + duration + 0.03);
  }

  private noise(time: number, duration: number, gainValue: number, filter: { type: BiquadFilterType; from: number; to?: number; q?: number }): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const biquad = ctx.createBiquadFilter();
    biquad.type = filter.type;
    biquad.Q.value = filter.q ?? 0.8;
    biquad.frequency.setValueAtTime(filter.from, time);
    if (filter.to) biquad.frequency.exponentialRampToValueAtTime(filter.to, time + duration);
    const out = ctx.createGain();
    out.gain.setValueAtTime(gainValue, time);
    out.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    src.connect(biquad);
    biquad.connect(out);
    out.connect(this.sfxBus);
    src.start(time, Math.random() * 0.3, duration + 0.05);
  }

  sfx(name: SfxName): void {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime + 0.005;

    switch (name) {
      case 'tap':
        this.tone(720, t, 0.07, 'sine', 0.16, 900);
        break;
      case 'select':
        this.bell(midi(84), t, 0.2, 0.16, this.sfxBus);
        this.bell(midi(88), t + 0.07, 0.18, 0.2, this.sfxBus);
        break;
      case 'back':
        this.tone(520, t, 0.08, 'sine', 0.14, 380);
        break;
      case 'join':
        [72, 76, 79, 84].forEach((n, i) => this.bell(midi(n), t + i * 0.07, 0.2, 0.25, this.sfxBus));
        break;
      case 'whoosh':
        this.noise(t, 0.2, 0.22, { type: 'bandpass', from: 500, to: 2400, q: 1.4 });
        this.tone(300, t, 0.16, 'sine', 0.1, 700);
        break;
      case 'splat':
        this.noise(t, 0.16, 0.5, { type: 'lowpass', from: 1500, to: 300 });
        this.tone(180, t, 0.14, 'sine', 0.3, 70);
        break;
      case 'hurt':
        this.tone(420, t, 0.25, 'triangle', 0.28, 140);
        this.noise(t, 0.12, 0.25, { type: 'lowpass', from: 1200, to: 300 });
        break;
      case 'ko':
        this.noise(t, 0.35, 0.55, { type: 'lowpass', from: 2200, to: 200 });
        this.tone(260, t, 0.5, 'sawtooth', 0.18, 60);
        this.tone(520, t + 0.05, 0.5, 'triangle', 0.2, 110);
        break;
      case 'pickup':
        [88, 92, 95, 100].forEach((n, i) => this.bell(midi(n), t + i * 0.055, 0.22, 0.2, this.sfxBus));
        break;
      case 'power':
        [79, 83, 86, 91, 95].forEach((n, i) => this.bell(midi(n), t + i * 0.045, 0.24, 0.26, this.sfxBus));
        this.noise(t, 0.3, 0.1, { type: 'highpass', from: 4000 });
        break;
      case 'beep':
        this.tone(660, t, 0.14, 'square', 0.14);
        break;
      case 'tick':
        this.tone(880, t, 0.06, 'square', 0.09);
        break;
      case 'go':
        this.tone(990, t, 0.38, 'square', 0.14);
        this.bell(midi(88), t, 0.26, 0.5, this.sfxBus);
        this.bell(midi(93), t + 0.02, 0.2, 0.5, this.sfxBus);
        break;
      case 'win': {
        const notes = [72, 76, 79, 84, 88, 91, 96];
        notes.forEach((n, i) => this.bell(midi(n), t + i * 0.08, 0.26, 0.5, this.sfxBus));
        [48, 55, 60, 64].forEach((n) => this.tone(midi(n), t + 0.5, 0.7, 'triangle', 0.12));
        this.noise(t + 0.2, 0.6, 0.12, { type: 'highpass', from: 5000 });
        break;
      }
      case 'lose': {
        [67, 64, 60, 55].forEach((n, i) => this.tone(midi(n), t + i * 0.16, 0.26, 'triangle', 0.2, midi(n - 1)));
        break;
      }
      case 'match':
        this.bell(midi(84), t, 0.24, 0.22, this.sfxBus);
        this.bell(midi(88), t + 0.08, 0.24, 0.22, this.sfxBus);
        this.bell(midi(91), t + 0.16, 0.26, 0.34, this.sfxBus);
        break;
      case 'mismatch':
        this.tone(440, t, 0.16, 'triangle', 0.18, 392);
        this.tone(350, t + 0.14, 0.22, 'triangle', 0.16, 280);
        break;
      case 'crash':
        this.noise(t, 0.28, 0.5, { type: 'lowpass', from: 1800, to: 180 });
        this.tone(150, t, 0.22, 'square', 0.16, 55);
        break;
      case 'slide':
        this.noise(t, 0.16, 0.16, { type: 'bandpass', from: 1200, to: 2600, q: 0.9 });
        break;
      case 'pop':
        this.tone(520, t, 0.09, 'sine', 0.24, 940);
        this.noise(t, 0.06, 0.18, { type: 'highpass', from: 2400 });
        this.bell(midi(88), t + 0.02, 0.16, 0.12, this.sfxBus);
        break;
      case 'drop':
        this.tone(360, t, 0.14, 'sine', 0.22, 160);
        this.noise(t + 0.02, 0.08, 0.16, { type: 'lowpass', from: 1400, to: 500 });
        break;
      case 'flip':
        this.noise(t, 0.08, 0.18, { type: 'bandpass', from: 1800, to: 3600, q: 1.2 });
        this.tone(620, t, 0.06, 'triangle', 0.08, 820);
        break;
      case 'ding':
        this.bell(midi(86), t, 0.24, 0.22, this.sfxBus);
        this.bell(midi(91), t + 0.08, 0.24, 0.34, this.sfxBus);
        break;
      case 'err':
        this.tone(280, t, 0.12, 'triangle', 0.16, 210);
        this.tone(240, t + 0.1, 0.16, 'triangle', 0.14, 180);
        break;
      default:
        break;
    }
  }
}

export const audio = new AudioEngine();

/**
 * Tiny Web Audio synth: built-in public-domain Christmas carols (music-box style)
 * plus all game sound effects. No audio files are bundled — the carols are generated
 * on the fly after the first user gesture. Users may import their own local audio
 * files (stored in IndexedDB by musicLibrary.ts) and those play through an <audio>.
 */

type Wave = OscillatorType;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

export type CarolStyle = 'bouncy' | 'lullaby' | 'waltz';
export type ChordQuality = 'M' | 'm' | '7';

export interface BuiltinCarol {
  id: string;
  name: string;
  en: string;
  desc: string;
  bpm: number;
  /** 16th-note steps per bar: 16 for 4/4, 12 for 3/4 and 6/8 */
  stepsPerBar: number;
  bars: number;
  /** [step, midi, lengthInSteps] */
  melody: Array<[number, number, number]>;
  /** one bass root (MIDI, octave 2–3) per bar */
  bassRoots: number[];
  /** chord quality per bar */
  qualities: ChordQuality[];
  style: CarolStyle;
}

const JINGLE_BELLS: BuiltinCarol = {
  id: 'jingle',
  name: 'Jingle Bells',
  en: '铃儿响叮当',
  desc: '经典公版颂歌 · 欢快雪橇铃',
  bpm: 140,
  stepsPerBar: 16,
  bars: 16,
  melody: [
    // Jingle bells, jingle bells, jingle all the way
    [0, 64, 4], [4, 64, 4], [8, 64, 8],
    [16, 64, 4], [20, 64, 4], [24, 64, 8],
    [32, 64, 4], [36, 67, 4], [40, 72, 4], [44, 74, 4],
    [48, 76, 8],
    // Oh what fun it is to ride in a one-horse open sleigh
    [64, 77, 4], [68, 77, 4], [72, 77, 4], [76, 77, 4],
    [80, 76, 4], [84, 76, 4], [88, 76, 4], [92, 76, 4],
    [96, 76, 4], [100, 74, 4], [104, 74, 4], [108, 76, 4],
    [112, 74, 8], [120, 67, 4],
    // repeat
    [128, 64, 4], [132, 64, 4], [136, 64, 8],
    [144, 64, 4], [148, 64, 4], [152, 64, 8],
    [160, 64, 4], [164, 67, 4], [168, 72, 4], [172, 74, 4],
    [176, 76, 8],
    [192, 77, 4], [196, 77, 4], [200, 77, 4], [204, 77, 4],
    [208, 76, 4], [212, 76, 4], [216, 76, 4], [220, 76, 4],
    [224, 67, 4], [228, 67, 4], [232, 77, 4], [236, 74, 4],
    [240, 72, 16],
  ],
  bassRoots: [36, 36, 36, 36, 41, 36, 38, 43, 36, 36, 36, 36, 41, 36, 43, 36],
  qualities: ['M', 'M', 'M', 'M', 'M', 'M', '7', '7', 'M', 'M', 'M', 'M', 'M', 'M', '7', 'M'],
  style: 'bouncy',
};

const SILENT_NIGHT: BuiltinCarol = {
  id: 'silent',
  name: 'Silent Night',
  en: '平安夜',
  desc: '安静温柔的八音盒摇篮曲',
  bpm: 80,
  stepsPerBar: 12,
  bars: 12,
  melody: [
    // G A G E | G A G E
    [0, 67, 3], [3, 69, 1], [4, 67, 2], [6, 64, 6],
    [12, 67, 3], [15, 69, 1], [16, 67, 2], [18, 64, 6],
    // D D B | C C G
    [24, 74, 4], [28, 74, 2], [30, 71, 6],
    [36, 72, 4], [40, 72, 2], [42, 67, 6],
    // A A C B A | G A G E
    [48, 69, 4], [52, 69, 2], [54, 72, 3], [57, 71, 1], [58, 69, 2],
    [60, 67, 3], [63, 69, 1], [64, 67, 2], [66, 64, 6],
    [72, 69, 4], [76, 69, 2], [78, 72, 3], [81, 71, 1], [82, 69, 2],
    [84, 67, 3], [87, 69, 1], [88, 67, 2], [90, 64, 6],
    // D D F D B | C E
    [96, 74, 4], [100, 74, 2], [102, 77, 3], [105, 74, 1], [106, 71, 2],
    [108, 72, 6], [114, 76, 6],
    // C G E | G F D | C
    [120, 72, 3], [123, 67, 1], [124, 64, 2], [126, 67, 3], [129, 65, 1], [130, 62, 2],
    [132, 72, 11],
  ],
  bassRoots: [36, 36, 43, 36, 41, 36, 41, 36, 43, 36, 36, 36],
  qualities: ['M', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'M'],
  style: 'lullaby',
};

const WE_WISH: BuiltinCarol = {
  id: 'wish',
  name: 'We Wish You a Merry Christmas',
  en: '祝你圣诞快乐',
  desc: '热闹的三拍子合唱颂歌',
  bpm: 132,
  stepsPerBar: 12,
  bars: 10,
  melody: [
    // pickup G | C C D C B | A (held) + pickup A
    [8, 67, 4],
    [12, 72, 4], [16, 72, 2], [18, 74, 2], [20, 72, 2], [22, 71, 2],
    [24, 69, 8], [32, 69, 4],
    // D D E D C | B (held) + pickup B
    [36, 74, 4], [40, 74, 2], [42, 76, 2], [44, 74, 2], [46, 72, 2],
    [48, 71, 8], [56, 71, 4],
    // E E F E D | C (held) + pickup G
    [60, 76, 4], [64, 76, 2], [66, 77, 2], [68, 76, 2], [70, 74, 2],
    [72, 72, 8], [80, 67, 4],
    // G A D | B C | C (held)
    [84, 67, 4], [88, 69, 4], [92, 74, 4],
    [96, 71, 6], [102, 72, 6],
    [108, 72, 12],
  ],
  bassRoots: [48, 48, 41, 43, 43, 45, 41, 48, 43, 48],
  qualities: ['M', 'M', 'M', 'M', 'M', 'm', 'M', 'M', 'M', 'M'],
  style: 'waltz',
};

/** Original cozy sleigh-bell loop (kept from v1 as a fourth built-in track). */
const SLEIGH_ORIGINAL: BuiltinCarol = {
  id: 'sleigh',
  name: 'Snowy Sleigh Bells',
  en: '雪夜铃铛',
  desc: '原创八音盒小调 · 本应用专属',
  bpm: 112,
  stepsPerBar: 16,
  bars: 8,
  melody: [
    [0, 79, 2], [2, 76, 2], [4, 79, 2], [6, 84, 4], [10, 83, 2], [12, 79, 2], [14, 76, 2],
    [16, 81, 2], [18, 77, 2], [20, 81, 2], [22, 84, 4], [26, 83, 2], [28, 79, 2], [30, 74, 2],
    [32, 72, 2], [34, 77, 2], [36, 81, 2], [38, 84, 2], [40, 81, 2], [42, 84, 2], [44, 86, 2], [46, 84, 2],
    [48, 83, 2], [50, 79, 2], [52, 74, 2], [54, 79, 2], [56, 86, 2], [58, 83, 2], [60, 79, 4],
    [64, 84, 2], [66, 79, 2], [68, 76, 2], [70, 79, 2], [72, 84, 4], [76, 86, 2], [78, 88, 2],
    [80, 88, 2], [82, 84, 2], [84, 81, 2], [86, 84, 2], [88, 83, 2], [90, 81, 2], [92, 79, 2], [94, 76, 2],
    [96, 81, 2], [98, 84, 2], [100, 81, 2], [102, 77, 2], [104, 79, 2], [106, 83, 2], [108, 86, 2], [110, 83, 2],
    [112, 84, 4], [116, 79, 2], [118, 76, 2], [120, 72, 6],
  ],
  bassRoots: [48, 45, 41, 43, 48, 45, 41, 43],
  qualities: ['M', 'm', 'M', 'M', 'M', 'm', 'M', 'M'],
  style: 'bouncy',
};

export const CAROLS: BuiltinCarol[] = [JINGLE_BELLS, SILENT_NIGHT, WE_WISH, SLEIGH_ORIGINAL];
export const DEFAULT_CAROL_ID = JINGLE_BELLS.id;

export function getCarol(id: string): BuiltinCarol {
  return CAROLS.find((c) => c.id === id) ?? JINGLE_BELLS;
}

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

export type MusicSource =
  | { kind: 'builtin'; id: string }
  | { kind: 'user'; trackId: string; name: string };

export interface UserTrackInput {
  id: string;
  name: string;
  blob: Blob;
}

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
  private unlocked = false;
  private musicVolume = 0.5;
  private source: MusicSource = { kind: 'builtin', id: DEFAULT_CAROL_ID };
  private extAudio: HTMLAudioElement | null = null;
  private extUrl: string | null = null;

  get supported(): boolean {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  }

  /** Must be called from a user gesture at least once. */
  unlock(): void {
    if (!this.supported) return;
    this.unlocked = true;
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    this.syncMusic();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
    if (this.extAudio) this.extAudio.muted = muted;
    this.syncMusic();
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = volume;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.1);
  }

  playMusic(): void {
    this.musicWanted = true;
    this.syncMusic();
  }

  stopMusic(): void {
    this.musicWanted = false;
    this.syncMusic();
  }

  /* ───────────── music box: built-in carols + local user tracks ───────────── */

  getSource(): MusicSource {
    return this.source;
  }

  getCurrentCarol(): BuiltinCarol {
    return getCarol(this.source.kind === 'builtin' ? this.source.id : this.lastCarolId);
  }

  private lastCarolId: string = DEFAULT_CAROL_ID;

  selectBuiltin(id: string, autoplay = true): void {
    const carol = getCarol(id);
    this.lastCarolId = carol.id;
    this.source = { kind: 'builtin', id: carol.id };
    if (autoplay) this.musicWanted = true;
    this.syncMusic();
  }

  selectUserTrack(track: UserTrackInput, autoplay = true): void {
    this.source = { kind: 'user', trackId: track.id, name: track.name };
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      if (autoplay) this.musicWanted = true;
      this.syncMusic();
      return;
    }
    if (!this.extAudio) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.62;
      el.addEventListener('error', () => {
        /* unreadable file — silently stay quiet */
      });
      this.extAudio = el;
    }
    if (this.extUrl) URL.revokeObjectURL(this.extUrl);
    this.extUrl = URL.createObjectURL(track.blob);
    this.extAudio.src = this.extUrl;
    this.extAudio.muted = this.muted;
    this.extAudio.load();
    if (autoplay) this.musicWanted = true;
    this.syncMusic();
  }

  /** Debug / QA helper: inspect the engine without touching private fields. */
  getDebugState(): { source: MusicSource; muted: boolean; wanted: boolean; unlocked: boolean; synthRunning: boolean; ctxState: string; externalPaused: boolean | null; carol: string } {
    return {
      source: this.source,
      muted: this.muted,
      wanted: this.musicWanted,
      unlocked: this.unlocked,
      synthRunning: this.timer !== null,
      ctxState: this.ctx?.state ?? 'none',
      externalPaused: this.extAudio ? this.extAudio.paused : null,
      carol: this.getCurrentCarol().id,
    };
  }

  private syncMusic(): void {
    if (!this.musicWanted || this.muted || !this.unlocked) {
      this.stopSynth();
      this.pauseExt();
      return;
    }
    if (this.source.kind === 'builtin') {
      this.pauseExt();
      this.startSynth();
    } else {
      this.stopSynth();
      this.playExt();
    }
  }

  private pauseExt(): void {
    if (!this.extAudio) return;
    try {
      this.extAudio.pause();
    } catch {
      /* ignore */
    }
  }

  private playExt(): void {
    const el = this.extAudio;
    if (!el) return;
    try {
      if (!el.paused) return;
      el.muted = this.muted;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* autoplay may be rejected outside a gesture; ignore */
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

  private startSynth(): void {
    if (!this.ctx || this.timer !== null) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.timer = window.setInterval(() => this.scheduler(), 60);
  }

  private stopSynth(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private scheduler(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicWanted || this.source.kind !== 'builtin') return;
    if (ctx.state !== 'running') return;
    const carol = this.getCurrentCarol();
    const totalSteps = carol.stepsPerBar * carol.bars;
    const stepDuration = 60 / carol.bpm / 4;
    let guard = 0;
    while (this.nextStepTime < ctx.currentTime + 0.22 && guard < 32) {
      guard += 1;
      this.scheduleStep(carol, this.step, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.step = (this.step + 1) % totalSteps;
    }
  }

  private qualityOffsets(q: ChordQuality): number[] {
    if (q === 'm') return [0, 3, 7];
    if (q === '7') return [0, 4, 7, 10];
    return [0, 4, 7];
  }

  private scheduleStep(carol: BuiltinCarol, step: number, time: number, stepDuration: number): void {
    const inBar = step % carol.stepsPerBar;
    const bar = Math.floor(step / carol.stepsPerBar);
    const root = carol.bassRoots[bar % carol.bassRoots.length];
    const quality = carol.qualities[bar % carol.qualities.length];
    const barDuration = stepDuration * carol.stepsPerBar;

    // melody (music box tone)
    for (const [s, note, len] of carol.melody) {
      if (s === step) this.bell(midi(note), time, 0.15, Math.min(1.6, 0.16 + len * stepDuration * 1.4), this.musicBus);
    }

    if (carol.style === 'bouncy') {
      const bassPattern: Record<number, number> = { 0: root, 3: root, 6: root + 12, 8: root + 7, 11: root, 14: root + 12 };
      if (inBar in bassPattern) this.bass(midi(bassPattern[inBar]), time, 0.2);
      if (inBar % 4 === 2 || inBar === 15) this.sleigh(time, inBar === 15 ? 0.045 : 0.03);
      if (inBar === 0 || inBar === 8) this.kick(time, 0.22);
      if (inBar === 4 || inBar === 12) this.brush(time, 0.05);
      if (inBar === 0) this.pad(root, quality, time, barDuration);
    } else if (carol.style === 'lullaby') {
      // gentle 6/8: sustained bass on beat 1, soft fifth halfway through the bar
      if (inBar === 0) {
        this.bass(midi(root + 12), time, barDuration * 0.95, 0.16);
        this.pad(root, quality, time, barDuration, 0.028);
      }
      if (inBar === 6) this.bass(midi(root + 19), time, barDuration * 0.45, 0.075);
      if (inBar === 2) this.sleigh(time, 0.012);
      if (inBar === 8) this.sleigh(time, 0.012);
    } else {
      // waltz (3/4): oom-pah-pah
      if (inBar === 0) {
        this.bass(midi(root), time, stepDuration * 5, 0.19);
        this.pad(root, quality, time, barDuration, 0.024);
      }
      if (inBar === 4 || inBar === 8) this.waltzChord(root, quality, time);
      if (inBar === 2 || inBar === 10) this.sleigh(time, 0.02);
    }
  }

  private waltzChord(root: number, quality: ChordQuality, time: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    for (const offset of this.qualityOffsets(quality)) {
      const note = root + 24 + offset; // soft mid-register chord
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midi(note);
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, time);
      out.gain.linearRampToValueAtTime(0.032, time + 0.015);
      out.gain.exponentialRampToValueAtTime(0.0006, time + 0.22);
      osc.connect(out);
      out.connect(this.musicBus);
      osc.start(time);
      osc.stop(time + 0.26);
    }
  }

  private pad(rootMidi: number, quality: ChordQuality, time: number, barDuration: number, peak = 0.035): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const chord = this.qualityOffsets(quality).map((d) => rootMidi + 12 + d);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.4);
    gain.gain.linearRampToValueAtTime(0.0001, time + barDuration);
    gain.connect(this.musicBus);
    for (const note of chord) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midi(note);
      osc.detune.value = (Math.random() - 0.5) * 8;
      osc.connect(gain);
      osc.start(time);
      osc.stop(time + barDuration + 0.1);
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

  private bass(freq: number, time: number, duration: number, peak = 0.2): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, time);
    out.gain.linearRampToValueAtTime(peak, time + 0.015);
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
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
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

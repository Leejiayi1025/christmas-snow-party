import { audio } from '../../lib/audio';
import type { GameId } from '../../data/content';
import type { RoomClient } from '../../net/room';

export type RacePhase = 'countdown' | 'intro' | 'play' | 'reveal' | 'over';
export type RaceOutcome = 'win' | 'lose' | 'draw';
export type RaceFxKind = 'intro' | 'start' | 'reveal' | 'over';

export interface RaceFin {
  ms: number;
  score: number;
  at: number;
  detail?: string;
}

export interface RaceLevelResult {
  level: number;
  myMs: number | null;
  oppMs: number | null;
  myScore: number;
  oppScore: number;
  outcome: RaceOutcome;
  myDetail: string;
  oppDetail: string;
}

export interface RaceBaseHud {
  phase: RacePhase;
  countdownLabel: string;
  level: number;
  totalLevels: number;
  levelTitle: string;
  levelHint: string;
  introLeftMs: number;
  playLeftMs: number;
  revealLeftMs: number;
  myLevelDone: boolean;
  oppLevelDone: boolean;
  myFinMs: number | null;
  oppFinMs: number | null;
  myFinScore: number | null;
  oppFinScore: number | null;
  myProg: number;
  oppProg: number;
  myWins: number;
  oppWins: number;
  myTotalScore: number;
  oppTotalScore: number;
  myPenaltyMs: number;
  results: RaceLevelResult[];
  result: RaceOutcome | null;
  overVisible: boolean;
  oppOnline: boolean;
  canPlay: boolean;
}

export interface RaceOptions {
  levels: number;
  countdownMs?: number;
  introMs?: number;
  revealMs?: number;
  graceMs?: number;
  levelMs: (level: number) => number;
  title: (level: number) => string;
  hint: (level: number) => string;
}

export interface RaceCallbacks {
  hud?: () => void;
  fx?: (kind: RaceFxKind, value?: number | string) => void;
}

/**
 * Shared lifecycle for level-based "race" games (maze / grid memory / math / riddle / reflex / fling).
 * Both phones run the same deterministic levels locally and only exchange tiny progress + finish messages.
 * A level ends when both players finish, or after the level deadline + grace window (missing = DNF).
 */
export class RaceEngine {
  readonly game: GameId;
  readonly round: number;
  readonly seed: number;
  readonly totalLevels: number;
  readonly countdownMs: number;
  readonly introMs: number;
  readonly revealMs: number;
  readonly graceMs: number;

  phase: RacePhase = 'countdown';
  level = 0;
  countdownStart = 0;
  introStart = 0;
  playStart = 0;
  playDeadline = 0;
  revealStart = 0;
  overAt = 0;
  overVisible = false;
  myFin: RaceFin | null = null;
  oppFin: RaceFin | null = null;
  myPenaltyMs = 0;
  myProg = 0;
  oppProg = 0;
  myWins = 0;
  oppWins = 0;
  myTotalScore = 0;
  oppTotalScore = 0;
  results: RaceLevelResult[] = [];
  result: RaceOutcome | null = null;
  oppOnline = true;

  protected client: RoomClient;
  protected cb: RaceCallbacks;
  protected opts: RaceOptions;
  private lastBeep = -1;
  private lastProgSent = 0;
  private deadlineFired = false;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private hudSink: (() => void) | null = null;

  constructor(game: GameId, round: number, seed: number, client: RoomClient, cb: RaceCallbacks, opts: RaceOptions) {
    this.game = game;
    this.round = round;
    this.seed = seed;
    this.client = client;
    this.cb = cb;
    this.opts = opts;
    this.totalLevels = opts.levels;
    this.countdownMs = opts.countdownMs ?? 3000;
    this.introMs = opts.introMs ?? 2000;
    this.revealMs = opts.revealMs ?? 2600;
    this.graceMs = opts.graceMs ?? 900;
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== game) return;
      if (msg.data.r !== this.round) return;
      this.handleMessage(msg.kind, msg.data);
    });
  }

  /** RaceView registers here to re-render whenever engine state changes. */
  setHudSink(fn: (() => void) | null): void {
    this.hudSink = fn;
  }

  protected refreshHud(): void {
    this.cb.hud?.();
    this.hudSink?.();
  }

  dispose(): void {
    this.disposed = true;
    this.hudSink = null;
    this.unsub?.();
  }

  setOppOnline(online: boolean): void {
    this.oppOnline = online;
  }

  protected now(): number {
    return performance.now();
  }

  protected send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame(this.game, kind, { ...data, r: this.round });
  }

  /* ── hooks for subclasses ── */

  /** Called when a new level's intro starts: build deterministic level content & reset local state. */
  protected prepareLevel(_level: number): void {}

  /** Called once when the level deadline is reached (before the grace window). */
  protected onDeadline(_nowMs: number): void {}

  /* ── messaging ── */

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    if (kind === 'prog') {
      if (Number(d.lv) !== this.level) return;
      if (this.phase !== 'play' && this.phase !== 'reveal') return;
      const p = Number(d.p);
      if (!Number.isFinite(p)) return;
      const next = Math.max(0, Math.min(1, p));
      if (next > this.oppProg) {
        this.oppProg = next;
        this.refreshHud();
      }
      return;
    }
    if (kind === 'fin') {
      if (Number(d.lv) !== this.level) return;
      if (this.oppFin) return;
      if (this.phase !== 'play' && this.phase !== 'reveal') return;
      const ms = Number(d.ms);
      const sc = Number(d.sc);
      if (!Number.isFinite(ms) || ms < 0 || !Number.isFinite(sc)) return;
      const detail = typeof d.dt === 'string' ? d.dt.slice(0, 24) : '';
      this.oppFin = { ms: Math.round(ms), score: sc, at: this.now(), detail };
      if (this.phase === 'play' && this.myFin) this.finalize(this.now());
      else this.refreshHud();
    }
  }

  /** Report progress 0..1 to the partner (throttled). */
  sendProg(p: number, nowMs = this.now()): void {
    if (this.phase !== 'play' || this.myFin) return;
    if (nowMs - this.lastProgSent < 110) return;
    const next = Math.max(0, Math.min(1, p));
    if (Math.abs(next - this.myProg) < 0.01 && next !== 1) return;
    this.lastProgSent = nowMs;
    this.myProg = next;
    this.send('prog', { lv: this.level, p: Math.round(next * 1000) / 1000 });
  }

  /** Add a time penalty to my finish time for this level. */
  penalize(ms: number): void {
    if (this.phase !== 'play' || this.myFin) return;
    this.myPenaltyMs += Math.max(0, ms);
    this.refreshHud();
  }

  /** Finish the current level locally. `msOverride` lets reaction games send reaction time. */
  finishLevel(score: number, opts?: { ms?: number; detail?: string }): void {
    if (this.phase !== 'play' || this.myFin) return;
    const nowMs = this.now();
    const rawMs = opts?.ms ?? nowMs - this.playStart + this.myPenaltyMs;
    const ms = Math.max(0, Math.round(rawMs));
    this.myFin = { ms, score, at: nowMs, detail: opts?.detail };
    this.myProg = 1;
    this.send('fin', { lv: this.level, ms, sc: score, dt: opts?.detail ?? '' });
    if (this.oppFin) this.finalize(nowMs);
    else this.refreshHud();
  }

  /* ── lifecycle ── */

  private startIntro(nowMs: number, level: number): void {
    this.phase = 'intro';
    this.level = level;
    this.introStart = nowMs;
    this.myFin = null;
    this.oppFin = null;
    this.myPenaltyMs = 0;
    this.myProg = 0;
    this.oppProg = 0;
    this.deadlineFired = false;
    this.lastProgSent = 0;
    this.prepareLevel(level);
    this.cb.fx?.('intro', level);
    this.refreshHud();
  }

  private beginPlay(nowMs: number): void {
    this.phase = 'play';
    this.playStart = nowMs;
    this.playDeadline = nowMs + this.opts.levelMs(this.level);
    this.deadlineFired = false;
    audio.sfx('go');
    this.cb.fx?.('start', this.level);
    this.refreshHud();
  }

  private finalize(nowMs: number): void {
    if (this.phase !== 'play') return;
    const my = this.myFin;
    const opp = this.oppFin;
    let outcome: RaceOutcome = 'draw';
    if (my && opp) {
      if (my.score > opp.score) outcome = 'win';
      else if (my.score < opp.score) outcome = 'lose';
      else if (my.ms < opp.ms) outcome = 'win';
      else if (my.ms > opp.ms) outcome = 'lose';
    } else if (my) outcome = 'win';
    else if (opp) outcome = 'lose';
    if (outcome === 'win') this.myWins += 1;
    else if (outcome === 'lose') this.oppWins += 1;
    if (my) this.myTotalScore += my.score;
    if (opp) this.oppTotalScore += opp.score;
    this.results.push({
      level: this.level,
      myMs: my ? my.ms : null,
      oppMs: opp ? opp.ms : null,
      myScore: my ? my.score : 0,
      oppScore: opp ? opp.score : 0,
      outcome,
      myDetail: my?.detail ?? '',
      oppDetail: opp?.detail ?? '',
    });
    this.phase = 'reveal';
    this.revealStart = nowMs;
    audio.sfx(outcome === 'win' ? 'match' : outcome === 'lose' ? 'mismatch' : 'ding');
    this.cb.fx?.('reveal', outcome);
    this.refreshHud();
  }

  private finishMatch(nowMs: number): void {
    let result: RaceOutcome = 'draw';
    if (this.myWins > this.oppWins) result = 'win';
    else if (this.myWins < this.oppWins) result = 'lose';
    else if (this.myTotalScore > this.oppTotalScore) result = 'win';
    else if (this.myTotalScore < this.oppTotalScore) result = 'lose';
    else {
      const sum = (key: 'myMs' | 'oppMs') => this.results.reduce((n, r) => n + (r[key] ?? 999999), 0);
      const a = sum('myMs');
      const b = sum('oppMs');
      if (a < b) result = 'win';
      else if (a > b) result = 'lose';
    }
    this.result = result;
    this.phase = 'over';
    this.overAt = nowMs + 380;
    this.overVisible = false;
    audio.sfx(result === 'win' ? 'win' : result === 'lose' ? 'lose' : 'ding');
    this.cb.fx?.('over', result);
    this.refreshHud();
  }

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    void rawDt;
    if (this.phase === 'countdown') {
      if (this.countdownStart === 0) {
        this.countdownStart = nowMs;
        this.refreshHud();
      }
      const elapsed = nowMs - this.countdownStart;
      const secLeft = Math.ceil((this.countdownMs - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= this.countdownMs) this.startIntro(nowMs, 0);
      return;
    }
    if (this.phase === 'intro') {
      if (nowMs - this.introStart >= this.introMs) this.beginPlay(nowMs);
      return;
    }
    if (this.phase === 'play') {
      if (!this.deadlineFired && nowMs >= this.playDeadline) {
        this.deadlineFired = true;
        this.onDeadline(nowMs);
      }
      if (this.phase !== 'play') return;
      if (this.myFin && this.oppFin) {
        this.finalize(nowMs);
        return;
      }
      if (nowMs >= this.playDeadline + this.graceMs) {
        this.finalize(nowMs);
      }
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= this.revealMs) {
        if (this.level + 1 >= this.totalLevels) this.finishMatch(nowMs);
        else this.startIntro(nowMs, this.level + 1);
      }
      return;
    }
    if (this.phase === 'over' && !this.overVisible && nowMs >= this.overAt) {
      this.overVisible = true;
      this.refreshHud();
    }
  }

  /* ── HUD ── */

  hudState(): RaceBaseHud {
    return this.baseHud();
  }

  protected baseHud(nowMs = this.now()): RaceBaseHud {
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((this.countdownMs - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    return {
      phase: this.phase,
      countdownLabel,
      level: this.level,
      totalLevels: this.totalLevels,
      levelTitle: this.opts.title(this.level),
      levelHint: this.opts.hint(this.level),
      introLeftMs: this.phase === 'intro' ? Math.max(0, this.introMs - (nowMs - this.introStart)) : 0,
      playLeftMs: this.phase === 'play' ? Math.max(0, this.playDeadline - nowMs) : 0,
      revealLeftMs: this.phase === 'reveal' ? Math.max(0, this.revealMs - (nowMs - this.revealStart)) : 0,
      myLevelDone: this.myFin !== null,
      oppLevelDone: this.oppFin !== null,
      myFinMs: this.myFin?.ms ?? null,
      oppFinMs: this.oppFin?.ms ?? null,
      myFinScore: this.myFin?.score ?? null,
      oppFinScore: this.oppFin?.score ?? null,
      myProg: this.myFin ? 1 : this.myProg,
      oppProg: this.oppFin ? 1 : this.oppProg,
      myWins: this.myWins,
      oppWins: this.oppWins,
      myTotalScore: this.myTotalScore,
      oppTotalScore: this.oppTotalScore,
      myPenaltyMs: this.myPenaltyMs,
      results: this.results.slice(),
      result: this.result,
      overVisible: this.overVisible,
      oppOnline: this.oppOnline,
      canPlay: this.phase === 'play' && !this.myFin && nowMs < this.playDeadline,
    };
  }
}

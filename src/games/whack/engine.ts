import { audio } from '../../lib/audio';
import { mulberry32 } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const WHACK_HOLES = 9;
/** 每局随机 10–15 只小驯鹿，出现位置和顺序都由本局种子生成 */
export const WHACK_MIN_TARGETS = 10;
export const WHACK_MAX_TARGETS = 15;
export const WHACK_COUNTDOWN_MS = 3000;
export const WHACK_PENALTY_MS = 500;
export const WHACK_GRACE_MS = 4500;
export const WHACK_CAP_MS = 45000;

export type WhackResult = 'win' | 'lose' | 'tie';

export interface WhackFin {
  /** final time in ms (elapsed + penalties), or null when the player did not finish in time (DNF) */
  ms: number | null;
  err: number;
  at: number;
}

export interface WhackHudState {
  phase: 'countdown' | 'play' | 'over';
  countdownLabel: string;
  idx: number;
  total: number;
  /** hole the next reindeer is hiding in, null when finished / not playing */
  activeHole: number | null;
  /** increments every time a new reindeer pops up (view uses it to replay pop animation) */
  spawnKey: number;
  timeMs: number;
  penaltyMs: number;
  err: number;
  myDone: number;
  myMs: number | null;
  myFinished: boolean;
  oppDone: number;
  oppErr: number;
  oppMs: number | null;
  oppFinished: boolean;
  oppDnf: boolean;
  /** I finished but TA has not yet */
  waitingOpp: boolean;
  result: WhackResult | null;
  overVisible: boolean;
}

type WhackFx = (kind: 'hit' | 'wrong' | 'finish' | 'over', hole: number) => void;

export class WhackEngine {
  readonly round: number;
  readonly seed: number;
  readonly totalTargets: number;
  readonly seq: number[];
  phase: 'countdown' | 'play' | 'over' = 'countdown';
  idx = 0;
  penaltyMs = 0;
  errCount = 0;
  countdownStart = 0;
  startAt = 0;
  spawnKey = 0;
  myFin: WhackFin | null = null;
  oppFin: WhackFin | null = null;
  oppProg = { done: 0, err: 0 };
  overAt = 0;
  result: WhackResult | null = null;
  /** whether the opponent currently has a live connection (drives the waiting banner) */
  oppOnline = true;

  private lastBeep = -1;
  private lastProgAt = 0;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void; fx?: WhackFx };

  constructor(round: number, seed: number, client: RoomClient, cb: { hud: () => void; fx?: WhackFx }) {
    this.round = round;
    this.seed = seed;
    this.client = client;
    this.cb = cb;
    const rng = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
    this.totalTargets = WHACK_MIN_TARGETS + Math.floor(rng() * (WHACK_MAX_TARGETS - WHACK_MIN_TARGETS + 1));
    const seq: number[] = [];
    let prev = -1;
    for (let i = 0; i < this.totalTargets; i += 1) {
      let hole = Math.floor(rng() * WHACK_HOLES);
      if (hole === prev) hole = (hole + 1 + Math.floor(rng() * (WHACK_HOLES - 1))) % WHACK_HOLES;
      seq.push(hole);
      prev = hole;
    }
    this.seq = seq;
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'whack') return;
      if (msg.data.r !== this.round) return;
      this.handleMessage(msg.kind, msg.data);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.unsub?.();
  }

  setOppOnline(online: boolean): void {
    this.oppOnline = online;
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame('whack', kind, { ...data, r: this.round });
  }

  private sendProg(nowMs: number, force: boolean): void {
    if (!force && nowMs - this.lastProgAt < 100) return;
    this.lastProgAt = nowMs;
    this.send('prog', { done: this.idx, err: this.errCount, pen: this.penaltyMs });
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    if (this.phase !== 'play') return;
    const nowMs = this.now();
    if (kind === 'prog') {
      if (this.oppFin) return;
      const done = Number(d.done);
      const err = Number(d.err);
      if (!Number.isInteger(done) || done < 0 || done > this.totalTargets) return;
      const safeErr = Number.isInteger(err) && err >= 0 ? Math.min(999, err) : 0;
      if (done === this.oppProg.done && safeErr === this.oppProg.err) return;
      this.oppProg = { done: Math.max(this.oppProg.done, done), err: Math.max(this.oppProg.err, safeErr) };
      this.cb.hud();
      return;
    }
    if (kind === 'fin') {
      if (this.oppFin) return;
      const rawMs = d.ms;
      const err = Number(d.err);
      if (rawMs !== null && rawMs !== undefined) {
        const n = Number(rawMs);
        if (!Number.isFinite(n) || n < 0) return;
      }
      const ms = rawMs === null || rawMs === undefined ? null : Math.round(Number(rawMs));
      const safeErr = Number.isInteger(err) && err >= 0 ? Math.min(999, err) : this.oppProg.err;
      this.oppFin = { ms, err: safeErr, at: nowMs };
      this.oppProg.done = this.totalTargets;
      this.checkOver(nowMs);
      this.cb.hud();
    }
  }

  /** Whack a hole. Returns true when a reindeer was hit. */
  hit(hole: number): boolean {
    if (this.phase !== 'play' || this.myFin) return false;
    if (!Number.isInteger(hole) || hole < 0 || hole >= WHACK_HOLES) return false;
    const nowMs = this.now();
    const target = this.seq[this.idx];
    if (hole === target) {
      this.idx += 1;
      this.spawnKey += 1;
      if (this.idx >= this.totalTargets) {
        const ms = Math.max(0, Math.round(nowMs - this.startAt)) + this.penaltyMs;
        audio.sfx('pop');
        this.cb.fx?.('hit', hole);
        this.finishMine(ms, nowMs);
      } else {
        audio.sfx('pop');
        this.cb.fx?.('hit', hole);
        this.sendProg(nowMs, true);
        this.cb.hud();
      }
      return true;
    }
    this.errCount += 1;
    this.penaltyMs += WHACK_PENALTY_MS;
    audio.sfx('err');
    this.cb.fx?.('wrong', hole);
    this.sendProg(nowMs, true);
    this.cb.hud();
    return false;
  }

  private finishMine(ms: number | null, nowMs: number): void {
    if (this.myFin) return;
    this.myFin = { ms, err: this.errCount, at: nowMs };
    this.send('fin', { ms, err: this.errCount });
    this.cb.fx?.('finish', -1);
    this.checkOver(nowMs);
  }

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    void rawDt;
    if (this.phase === 'countdown') {
      if (this.countdownStart === 0) {
        this.countdownStart = nowMs;
        this.cb.hud();
      }
      const elapsed = nowMs - this.countdownStart;
      const secLeft = Math.ceil((WHACK_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= WHACK_COUNTDOWN_MS) {
        this.phase = 'play';
        this.startAt = nowMs;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'play') {
      this.checkOver(nowMs);
    }
  }

  private checkOver(nowMs: number): void {
    if (this.phase !== 'play') return;
    // hard cap: anyone still playing at the cap is marked DNF
    if (nowMs - this.startAt >= WHACK_CAP_MS) {
      if (!this.myFin) {
        this.myFin = { ms: null, err: this.errCount, at: nowMs };
        this.send('fin', { ms: null, err: this.errCount });
      }
      if (!this.oppFin) this.oppFin = { ms: null, err: this.oppProg.err, at: nowMs };
      this.finishOver(nowMs);
      return;
    }
    let my = this.myFin;
    let opp = this.oppFin;
    if (my && !opp && nowMs - my.at >= WHACK_GRACE_MS) {
      opp = { ms: null, err: this.oppProg.err, at: nowMs };
      this.oppFin = opp;
      this.oppProg.done = Math.min(this.oppProg.done, this.totalTargets - 1);
    }
    if (opp && !my && nowMs - opp.at >= WHACK_GRACE_MS) {
      my = { ms: null, err: this.errCount, at: nowMs };
      this.myFin = my;
    }
    if (my && opp) this.finishOver(nowMs);
  }

  private finishOver(nowMs: number): void {
    if (this.phase === 'over') return;
    const a = this.myFin?.ms ?? null;
    const b = this.oppFin?.ms ?? null;
    this.result = a === null && b === null ? 'tie' : a === null ? 'lose' : b === null ? 'win' : a < b ? 'win' : a > b ? 'lose' : 'tie';
    this.phase = 'over';
    this.overAt = nowMs + 420;
    audio.sfx(this.result === 'win' ? 'win' : this.result === 'lose' ? 'lose' : 'ding');
    this.cb.fx?.('over', -1);
    this.cb.hud();
  }

  hudState(): WhackHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((WHACK_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    const live = this.phase === 'play' ? Math.max(0, nowMs - this.startAt) + this.penaltyMs : 0;
    const timeMs = this.phase === 'over' ? (this.myFin?.ms ?? WHACK_CAP_MS + this.penaltyMs) : this.myFin ? (this.myFin.ms ?? live) : live;
    const activeHole = this.phase === 'play' && !this.myFin && this.idx < this.totalTargets ? this.seq[this.idx] : null;
    const oppDone = this.oppFin
      ? this.oppFin.ms === null
        ? Math.min(this.oppProg.done, this.totalTargets - 1)
        : this.totalTargets
      : Math.min(this.oppProg.done, this.totalTargets);
    return {
      phase: this.phase,
      countdownLabel,
      idx: this.idx,
      total: this.totalTargets,
      activeHole,
      spawnKey: this.spawnKey,
      timeMs,
      penaltyMs: this.penaltyMs,
      err: this.errCount,
      myDone: this.idx,
      myMs: this.myFin?.ms ?? null,
      myFinished: this.myFin !== null,
      oppDone,
      oppErr: this.oppFin?.err ?? this.oppProg.err,
      oppMs: this.oppFin?.ms ?? null,
      oppFinished: this.oppFin !== null,
      oppDnf: this.oppFin !== null && this.oppFin.ms === null,
      waitingOpp: this.phase === 'play' && this.myFin !== null && this.oppFin === null,
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
    };
  }
}

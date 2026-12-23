import { audio } from '../../lib/audio';
import { mulberry32 } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const WHACK_HOLES = 9;
export const WHACK_PENALTY_MS = 500;
export const WHACK_BOMB_PENALTY_MS = 1000;
export const WHACK_GOLD_BONUS_MS = 800;
export const WHACK_BOMB_LIFE_MS = 950;
export const WHACK_COUNTDOWN_MS = 3000;
export const WHACK_REVEAL_MS = 3000;
export const WHACK_GRACE_MS = 4500;
export const WHACK_CAP_MS = 45000;
export const WHACK_DNF_PENALTY_MS = WHACK_CAP_MS * 2;

export interface WhackLevelCfg {
  name: string;
  targets: number;
  goldRate: number;
  bombRate: number;
  title: string;
  hint: string;
}

export const WHACK_LEVELS: WhackLevelCfg[] = [
  {
    name: '热身雪场',
    targets: 8,
    goldRate: 0,
    bombRate: 0,
    title: '第 1 关 · 热身雪场',
    hint: '看到小驯鹿冒头就点它！敲错雪洞会 +0.5 秒，先熟悉节奏～',
  },
  {
    name: '黄金雪场',
    targets: 10,
    goldRate: 0.24,
    bombRate: 0.22,
    title: '第 2 关 · 黄金雪场',
    hint: '金色驯鹿 -0.8 秒别错过！雪人炸弹千万别敲，敲到 +1 秒！',
  },
  {
    name: '极速雪场',
    targets: 12,
    goldRate: 0.3,
    bombRate: 0.28,
    title: '第 3 关 · 极速雪场',
    hint: '决胜关：驯鹿更多、炸弹更密，三关总用时更短的人获胜！',
  },
];
export const WHACK_TOTAL_LEVELS = WHACK_LEVELS.length;

export type WhackSpawnKind = 'deer' | 'gold' | 'bomb';
export type WhackResult = 'win' | 'lose' | 'tie';
export type WhackOutcome = 'win' | 'lose' | 'draw';
export type WhackFxKind = 'hit' | 'gold' | 'bomb' | 'wrong' | 'finish' | 'level' | 'over';

export interface WhackSpawn {
  hole: number;
  kind: WhackSpawnKind;
}

/** Deterministic per-level spawn list: golden reindeer and snowman bombs (level 2+). */
export function buildWhackSpawns(seed: number, level: number): WhackSpawn[] {
  const cfg = WHACK_LEVELS[Math.max(0, Math.min(WHACK_TOTAL_LEVELS - 1, level))];
  const rng = mulberry32((seed ^ (0x7f4a7c15 + level * 0x9e3779b9)) >>> 0);
  const targetHoles: number[] = [];
  const targetKinds: WhackSpawnKind[] = [];
  let prevHole = -1;
  for (let i = 0; i < cfg.targets; i += 1) {
    let hole = Math.floor(rng() * WHACK_HOLES);
    if (hole === prevHole) hole = (hole + 1 + Math.floor(rng() * (WHACK_HOLES - 1))) % WHACK_HOLES;
    targetHoles.push(hole);
    targetKinds.push(i > 0 && cfg.goldRate > 0 && rng() < cfg.goldRate ? 'gold' : 'deer');
    prevHole = hole;
  }
  const spawns: WhackSpawn[] = [];
  let lastHole = -1;
  for (let i = 0; i < cfg.targets; i += 1) {
    const hole = targetHoles[i];
    if (i >= 1 && cfg.bombRate > 0 && rng() < cfg.bombRate) {
      let bh = Math.floor(rng() * WHACK_HOLES);
      if (bh === hole || bh === lastHole || bh === targetHoles[i - 1]) {
        bh = (bh + 1) % WHACK_HOLES;
        if (bh === hole || bh === lastHole) bh = (bh + 1) % WHACK_HOLES;
        if (bh === hole) bh = (bh + 1) % WHACK_HOLES;
      }
      spawns.push({ hole: bh, kind: 'bomb' });
      lastHole = bh;
    }
    spawns.push({ hole, kind: targetKinds[i] });
    lastHole = hole;
  }
  return spawns;
}

export interface WhackFin {
  /** final level time in ms (elapsed - gold bonus + penalties), or null when DNF */
  ms: number | null;
  err: number;
  at: number;
}

export interface WhackLevelResult {
  level: number;
  myMs: number | null;
  oppMs: number | null;
  myErr: number;
  oppErr: number;
  outcome: WhackOutcome;
}

export interface WhackHudState {
  phase: 'countdown' | 'play' | 'reveal' | 'over';
  countdownLabel: string;
  level: number;
  totalLevels: number;
  levelTitle: string;
  levelHint: string;
  /** hits in the current level */
  idx: number;
  total: number;
  activeHole: number | null;
  activeKind: WhackSpawnKind | null;
  /** increments every time a new target / bomb pops up */
  spawnKey: number;
  timeMs: number;
  bonusMs: number;
  penaltyMs: number;
  err: number;
  myDone: number;
  myFinished: boolean;
  oppDone: number;
  oppErr: number;
  oppMs: number | null;
  oppFinished: boolean;
  oppDnf: boolean;
  waitingOpp: boolean;
  levelResults: WhackLevelResult[];
  levelResult: WhackLevelResult | null;
  revealLeftMs: number;
  myTotalMs: number | null;
  oppTotalMs: number | null;
  result: WhackResult | null;
  overVisible: boolean;
  toast: { id: number; text: string } | null;
}

export class WhackEngine {
  readonly round: number;
  readonly seed: number;
  readonly totalLevels = WHACK_TOTAL_LEVELS;

  level = 0;
  spawns: WhackSpawn[] = [];
  si = 0;
  totalTargets = WHACK_LEVELS[0].targets;
  phase: 'countdown' | 'play' | 'reveal' | 'over' = 'countdown';
  idx = 0;
  bonusMs = 0;
  penaltyMs = 0;
  errCount = 0;
  countdownStart = 0;
  startAt = 0;
  spawnKey = 0;
  bombUntil = 0;
  myFin: WhackFin | null = null;
  oppFin: WhackFin | null = null;
  oppProg = { done: 0, err: 0, pen: 0, bon: 0 };
  levelResults: WhackLevelResult[] = [];
  levelResult: WhackLevelResult | null = null;
  revealStart = 0;
  myWins = 0;
  oppWins = 0;
  overAt = 0;
  result: WhackResult | null = null;
  toast: { id: number; text: string } | null = null;
  oppOnline = true;

  private lastBeep = -1;
  private lastProgAt = 0;
  private toastSeq = 0;
  private toastTimer = 0;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void; fx?: (kind: WhackFxKind, hole: number) => void };

  constructor(round: number, seed: number, client: RoomClient, cb: { hud: () => void; fx?: (kind: WhackFxKind, hole: number) => void }) {
    this.round = round;
    this.seed = seed;
    this.client = client;
    this.cb = cb;
    this.setupLevel(0);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'whack') return;
      if (msg.data.r !== this.round) return;
      this.handleMessage(msg.kind, msg.data);
    });
  }

  get cfg(): WhackLevelCfg {
    return WHACK_LEVELS[Math.max(0, Math.min(WHACK_TOTAL_LEVELS - 1, this.level))];
  }

  dispose(): void {
    this.disposed = true;
    this.unsub?.();
    window.clearTimeout(this.toastTimer);
  }

  setOppOnline(online: boolean): void {
    this.oppOnline = online;
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame('whack', kind, { ...data, r: this.round, lv: this.level });
  }

  private setToast(text: string): void {
    this.toastSeq += 1;
    this.toast = { id: this.toastSeq, text };
    const id = this.toastSeq;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.toastSeq === id) {
        this.toast = null;
        this.cb.hud();
      }
    }, 1100);
  }

  private setupLevel(level: number): void {
    this.level = level;
    this.spawns = buildWhackSpawns(this.seed, level);
    this.si = 0;
    this.totalTargets = this.cfg.targets;
    this.idx = 0;
    this.bonusMs = 0;
    this.penaltyMs = 0;
    this.errCount = 0;
    this.countdownStart = 0;
    this.startAt = 0;
    this.spawnKey += 1;
    this.bombUntil = this.spawns[0]?.kind === 'bomb' ? 0 : 0;
    this.myFin = null;
    this.oppFin = null;
    this.oppProg = { done: 0, err: 0, pen: 0, bon: 0 };
    this.levelResult = null;
    this.revealStart = 0;
    this.phase = 'countdown';
    this.lastBeep = -1;
    this.lastProgAt = 0;
    this.toast = null;
  }

  private sendProg(nowMs: number, force: boolean): void {
    if (!force && nowMs - this.lastProgAt < 100) return;
    this.lastProgAt = nowMs;
    this.send('prog', { done: this.idx, err: this.errCount, pen: this.penaltyMs, bon: this.bonusMs });
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    if (this.phase === 'over') return;
    if (Number(d.lv) !== this.level) return;
    const nowMs = this.now();
    if (kind === 'prog') {
      if (this.oppFin || this.phase === 'reveal') return;
      const done = Number(d.done);
      const err = Number(d.err);
      if (!Number.isInteger(done) || done < 0 || done > this.totalTargets) return;
      const safeErr = Number.isInteger(err) && err >= 0 ? Math.min(999, err) : 0;
      if (done === this.oppProg.done && safeErr === this.oppProg.err) return;
      const pen = Number(d.pen);
      const bon = Number(d.bon);
      this.oppProg = {
        done: Math.max(this.oppProg.done, done),
        err: Math.max(this.oppProg.err, safeErr),
        pen: Number.isFinite(pen) && pen >= 0 ? pen : this.oppProg.pen,
        bon: Number.isFinite(bon) && bon >= 0 ? bon : this.oppProg.bon,
      };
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
      if (this.phase === 'countdown') {
        // the other side already finished their countdown and this level — catch up
        this.phase = 'play';
        this.startAt = nowMs;
        this.spawnKey += 1;
      }
      this.checkLevel(nowMs);
      this.cb.hud();
    }
  }

  private advanceSpawn(nowMs: number): void {
    this.si += 1;
    this.spawnKey += 1;
    const nxt = this.spawns[this.si];
    this.bombUntil = nxt && nxt.kind === 'bomb' ? nowMs + WHACK_BOMB_LIFE_MS : 0;
  }

  /** Tap a hole. Returns true when a reindeer (normal or gold) was caught. */
  hit(hole: number): boolean {
    if (this.phase !== 'play' || this.myFin) return false;
    if (!Number.isInteger(hole) || hole < 0 || hole >= WHACK_HOLES) return false;
    const nowMs = this.now();
    const cur = this.spawns[this.si];
    if (!cur) return false;
    if (cur.kind === 'bomb') {
      if (hole === cur.hole) {
        this.errCount += 1;
        this.penaltyMs += WHACK_BOMB_PENALTY_MS;
        audio.sfx('crash');
        this.cb.fx?.('bomb', hole);
        this.advanceSpawn(nowMs);
        this.setToast('💣 敲到雪人炸弹！+1.0 秒');
        this.sendProg(nowMs, true);
        this.cb.hud();
        return false;
      }
      this.wrongHole(hole, nowMs);
      return false;
    }
    if (hole !== cur.hole) {
      this.wrongHole(hole, nowMs);
      return false;
    }
    this.idx += 1;
    const gold = cur.kind === 'gold';
    if (gold) this.bonusMs += WHACK_GOLD_BONUS_MS;
    audio.sfx(gold ? 'power' : 'pop');
    this.cb.fx?.(gold ? 'gold' : 'hit', hole);
    if (gold) this.setToast('🌟 黄金驯鹿！-0.8 秒');
    if (this.idx >= this.totalTargets) {
      const ms = Math.max(0, Math.round(nowMs - this.startAt - this.bonusMs + this.penaltyMs));
      this.advanceSpawn(nowMs);
      this.finishLevelMine(ms, nowMs);
      return true;
    }
    this.advanceSpawn(nowMs);
    this.sendProg(nowMs, true);
    this.cb.hud();
    return true;
  }

  private wrongHole(hole: number, nowMs: number): void {
    this.errCount += 1;
    this.penaltyMs += WHACK_PENALTY_MS;
    audio.sfx('err');
    this.cb.fx?.('wrong', hole);
    this.setToast('敲错雪洞啦 +0.5 秒');
    this.sendProg(nowMs, true);
    this.cb.hud();
  }

  private finishLevelMine(ms: number | null, nowMs: number): void {
    if (this.myFin) return;
    this.myFin = { ms, err: this.errCount, at: nowMs };
    this.send('fin', { ms, err: this.errCount });
    this.cb.fx?.('finish', -1);
    this.checkLevel(nowMs);
    this.cb.hud();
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
        this.spawnKey += 1;
        this.bombUntil = this.spawns[this.si]?.kind === 'bomb' ? nowMs + WHACK_BOMB_LIFE_MS : 0;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'play') {
      // bombs fizzle out on their own after a moment
      if (!this.myFin) {
        const cur = this.spawns[this.si];
        if (cur && cur.kind === 'bomb' && this.bombUntil > 0 && nowMs >= this.bombUntil) {
          this.advanceSpawn(nowMs);
          this.cb.hud();
        }
      }
      this.checkLevel(nowMs);
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= WHACK_REVEAL_MS) {
        if (this.level + 1 >= this.totalLevels) {
          this.finishOver(nowMs);
        } else {
          audio.sfx('whoosh');
          this.setupLevel(this.level + 1);
          this.cb.hud();
        }
      }
    }
  }

  private checkLevel(nowMs: number): void {
    if (this.phase !== 'play' && this.phase !== 'countdown') return;
    if (this.phase === 'countdown') return;
    // hard cap: anyone still playing at the cap is marked DNF
    if (nowMs - this.startAt >= WHACK_CAP_MS) {
      if (!this.myFin) {
        this.myFin = { ms: null, err: this.errCount, at: nowMs };
        this.send('fin', { ms: null, err: this.errCount });
      }
      if (!this.oppFin) this.oppFin = { ms: null, err: this.oppProg.err, at: nowMs };
      this.concludeLevel(nowMs);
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
    if (my && opp) this.concludeLevel(nowMs);
  }

  private concludeLevel(nowMs: number): void {
    if (this.phase !== 'play') return;
    const myMs = this.myFin?.ms ?? null;
    const oppMs = this.oppFin?.ms ?? null;
    const myVal = this.myFin ? (myMs ?? WHACK_DNF_PENALTY_MS) : WHACK_DNF_PENALTY_MS;
    const oppVal = this.oppFin ? (oppMs ?? WHACK_DNF_PENALTY_MS) : WHACK_DNF_PENALTY_MS;
    const outcome: WhackOutcome = myVal === oppVal ? 'draw' : myVal < oppVal ? 'win' : 'lose';
    const res: WhackLevelResult = {
      level: this.level,
      myMs,
      oppMs,
      myErr: this.myFin?.err ?? this.errCount,
      oppErr: this.oppFin?.err ?? this.oppProg.err,
      outcome,
    };
    this.levelResult = res;
    this.levelResults.push(res);
    if (outcome === 'win') this.myWins += 1;
    else if (outcome === 'lose') this.oppWins += 1;
    this.phase = 'reveal';
    this.revealStart = nowMs;
    audio.sfx(outcome === 'win' ? 'match' : outcome === 'lose' ? 'mismatch' : 'ding');
    this.cb.fx?.('level', -1);
    this.cb.hud();
  }

  private totals(): { mine: number; theirs: number } {
    let mine = 0;
    let theirs = 0;
    for (const r of this.levelResults) {
      mine += r.myMs ?? WHACK_DNF_PENALTY_MS;
      theirs += r.oppMs ?? WHACK_DNF_PENALTY_MS;
    }
    return { mine, theirs };
  }

  private finishOver(nowMs: number): void {
    if (this.phase === 'over') return;
    const { mine, theirs } = this.totals();
    this.result = Math.abs(mine - theirs) < 8 ? 'tie' : mine < theirs ? 'win' : 'lose';
    this.phase = 'over';
    this.overAt = nowMs + 600;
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
    const liveMs = Math.max(0, nowMs - this.startAt - this.bonusMs + this.penaltyMs);
    const timeMs = this.myFin ? (this.myFin.ms ?? liveMs) : liveMs;
    const cur = this.spawns[this.si];
    const active = this.phase === 'play' && !this.myFin && cur ? cur : null;
    const prev = this.totals();
    const myTotalMs =
      this.phase === 'over'
        ? prev.mine
        : prev.mine + (this.phase === 'countdown' ? 0 : this.myFin ? (this.myFin.ms ?? WHACK_DNF_PENALTY_MS) : liveMs);
    const oppLive = Math.max(0, nowMs - this.startAt - this.oppProg.bon + this.oppProg.pen);
    const oppTotalMs =
      this.phase === 'over'
        ? prev.theirs
        : prev.theirs + (this.phase === 'countdown' ? 0 : this.oppFin ? (this.oppFin.ms ?? WHACK_DNF_PENALTY_MS) : oppLive);
    const oppDone = this.oppFin
      ? this.oppFin.ms === null
        ? Math.min(this.oppProg.done, this.totalTargets - 1)
        : this.totalTargets
      : Math.min(this.oppProg.done, this.totalTargets);
    return {
      phase: this.phase,
      countdownLabel,
      level: this.level,
      totalLevels: this.totalLevels,
      levelTitle: this.cfg.title,
      levelHint: this.cfg.hint,
      idx: this.idx,
      total: this.totalTargets,
      activeHole: active ? active.hole : null,
      activeKind: active ? active.kind : null,
      spawnKey: this.spawnKey,
      timeMs,
      bonusMs: this.bonusMs,
      penaltyMs: this.penaltyMs,
      err: this.errCount,
      myDone: this.idx,
      myFinished: this.myFin !== null,
      oppDone,
      oppErr: this.oppFin?.err ?? this.oppProg.err,
      oppMs: this.oppFin?.ms ?? null,
      oppFinished: this.oppFin !== null,
      oppDnf: this.oppFin !== null && this.oppFin.ms === null,
      waitingOpp: this.phase === 'play' && this.myFin !== null && this.oppFin === null,
      levelResults: this.levelResults.map((r) => ({ ...r })),
      levelResult: this.levelResult,
      revealLeftMs: this.phase === 'reveal' ? Math.max(0, WHACK_REVEAL_MS - (nowMs - this.revealStart)) : 0,
      myTotalMs,
      oppTotalMs,
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      toast: this.toast,
    };
  }
}

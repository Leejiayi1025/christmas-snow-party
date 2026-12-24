import {
  TRUTH_CATS,
  TRUTH_DICE_HEAT,
  TRUTH_QUESTIONS,
  TRUTH_TOTAL_ROUNDS,
  type TruthCat,
  type TruthHeat,
  type TruthQuestion,
} from '../../data/truth';
import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const TRUTH_COUNTDOWN_MS = 3000;
export const TRUTH_ROLL_TIMEOUT_MS = 15000;
export const TRUTH_ROLL_MS = 1600;
export const TRUTH_ANSWER_MS = 60000;
export const TRUTH_RATING_MS = 30000;
export const TRUTH_FOLLOWUP_MS = 45000;
export const TRUTH_FOLLOW_RATING_MS = 20000;
export const TRUTH_REVEAL_MS = 4500;
export const TRUTH_MAX_SKIPS = 2;
export const TRUTH_SKIP_PENALTY = 2;
export const TRUTH_REACTIONS = ['😏', '😳', '❤️', '🔥'] as const;

export type TruthPhase = 'countdown' | 'roll' | 'rolling' | 'question' | 'rating' | 'followup' | 'followRating' | 'reveal' | 'over';

export const TRUTH_RATING_OPTIONS = [
  { v: 2, label: '太坦诚了', emoji: '💯', bonus: 3, hint: '回答得超认真，加 3 心跳' },
  { v: 1, label: '勉强过关', emoji: '😌', bonus: 1, hint: '还算诚实，加 1 心跳' },
  { v: 0, label: '在敷衍我', emoji: '🤨', bonus: 0, hint: '必须回答追问才行' },
] as const;

export const TRUTH_FOLLOW_OPTIONS = [
  { v: 1, label: '这还差不多', emoji: '🥰', bonus: 2, hint: '追问也答了，加 2 心跳' },
  { v: 0, label: '还是敷衍', emoji: '😤', bonus: 0, hint: '不加心跳，下轮再战' },
] as const;

export interface TruthRoundPlan {
  dice: number;
  heat: TruthHeat;
  q: TruthQuestion;
}

export interface TruthHistoryItem {
  i: number;
  dice: number;
  heat: TruthHeat;
  q: string;
  cat: TruthCat;
  byMe: boolean;
  base: number;
  bonus: number;
  delta: number;
  skipped: boolean;
  rating: number | null;
  followRating: number | null;
}

export interface TruthReveal extends TruthHistoryItem {
  at: number;
}

export interface TruthReaction {
  e: number;
  from: 'me' | 'opp';
  at: number;
  key: number;
}

export interface TruthHudState {
  phase: TruthPhase;
  countdownLabel: string;
  roundIdx: number;
  total: number;
  dice: number;
  heat: TruthHeat;
  question: TruthQuestion;
  category: { name: string; emoji: string; color: string };
  /** the roller is also the answerer; host rolls even rounds, guest rolls odd rounds */
  rollerIsMe: boolean;
  rollerName: 'me' | 'opp';
  myScore: number;
  oppScore: number;
  mySkips: number;
  oppSkips: number;
  timeLeftMs: number;
  timeFrac: number;
  reveal: TruthReveal | null;
  rating: number | null;
  followRating: number | null;
  history: TruthHistoryItem[];
  lastReact: TruthReaction | null;
  overVisible: boolean;
  result: 'win' | 'lose' | 'draw' | null;
}

/** Build 12 deterministic rounds: dice value + a never-repeated question from the matching heat pool. */
function buildPlan(seed: number): TruthRoundPlan[] {
  const rng = mulberry32((seed ^ 0x7a17b00b) >>> 0);
  const pools: Record<TruthHeat, TruthQuestion[]> = { 0: [], 1: [], 2: [], 3: [] };
  for (const q of TRUTH_QUESTIONS) pools[q.heat].push(q);
  for (const h of [0, 1, 2, 3] as TruthHeat[]) pools[h] = shuffled(pools[h], rng);
  const used = new Set<number>();
  const cursor: Record<TruthHeat, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const plan: TruthRoundPlan[] = [];
  for (let i = 0; i < TRUTH_TOTAL_ROUNDS; i += 1) {
    const dice = 1 + Math.floor(rng() * 6);
    const heat = TRUTH_DICE_HEAT[dice - 1];
    const pool = pools[heat];
    let q = pool[cursor[heat] % pool.length];
    cursor[heat] += 1;
    while (used.has(q.id) && cursor[heat] <= pool.length * 2) {
      q = pool[cursor[heat] % pool.length];
      cursor[heat] += 1;
    }
    used.add(q.id);
    plan.push({ dice, heat, q });
  }
  return plan;
}

export class TruthEngine {
  readonly round: number;
  readonly seed: number;
  readonly meIsHost: boolean;
  readonly plan: TruthRoundPlan[];
  phase: TruthPhase = 'countdown';
  roundIdx = 0;
  myScore = 0;
  oppScore = 0;
  mySkips = TRUTH_MAX_SKIPS;
  oppSkips = TRUTH_MAX_SKIPS;
  countdownStart = 0;
  rollDeadline = 0;
  rollStart = 0;
  qDeadline = 0;
  ratingDeadline = 0;
  followDeadline = 0;
  followRatingDeadline = 0;
  revealStart = 0;
  overAt = 0;
  overVisible = false;
  reveal: TruthReveal | null = null;
  history: TruthHistoryItem[] = [];
  lastReact: TruthReaction | null = null;
  reactKey = 0;
  oppOnline = true;

  private rolled = false;
  private skipped = false;
  private answered = false;
  private rating: number | null = null;
  private followRating: number | null = null;
  private lastBeep = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void };

  constructor(round: number, seed: number, meIsHost: boolean, client: RoomClient, cb: { hud: () => void }) {
    this.round = round;
    this.seed = seed;
    this.meIsHost = meIsHost;
    this.client = client;
    this.cb = cb;
    this.plan = buildPlan(seed);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'truth') return;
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

  /** Host rolls 1st, 3rd, 5th… rounds (even indexes); guest rolls odd indexes. */
  rollerIsMeAt(i: number): boolean {
    return (i % 2 === 0) === this.meIsHost;
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown> = {}): void {
    this.client.sendGame('truth', kind, { ...data, r: this.round });
  }

  private currentPlan(): TruthRoundPlan {
    return this.plan[this.roundIdx];
  }

  private basePoints(): number {
    return this.currentPlan().dice + 2;
  }

  /* ───────────────────────── messaging ───────────────────────── */

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    if (kind === 'react') {
      const e = Number(d.e);
      if (!Number.isInteger(e) || e < 0 || e >= TRUTH_REACTIONS.length) return;
      this.reactKey += 1;
      this.lastReact = { e, from: 'opp', at: this.now(), key: this.reactKey };
      audio.sfx('pop');
      this.cb.hud();
      return;
    }
    if (this.phase === 'reveal' || this.phase === 'over') return;
    const nowMs = this.now();
    switch (kind) {
      case 'roll':
        this.onOppRoll(nowMs);
        break;
      case 'done':
        this.onOppDone(nowMs);
        break;
      case 'skip':
        this.onOppSkip(nowMs);
        break;
      case 'rate': {
        const v = Number(d.v);
        if (this.rating !== null || (v !== 0 && v !== 1 && v !== 2)) return;
        this.onOppRate(v, nowMs);
        break;
      }
      case 'followDone':
        this.onOppFollowDone(nowMs);
        break;
      case 'followRate': {
        const v = Number(d.v);
        if (this.followRating !== null || this.phase !== 'followRating') return;
        this.applyFollowRate(v === 1 ? 1 : 0, nowMs);
        break;
      }
      default:
        break;
    }
  }

  private onOppRoll(nowMs: number): void {
    if (this.rolled) return;
    this.rolled = true;
    this.phase = 'rolling';
    this.rollStart = nowMs;
    audio.sfx('whoosh');
    this.cb.hud();
  }

  private onOppDone(nowMs: number): void {
    if (this.answered) return;
    this.answered = true;
    if (this.phase === 'rating' || this.phase === 'followup' || this.phase === 'followRating') return;
    this.enterRating(nowMs);
  }

  private onOppSkip(nowMs: number): void {
    if (this.skipped) return;
    this.skipped = true;
    this.oppSkips = Math.max(0, this.oppSkips - 1);
    this.finishSkipped(nowMs);
  }

  private onOppRate(v: number, nowMs: number): void {
    if (v === 0) {
      if (this.phase === 'followup' || this.phase === 'followRating') return;
      this.rating = 0;
      this.phase = 'followup';
      this.followDeadline = nowMs + TRUTH_FOLLOWUP_MS;
      audio.sfx('err');
      this.cb.hud();
      return;
    }
    this.applyRatingResult(v, nowMs);
  }

  private onOppFollowDone(nowMs: number): void {
    if (this.followRating !== null) return;
    this.phase = 'followRating';
    this.followRatingDeadline = nowMs + TRUTH_FOLLOW_RATING_MS;
    audio.sfx('tick');
    this.cb.hud();
  }

  /* ───────────────────────── player actions ───────────────────────── */

  /** Roller: throw the dice. */
  roll(): void {
    if (this.phase !== 'roll' || !this.rollerIsMeAt(this.roundIdx) || this.rolled) return;
    this.doRoll();
  }

  private doRoll(): void {
    if (this.rolled) return;
    this.rolled = true;
    this.phase = 'rolling';
    this.rollStart = this.now();
    audio.sfx('whoosh');
    this.send('roll');
    this.cb.hud();
  }

  /** Answerer: finished answering out loud. */
  done(): void {
    if (this.phase !== 'question' || !this.rollerIsMeAt(this.roundIdx) || this.answered) return;
    this.doDone();
  }

  private doDone(): void {
    if (this.answered) return;
    this.answered = true;
    audio.sfx('tap');
    this.send('done');
    this.enterRating(this.now());
  }

  /** Answerer: skip this question (limited to 2 per player, -2 hearts). */
  skip(): void {
    if (this.phase !== 'question' || !this.rollerIsMeAt(this.roundIdx) || this.skipped) return;
    if (this.mySkips <= 0) return;
    this.skipped = true;
    this.mySkips -= 1;
    audio.sfx('drop');
    this.send('skip');
    this.finishSkipped(this.now());
  }

  /** Rater (the partner of the roller): rate the answer. */
  rate(v: number): void {
    if (this.phase !== 'rating' || this.rollerIsMeAt(this.roundIdx)) return;
    if (this.rating !== null || (v !== 0 && v !== 1 && v !== 2)) return;
    this.send('rate', { v });
    audio.sfx('tap');
    if (v === 0) {
      this.rating = 0;
      this.phase = 'followup';
      this.followDeadline = this.now() + TRUTH_FOLLOWUP_MS;
      this.cb.hud();
      return;
    }
    this.applyRatingResult(v, this.now());
  }

  /** Answerer: finished the follow-up question. */
  followDone(): void {
    if (this.phase !== 'followup' || !this.rollerIsMeAt(this.roundIdx)) return;
    this.send('followDone');
    audio.sfx('tap');
    this.phase = 'followRating';
    this.followRatingDeadline = this.now() + TRUTH_FOLLOW_RATING_MS;
    this.cb.hud();
  }

  /** Rater: rate the follow-up answer. */
  followRate(v: number): void {
    if (this.phase !== 'followRating' || this.rollerIsMeAt(this.roundIdx)) return;
    if (this.followRating !== null) return;
    this.send('followRate', { v: v === 1 ? 1 : 0 });
    audio.sfx('tap');
    this.applyFollowRate(v === 1 ? 1 : 0, this.now());
  }

  react(index: number): void {
    if (index < 0 || index >= TRUTH_REACTIONS.length) return;
    if (this.phase === 'over') return;
    this.reactKey += 1;
    this.lastReact = { e: index, from: 'me', at: this.now(), key: this.reactKey };
    audio.sfx('pop');
    this.send('react', { e: index });
    this.cb.hud();
  }

  /* ───────────────────────── round transitions ───────────────────────── */

  private enterRating(nowMs: number): void {
    this.phase = 'rating';
    this.ratingDeadline = nowMs + TRUTH_RATING_MS;
    audio.sfx('flip');
    this.cb.hud();
  }

  private applyRatingResult(v: number, nowMs: number): void {
    this.rating = v;
    const bonus = v === 2 ? 3 : 1;
    this.finishRound(bonus, nowMs);
  }

  private applyFollowRate(v: 0 | 1, nowMs: number): void {
    this.followRating = v;
    const bonus = v === 1 ? 2 : 0;
    this.finishRound(bonus, nowMs);
  }

  private finishSkipped(nowMs: number): void {
    const byMe = this.rollerIsMeAt(this.roundIdx);
    const before = byMe ? this.myScore : this.oppScore;
    const after = Math.max(0, before - TRUTH_SKIP_PENALTY);
    if (byMe) this.myScore = after;
    else this.oppScore = after;
    this.commitReveal({ bonus: 0, delta: after - before, skipped: true }, nowMs);
  }

  private finishRound(bonus: number, nowMs: number): void {
    const byMe = this.rollerIsMeAt(this.roundIdx);
    const delta = this.basePoints() + bonus;
    if (byMe) this.myScore += delta;
    else this.oppScore += delta;
    this.commitReveal({ bonus, delta, skipped: false }, nowMs);
  }

  private commitReveal(info: { bonus: number; delta: number; skipped: boolean }, nowMs: number): void {
    const p = this.currentPlan();
    const byMe = this.rollerIsMeAt(this.roundIdx);
    const item: TruthHistoryItem = {
      i: this.roundIdx,
      dice: p.dice,
      heat: p.heat,
      q: p.q.q,
      cat: p.q.cat,
      byMe,
      base: this.basePoints(),
      bonus: info.bonus,
      delta: info.delta,
      skipped: info.skipped,
      rating: this.rating,
      followRating: this.followRating,
    };
    this.history.push(item);
    this.reveal = { ...item, at: nowMs };
    this.revealStart = nowMs;
    this.phase = 'reveal';
    if (info.skipped) audio.sfx('mismatch');
    else if (p.heat >= 2) audio.sfx('match');
    else audio.sfx('ding');
    this.cb.hud();
  }

  private startNextRound(nowMs: number): void {
    if (this.roundIdx + 1 >= this.plan.length) {
      this.phase = 'over';
      this.overAt = nowMs + 380;
      this.overVisible = false;
      const res = this.result();
      audio.sfx(res === 'win' ? 'win' : res === 'lose' ? 'lose' : 'ding');
      this.cb.hud();
      return;
    }
    this.roundIdx += 1;
    this.rolled = false;
    this.skipped = false;
    this.answered = false;
    this.rating = null;
    this.followRating = null;
    this.reveal = null;
    this.phase = 'roll';
    this.rollDeadline = nowMs + TRUTH_ROLL_TIMEOUT_MS;
    audio.sfx('tick');
    this.cb.hud();
  }

  /* ───────────────────────── ticking ───────────────────────── */

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    void rawDt;
    if (this.phase === 'countdown') {
      if (this.countdownStart === 0) {
        this.countdownStart = nowMs;
        this.cb.hud();
      }
      const elapsed = nowMs - this.countdownStart;
      const secLeft = Math.ceil((TRUTH_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= TRUTH_COUNTDOWN_MS) {
        this.phase = 'roll';
        this.rollDeadline = nowMs + TRUTH_ROLL_TIMEOUT_MS;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'over') {
      if (!this.overVisible && nowMs >= this.overAt) {
        this.overVisible = true;
        this.cb.hud();
      }
      return;
    }
    const iAmRoller = this.rollerIsMeAt(this.roundIdx);
    if (this.phase === 'roll') {
      if (iAmRoller) {
        if (nowMs >= this.rollDeadline) this.doRoll();
      } else if (nowMs >= this.rollDeadline + 1200) {
        this.doRoll();
      }
      return;
    }
    if (this.phase === 'rolling') {
      if (nowMs - this.rollStart >= TRUTH_ROLL_MS) {
        this.phase = 'question';
        this.qDeadline = nowMs + TRUTH_ANSWER_MS;
        audio.sfx('ding');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'question') {
      if (iAmRoller) {
        if (nowMs >= this.qDeadline) this.doDone();
      } else if (nowMs >= this.qDeadline + 1200) {
        this.answered = true;
        this.enterRating(nowMs);
      }
      return;
    }
    if (this.phase === 'rating') {
      if (!iAmRoller) {
        if (nowMs >= this.ratingDeadline) this.rate(1);
      } else if (nowMs >= this.ratingDeadline + 1200) {
        this.rating = 1;
        this.finishRound(1, nowMs);
      }
      return;
    }
    if (this.phase === 'followup') {
      if (iAmRoller) {
        if (nowMs >= this.followDeadline) this.followDone();
      } else if (nowMs >= this.followDeadline + 1200) {
        this.phase = 'followRating';
        this.followRatingDeadline = nowMs + TRUTH_FOLLOW_RATING_MS;
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'followRating') {
      if (!iAmRoller) {
        if (nowMs >= this.followRatingDeadline) this.followRate(1);
      } else if (nowMs >= this.followRatingDeadline + 1200) {
        this.followRating = 1;
        this.finishRound(2, nowMs);
      }
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= TRUTH_REVEAL_MS) this.startNextRound(nowMs);
    }
  }

  /* ───────────────────────── HUD ───────────────────────── */

  result(): 'win' | 'lose' | 'draw' | null {
    if (this.phase !== 'over') return null;
    if (this.myScore > this.oppScore) return 'win';
    if (this.myScore < this.oppScore) return 'lose';
    return 'draw';
  }

  hudState(): TruthHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((TRUTH_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    let timeLeftMs = 0;
    let timeFrac = 0;
    if (this.phase === 'roll') {
      timeLeftMs = Math.max(0, this.rollDeadline - nowMs);
      timeFrac = timeLeftMs / TRUTH_ROLL_TIMEOUT_MS;
    } else if (this.phase === 'question') {
      timeLeftMs = Math.max(0, this.qDeadline - nowMs);
      timeFrac = timeLeftMs / TRUTH_ANSWER_MS;
    } else if (this.phase === 'rating') {
      timeLeftMs = Math.max(0, this.ratingDeadline - nowMs);
      timeFrac = timeLeftMs / TRUTH_RATING_MS;
    } else if (this.phase === 'followup') {
      timeLeftMs = Math.max(0, this.followDeadline - nowMs);
      timeFrac = timeLeftMs / TRUTH_FOLLOWUP_MS;
    } else if (this.phase === 'followRating') {
      timeLeftMs = Math.max(0, this.followRatingDeadline - nowMs);
      timeFrac = timeLeftMs / TRUTH_FOLLOW_RATING_MS;
    } else if (this.phase === 'reveal') {
      timeLeftMs = Math.max(0, TRUTH_REVEAL_MS - (nowMs - this.revealStart));
      timeFrac = timeLeftMs / TRUTH_REVEAL_MS;
    }
    const p = this.currentPlan();
    const rollerIsMe = this.rollerIsMeAt(this.roundIdx);
    return {
      phase: this.phase,
      countdownLabel,
      roundIdx: this.roundIdx,
      total: this.plan.length,
      dice: p.dice,
      heat: p.heat,
      question: p.q,
      category: TRUTH_CATS[p.q.cat],
      rollerIsMe,
      rollerName: rollerIsMe ? 'me' : 'opp',
      myScore: this.myScore,
      oppScore: this.oppScore,
      mySkips: this.mySkips,
      oppSkips: this.oppSkips,
      timeLeftMs,
      timeFrac: Math.max(0, Math.min(1, timeFrac)),
      reveal: this.reveal,
      rating: this.rating,
      followRating: this.followRating,
      history: this.history.slice(),
      lastReact: this.lastReact,
      overVisible: this.phase === 'over' && this.overVisible,
      result: this.result(),
    };
  }
}

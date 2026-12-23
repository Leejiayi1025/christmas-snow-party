import { TRUTH_CATEGORIES, TRUTH_CAT_MAP, TRUTH_QUESTIONS, type Heat, type TruthCat, type TruthCategory, type TruthQuestion } from '../../data/truth';
import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const TRUTH_TOTAL = 10;
export const TRUTH_ANSWER_MS = 24000;
export const TRUTH_REVEAL_MS = 5200;
export const TRUTH_COUNTDOWN_MS = 3000;
export const TRUTH_REACTIONS = ['😏', '😳', '❤️', '🔥'] as const;
export const HEAT_POINTS: [number, number, number, number] = [2, 5, 8, 12];
export const HEAT_LABELS = ['含蓄', '坦率', '大胆', '火辣'] as const;

export interface TruthHistoryItem {
  q: number;
  pick: number | null;
  heat: Heat;
  pts: number;
  byMe: boolean;
}

export interface TruthReveal {
  q: number;
  pick: number | null;
  heat: Heat;
  pts: number;
  byMe: boolean;
  at: number;
}

export interface TruthReaction {
  e: number;
  from: 'me' | 'opp';
  at: number;
  key: number;
}

export interface TruthHudState {
  phase: 'countdown' | 'question' | 'reveal' | 'over';
  countdownLabel: string;
  qIndex: number;
  total: number;
  question: TruthQuestion;
  category: TruthCategory;
  /** true when it is my turn to answer */
  answererIsMe: boolean;
  answererName: 'me' | 'opp';
  myPick: number | null;
  reveal: TruthReveal | null;
  myScore: number;
  oppScore: number;
  timeLeftMs: number;
  history: TruthHistoryItem[];
  lastReact: TruthReaction | null;
  overVisible: boolean;
  result: 'win' | 'lose' | 'draw' | null;
}

/** Pick 10 questions with rotating categories so nobody gets bored by one topic. */
function pickQuestions(seed: number): TruthQuestion[] {
  const rng = mulberry32((seed ^ 0x7a17b00b) >>> 0);
  const byCat = new Map<TruthCat, TruthQuestion[]>();
  for (const c of TRUTH_CATEGORIES) byCat.set(c.id, []);
  for (const q of TRUTH_QUESTIONS) byCat.get(q.cat)?.push(q);
  const cats = shuffled(
    TRUTH_CATEGORIES.map((c) => c.id),
    rng,
  );
  const pools = new Map<TruthCat, TruthQuestion[]>();
  for (const c of cats) pools.set(c, shuffled(byCat.get(c) ?? [], rng));
  const out: TruthQuestion[] = [];
  let round = 0;
  while (out.length < TRUTH_TOTAL) {
    for (const c of cats) {
      const pool = pools.get(c) ?? [];
      if (round < pool.length && out.length < TRUTH_TOTAL) out.push(pool[round]);
    }
    round += 1;
    if (round > 20) break;
  }
  return out;
}

export class TruthEngine {
  readonly round: number;
  readonly seed: number;
  readonly questions: TruthQuestion[];
  readonly meIsHost: boolean;
  phase: 'countdown' | 'question' | 'reveal' | 'over' = 'countdown';
  qIndex = 0;
  myScore = 0;
  oppScore = 0;
  countdownStart = 0;
  qDeadline = 0;
  revealStart = 0;
  overAt = 0;
  reveal: TruthReveal | null = null;
  history: TruthHistoryItem[] = [];
  picks: Array<number | null>;
  lastReact: TruthReaction | null = null;
  reactKey = 0;
  oppOnline = true;

  private lastBeep = -1;
  private overAnnounced = false;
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
    this.questions = pickQuestions(seed);
    this.picks = Array.from({ length: this.questions.length }, () => null);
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

  /** Host answers 1st, 3rd, 5th… questions. */
  answererIsMeAt(q: number): boolean {
    return (q % 2 === 0) === this.meIsHost;
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame('truth', kind, { ...data, r: this.round });
  }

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
    if (kind !== 'ans') return;
    const q = Number(d.q);
    const pick = Number(d.pick);
    if (q !== this.qIndex) return;
    if (!Number.isInteger(pick) || pick < 0 || pick > 3) return;
    if (this.answererIsMeAt(q)) return;
    if (this.phase === 'countdown') {
      // the other side already finished the countdown: skip ahead so the answer is never lost
      this.phase = 'question';
      this.qDeadline = this.now() + TRUTH_ANSWER_MS;
      audio.sfx('go');
    }
    if (this.phase !== 'question') return;
    if (this.picks[q] !== null) return;
    this.picks[q] = pick;
    this.cb.hud();
  }

  pick(index: number): void {
    if (this.phase !== 'question') return;
    if (index < 0 || index > 3) return;
    if (!this.answererIsMeAt(this.qIndex)) return;
    if (this.picks[this.qIndex] !== null) return;
    this.picks[this.qIndex] = index;
    audio.sfx('tap');
    this.send('ans', { q: this.qIndex, pick: index });
    this.cb.hud();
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
        this.phase = 'question';
        this.qDeadline = nowMs + TRUTH_ANSWER_MS;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'over') {
      if (!this.overAnnounced && nowMs >= this.overAt) {
        this.overAnnounced = true;
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'question') {
      if (this.picks[this.qIndex] !== null || nowMs >= this.qDeadline) this.startReveal(nowMs);
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= TRUTH_REVEAL_MS) {
        if (this.qIndex + 1 >= this.questions.length) {
          this.phase = 'over';
          this.overAt = nowMs + 320;
          this.cb.hud();
        } else {
          this.qIndex += 1;
          this.phase = 'question';
          this.qDeadline = nowMs + TRUTH_ANSWER_MS;
          this.reveal = null;
          audio.sfx('tick');
          this.cb.hud();
        }
      }
    }
  }

  private startReveal(nowMs: number): void {
    const q = this.qIndex;
    const pick = this.picks[q];
    const byMe = this.answererIsMeAt(q);
    const heat: Heat = pick === null ? 0 : this.questions[q].heat[pick];
    const pts = pick === null ? 0 : HEAT_POINTS[heat];
    if (pts > 0) {
      if (byMe) this.myScore += pts;
      else this.oppScore += pts;
    }
    this.reveal = { q, pick, heat, pts, byMe, at: nowMs };
    this.history.push({ q, pick, heat, pts, byMe });
    this.revealStart = nowMs;
    this.phase = 'reveal';
    audio.sfx(pick === null ? 'mismatch' : heat >= 2 ? 'match' : 'ding');
    this.cb.hud();
  }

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
    const timeLeftMs =
      this.phase === 'question'
        ? Math.max(0, this.qDeadline - nowMs)
        : this.phase === 'reveal'
          ? Math.max(0, TRUTH_REVEAL_MS - (nowMs - this.revealStart))
          : 0;
    const q = this.questions[this.qIndex];
    const answererIsMe = this.answererIsMeAt(this.qIndex);
    return {
      phase: this.phase,
      countdownLabel,
      qIndex: this.qIndex,
      total: this.questions.length,
      question: q,
      category: TRUTH_CAT_MAP[q.cat],
      answererIsMe,
      answererName: answererIsMe ? 'me' : 'opp',
      myPick: answererIsMe ? this.picks[this.qIndex] : null,
      reveal: this.reveal,
      myScore: this.myScore,
      oppScore: this.oppScore,
      timeLeftMs,
      history: this.history,
      lastReact: this.lastReact,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      result: this.result(),
    };
  }
}

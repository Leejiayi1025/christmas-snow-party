import { QUIZ_QUESTIONS, QUIZ_VERDICTS, type QuizQuestion, type QuizVerdict } from '../../data/content';
import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const QUIZ_MIN_COUNT = 8;
export const QUIZ_MAX_COUNT = 12;
export const QUIZ_ANSWER_MS = 20000;
export const QUIZ_REVEAL_MS = 3000;
export const QUIZ_COUNTDOWN_MS = 3000;

export interface QuizHistoryItem {
  q: number;
  my: number | null;
  opp: number | null;
  match: boolean;
}

export interface QuizReveal {
  q: number;
  my: number | null;
  opp: number | null;
  match: boolean;
  at: number;
}

export interface QuizHudState {
  phase: 'countdown' | 'question' | 'reveal' | 'over';
  countdownLabel: string;
  qIndex: number;
  total: number;
  question: QuizQuestion;
  myPick: number | null;
  oppAnswered: boolean;
  reveal: QuizReveal | null;
  score: number;
  timeLeftMs: number;
  history: QuizHistoryItem[];
  verdict: QuizVerdict;
  overVisible: boolean;
  roundScore: number;
}

export class QuizEngine {
  readonly round: number;
  readonly seed: number;
  readonly questions: QuizQuestion[];
  phase: 'countdown' | 'question' | 'reveal' | 'over' = 'countdown';
  qIndex = 0;
  score = 0;
  countdownStart = 0;
  goAt = 0;
  qDeadline = 0;
  revealStart = 0;
  overAt = 0;
  reveal: QuizReveal | null = null;
  history: QuizHistoryItem[] = [];
  myPicks: Array<number | null>;
  oppPicks: Array<number | null>;
  private lastBeep = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private cb: { hud: () => void };

  clientRef: RoomClient | null = null;

  constructor(round: number, seed: number, client: RoomClient, cb: { hud: () => void }) {
    this.round = round;
    this.seed = seed;
    this.cb = cb;
    this.clientRef = client;
    const rng = mulberry32((seed ^ 0x9e3779b1) >>> 0);
    // 每局从大题库里随机抽 8–12 题，题目顺序和选项顺序都打乱，双方用同一个种子得到完全相同的题面
    const count = QUIZ_MIN_COUNT + Math.floor(rng() * (QUIZ_MAX_COUNT - QUIZ_MIN_COUNT + 1));
    this.questions = shuffled(QUIZ_QUESTIONS, rng)
      .slice(0, count)
      .map((item) => ({
        q: item.q,
        options: shuffled(item.options, rng) as [string, string, string, string],
      }));
    this.myPicks = Array.from({ length: this.questions.length }, () => null);
    this.oppPicks = Array.from({ length: this.questions.length }, () => null);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'quiz') return;
      if (msg.data.r !== this.round) return;
      if (msg.kind === 'ans') this.handleAnswer(msg.data);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.unsub?.();
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.clientRef?.sendGame('quiz', kind, { ...data, r: this.round });
  }

  private handleAnswer(d: Record<string, unknown>): void {
    if (this.phase !== 'question') return;
    const qi = Number(d.qi);
    const pick = Number(d.pick);
    if (qi !== this.qIndex) return;
    if (!Number.isInteger(pick) || pick < 0 || pick > 3) return;
    if (this.oppPicks[qi] === pick) return;
    this.oppPicks[qi] = pick;
    this.cb.hud();
  }

  pick(index: number): void {
    if (this.phase !== 'question') return;
    if (index < 0 || index > 3) return;
    if (this.myPicks[this.qIndex] === index) return;
    this.myPicks[this.qIndex] = index;
    audio.sfx('tap');
    this.send('ans', { qi: this.qIndex, pick: index });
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
      const secLeft = Math.ceil((QUIZ_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= QUIZ_COUNTDOWN_MS) {
        this.phase = 'question';
        this.goAt = nowMs;
        this.qDeadline = nowMs + QUIZ_ANSWER_MS;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'question') {
      const both = this.myPicks[this.qIndex] !== null && this.oppPicks[this.qIndex] !== null;
      if (both || nowMs >= this.qDeadline) this.startReveal(nowMs);
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= QUIZ_REVEAL_MS) {
        if (this.qIndex + 1 >= this.questions.length) {
          this.phase = 'over';
          this.overAt = nowMs + 300;
          this.cb.hud();
        } else {
          this.qIndex += 1;
          this.phase = 'question';
          this.qDeadline = nowMs + QUIZ_ANSWER_MS;
          this.reveal = null;
          audio.sfx('tick');
          this.cb.hud();
        }
      }
    }
  }

  private startReveal(nowMs: number): void {
    const q = this.qIndex;
    const my = this.myPicks[q];
    const opp = this.oppPicks[q];
    const match = my !== null && opp !== null && my === opp;
    if (match) this.score += 1;
    this.reveal = { q, my, opp, match, at: nowMs };
    this.history.push({ q, my, opp, match });
    this.revealStart = nowMs;
    this.phase = 'reveal';
    audio.sfx(match ? 'match' : 'mismatch');
    this.cb.hud();
  }

  verdict(): QuizVerdict {
    const ratio = this.questions.length > 0 ? this.score / this.questions.length : 0;
    return QUIZ_VERDICTS.find((v) => ratio >= v.minRatio) ?? QUIZ_VERDICTS[QUIZ_VERDICTS.length - 1];
  }

  hudState(): QuizHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((QUIZ_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    const timeLeftMs =
      this.phase === 'question' ? Math.max(0, this.qDeadline - nowMs) : this.phase === 'reveal' ? Math.max(0, QUIZ_REVEAL_MS - (nowMs - this.revealStart)) : 0;
    return {
      phase: this.phase,
      countdownLabel,
      qIndex: this.qIndex,
      total: this.questions.length,
      question: this.questions[this.qIndex],
      myPick: this.myPicks[this.qIndex],
      oppAnswered: this.oppPicks[this.qIndex] !== null,
      reveal: this.reveal,
      score: this.score,
      timeLeftMs,
      history: this.history,
      verdict: this.verdict(),
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      roundScore: this.score,
    };
  }
}

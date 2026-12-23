import { QUIZ_QUESTIONS, QUIZ_VERDICTS, type QuizQuestion, type QuizVerdict } from '../../data/content';
import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const QUIZ_TOTAL = 12;
export const QUIZ_ANSWER_MS = 20000;
export const QUIZ_LIGHTNING_MS = 10000;
export const QUIZ_REVEAL_MS = 3200;
export const QUIZ_COUNTDOWN_MS = 3000;
export const QUIZ_COMBO_MIN = 3;

export type QuizKind = 'normal' | 'lightning' | 'double';

export interface QuizRoundQuestion extends QuizQuestion {
  kind: QuizKind;
  answerMs: number;
  /** base points when matched (1 normal / 1 lightning / 2 double) */
  base: number;
}

export interface QuizHistoryItem {
  q: number;
  my: number | null;
  opp: number | null;
  match: boolean;
  gained: number;
  streak: number;
  kind: QuizKind;
}

export interface QuizReveal {
  q: number;
  my: number | null;
  opp: number | null;
  match: boolean;
  at: number;
  gained: number;
  bonus: number;
  streak: number;
  kind: QuizKind;
}

export interface QuizHudState {
  phase: 'countdown' | 'question' | 'reveal' | 'over';
  countdownLabel: string;
  qIndex: number;
  total: number;
  question: QuizRoundQuestion;
  kind: QuizKind;
  answerMs: number;
  myPick: number | null;
  oppAnswered: boolean;
  reveal: QuizReveal | null;
  score: number;
  maxScore: number;
  streak: number;
  bestStreak: number;
  timeLeftMs: number;
  history: QuizHistoryItem[];
  verdict: QuizVerdict;
  overVisible: boolean;
  roundScore: number;
}

export class QuizEngine {
  readonly round: number;
  readonly seed: number;
  readonly questions: QuizRoundQuestion[];
  readonly maxScore: number;
  phase: 'countdown' | 'question' | 'reveal' | 'over' = 'countdown';
  qIndex = 0;
  score = 0;
  streak = 0;
  bestStreak = 0;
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
    // Fixed 12 questions from the big pool; 3 lightning + 3 double questions are placed at random spots
    const kinds: QuizKind[] = Array.from({ length: QUIZ_TOTAL }, () => 'normal');
    const spots = shuffled(
      Array.from({ length: QUIZ_TOTAL }, (_, i) => i),
      rng,
    );
    kinds[spots[0]] = 'lightning';
    kinds[spots[1]] = 'lightning';
    kinds[spots[2]] = 'lightning';
    kinds[spots[3]] = 'double';
    kinds[spots[4]] = 'double';
    kinds[spots[5]] = 'double';
    this.questions = shuffled(QUIZ_QUESTIONS, rng)
      .slice(0, QUIZ_TOTAL)
      .map((item, i) => {
        const kind = kinds[i];
        return {
          q: item.q,
          options: shuffled(item.options, rng) as [string, string, string, string],
          kind,
          answerMs: kind === 'lightning' ? QUIZ_LIGHTNING_MS : QUIZ_ANSWER_MS,
          base: kind === 'double' ? 2 : 1,
        };
      });
    this.maxScore = this.questions.reduce((n, q, i) => n + q.base + (i >= QUIZ_COMBO_MIN - 1 ? 1 : 0), 0);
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

  private currentAnswerMs(): number {
    return this.questions[this.qIndex]?.answerMs ?? QUIZ_ANSWER_MS;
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
        this.qDeadline = nowMs + this.currentAnswerMs();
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
          this.qDeadline = nowMs + this.currentAnswerMs();
          this.reveal = null;
          audio.sfx('tick');
          this.cb.hud();
        }
      }
    }
  }

  private startReveal(nowMs: number): void {
    const q = this.qIndex;
    const info = this.questions[q];
    const my = this.myPicks[q];
    const opp = this.oppPicks[q];
    const match = my !== null && opp !== null && my === opp;
    let gained = 0;
    let bonus = 0;
    if (match) {
      this.streak += 1;
      bonus = this.streak >= QUIZ_COMBO_MIN ? 1 : 0;
      gained = info.base + bonus;
      this.score += gained;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
    } else {
      this.streak = 0;
    }
    this.reveal = { q, my, opp, match, at: nowMs, gained, bonus, streak: this.streak, kind: info.kind };
    this.history.push({ q, my, opp, match, gained, streak: this.streak, kind: info.kind });
    this.revealStart = nowMs;
    this.phase = 'reveal';
    audio.sfx(match ? 'match' : 'mismatch');
    this.cb.hud();
  }

  verdict(): QuizVerdict {
    const ratio = this.maxScore > 0 ? this.score / this.maxScore : 0;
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
    const q = this.questions[this.qIndex];
    return {
      phase: this.phase,
      countdownLabel,
      qIndex: this.qIndex,
      total: this.questions.length,
      question: q,
      kind: q.kind,
      answerMs: q.answerMs,
      myPick: this.myPicks[this.qIndex],
      oppAnswered: this.oppPicks[this.qIndex] !== null,
      reveal: this.reveal,
      score: this.score,
      maxScore: this.maxScore,
      streak: this.streak,
      bestStreak: this.bestStreak,
      timeLeftMs,
      history: this.history,
      verdict: this.verdict(),
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      roundScore: this.score,
    };
  }
}

import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';
import { RaceEngine, type RaceBaseHud, type RaceCallbacks } from '../race/RaceEngine';

export const MATH_LEVELS = 3;
export const MATH_PER_LEVEL = 4;
export const MATH_WRONG_PENALTY_MS = 2000;

export interface MathProblem {
  text: string;
  ans: number;
  opts: number[];
  correct: number;
}

function buildProblem(level: number, rng: () => number): { text: string; ans: number } {
  const pick = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  if (level === 0) {
    if (rng() < 0.5) {
      const a = pick(14, 68);
      const b = pick(6, 98 - a);
      return { text: `${a} + ${b}`, ans: a + b };
    }
    const a = pick(30, 98);
    const b = pick(6, a - 4);
    return { text: `${a} − ${b}`, ans: a - b };
  }
  if (level === 1) {
    if (rng() < 0.5) {
      const a = pick(3, 9);
      const b = pick(3, 9);
      return { text: `${a} × ${b}`, ans: a * b };
    }
    const b = pick(3, 9);
    const q = pick(3, 9);
    return { text: `${b * q} ÷ ${b}`, ans: q };
  }
  const kind = pick(0, 2);
  if (kind === 0) {
    const a = pick(3, 12);
    const b = pick(3, 12);
    const c = pick(2, 6);
    return { text: `(${a} + ${b}) × ${c}`, ans: (a + b) * c };
  }
  if (kind === 1) {
    const a = pick(3, 9);
    const b = pick(3, 9);
    const c = pick(5, 30);
    return { text: `${a} × ${b} + ${c}`, ans: a * b + c };
  }
  const a = pick(4, 9);
  const b = pick(4, 9);
  const c = pick(4, 9);
  return { text: `${a} + ${b} × ${c}`, ans: a + b * c };
}

function buildOptions(ans: number, rng: () => number): { opts: number[]; correct: number } {
  const pool: number[] = [];
  const deltas = [1, -1, 2, -2, 3, -3, 5, -5, 10, -10, 4, -4, 9, -9, 6, -6];
  for (const d of deltas) {
    const v = ans + d;
    if (v >= 0 && v !== ans && !pool.includes(v)) pool.push(v);
  }
  const extra = shuffled(pool, rng).slice(0, 3);
  while (extra.length < 3) {
    const v = Math.max(0, ans + Math.floor(rng() * 21) - 10);
    if (v !== ans && !extra.includes(v)) extra.push(v);
  }
  const tagged = [{ v: ans, ok: true }, ...extra.map((v) => ({ v, ok: false }))];
  const mixed = shuffled(tagged, rng);
  return { opts: mixed.map((m) => m.v), correct: mixed.findIndex((m) => m.ok) };
}

export interface MathHud extends RaceBaseHud {
  problem: MathProblem;
  problems: MathProblem[];
  qi: number;
  qTotal: number;
  wrong: number[];
  correctCount: number;
  flashRev: number;
  flashText: string;
  flashOk: boolean;
}

/** Shared question-flow base for quick-fire 4-option quiz games (math / riddle). */
abstract class QuickAnswerEngine extends RaceEngine {
  qi = 0;
  wrong: number[] = [];
  correctCount = 0;
  score = 0;
  flashRev = 0;
  flashText = '';
  flashOk = true;

  protected resetFlow(): void {
    this.qi = 0;
    this.wrong = [];
    this.correctCount = 0;
    this.score = 0;
    this.flashRev = 0;
    this.flashText = '';
    this.flashOk = true;
  }

  protected canAnswer(): boolean {
    return this.phase === 'play' && !this.myFin && this.now() < this.playDeadline;
  }

  protected correctIndex(): number {
    return -1;
  }

  protected afterCorrect(): void {}

  protected wrongPenaltyMs(): number {
    return 2000;
  }

  protected wrongMessage(): string {
    return '答错啦，加时！';
  }

  answer(index: number): void {
    if (!this.canAnswer()) return;
    if (this.wrong.includes(index)) return;
    if (index === this.correctIndex()) {
      const first = this.wrong.length === 0;
      const gain = first ? 10 : 5;
      this.score += gain;
      this.correctCount += 1;
      this.flashOk = true;
      this.flashText = first ? `答对啦！+${gain} 分` : `答对啦！+${gain} 分（有加时）`;
      this.flashRev += 1;
      audio.sfx('match');
      this.wrong = [];
      this.qi += 1;
      this.afterCorrect();
      if (this.qi >= this.questionCount()) {
        this.finishLevel(this.score, { detail: this.finishDetail() });
        return;
      }
      this.refreshHud();
      return;
    }
    this.wrong.push(index);
    this.flashOk = false;
    this.flashText = this.wrongMessage();
    this.flashRev += 1;
    audio.sfx('mismatch');
    this.penalize(this.wrongPenaltyMs());
  }

  protected abstract questionCount(): number;
  protected abstract finishDetail(): string;
}

export class MathEngine extends QuickAnswerEngine {
  problems: MathProblem[] = [];

  constructor(round: number, seed: number, client: RoomClient, cb: RaceCallbacks) {
    super('math', round, seed, client, cb, {
      levels: MATH_LEVELS,
      introMs: 1800,
      revealMs: 2500,
      levelMs: () => 40000,
      title: (lv) => `第 ${lv + 1} 关 · ${['加减法热身', '乘除法挑战', '混合运算决战'][lv]}`,
      hint: (lv) => (lv === 0 ? '4 道加减法，点出正确答案，答错会加时 2 秒！' : lv === 1 ? '乘除法来啦，先算乘除再点选项～' : '最后一关：混合运算，注意先乘除后加减！'),
    });
  }

  protected prepareLevel(level: number): void {
    const rng = mulberry32((this.seed ^ (0x6d617468 + level * 0x9e3779b9)) >>> 0);
    this.problems = Array.from({ length: MATH_PER_LEVEL }, () => {
      const { text, ans } = buildProblem(level, rng);
      const { opts, correct } = buildOptions(ans, rng);
      return { text, ans, opts, correct };
    });
    this.resetFlow();
  }

  protected correctIndex(): number {
    return this.problems[this.qi]?.correct ?? -1;
  }

  protected questionCount(): number {
    return this.problems.length;
  }

  protected finishDetail(): string {
    return `${this.correctCount}/${this.problems.length} 题 · ${this.score} 分`;
  }

  protected wrongPenaltyMs(): number {
    return MATH_WRONG_PENALTY_MS;
  }

  protected wrongMessage(): string {
    return '答错啦，加时 2 秒！';
  }

  protected onDeadline(nowMs: number): void {
    if (!this.myFin) {
      this.finishLevel(this.score, { ms: nowMs - this.playStart, detail: `${this.correctCount}/${this.problems.length} 题` });
    }
  }

  hudState(): MathHud {
    const base = this.baseHud();
    const idx = Math.min(this.qi, this.problems.length - 1);
    return {
      ...base,
      problem: this.problems[idx],
      problems: this.problems,
      qi: this.qi,
      qTotal: this.problems.length,
      wrong: this.wrong.slice(),
      correctCount: this.correctCount,
      flashRev: this.flashRev,
      flashText: this.flashText,
      flashOk: this.flashOk,
    };
  }
}

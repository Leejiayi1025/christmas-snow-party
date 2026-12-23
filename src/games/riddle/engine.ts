import { RIDDLE_LEVELS } from '../../data/riddle';
import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';
import { RaceEngine, type RaceBaseHud, type RaceCallbacks } from '../race/RaceEngine';

export const RIDDLE_LEVELS_COUNT = RIDDLE_LEVELS.length;
export const RIDDLE_PER_LEVEL = 5;
export const RIDDLE_WRONG_PENALTY_MS = 1500;

export interface RiddleQuestion {
  prompt: string;
  opts: string[];
  correct: number;
  ex: string;
}

export interface RiddleHudData {
  question: RiddleQuestion;
  qi: number;
  qTotal: number;
  wrong: number[];
  correctCount: number;
  flashRev: number;
  flashText: string;
  flashOk: boolean;
  emojiMode: boolean;
}

export interface RiddleHud extends RaceBaseHud, RiddleHudData {}

function isEmojiOnly(s: string): boolean {
  // prompts like "🎄" or "🍫☕" contain no CJK and no letters
  return !/[\u4e00-\u9fffA-Za-z0-9]/.test(s);
}

export class RiddleEngine extends RaceEngine {
  questions: RiddleQuestion[] = [];
  qi = 0;
  wrong: number[] = [];
  correctCount = 0;
  score = 0;
  flashRev = 0;
  flashText = '';
  flashOk = true;

  constructor(round: number, seed: number, client: RoomClient, cb: RaceCallbacks) {
    super('riddle', round, seed, client, cb, {
      levels: RIDDLE_LEVELS_COUNT,
      introMs: 2000,
      revealMs: 2500,
      levelMs: () => 52000,
      title: (lv) => RIDDLE_LEVELS[lv].title,
      hint: (lv) => RIDDLE_LEVELS[lv].hint,
    });
  }

  protected prepareLevel(level: number): void {
    const rng = mulberry32((this.seed ^ (0x72add1e + level * 0x9e3779b9)) >>> 0);
    const bank = RIDDLE_LEVELS[level].items;
    this.questions = shuffled(bank, rng)
      .slice(0, Math.min(RIDDLE_PER_LEVEL, bank.length))
      .map((item) => {
        const tagged = item.opts.map((text, i) => ({ text, ok: i === item.a }));
        const mixed = shuffled(tagged, rng);
        return {
          prompt: item.q,
          opts: mixed.map((m) => m.text),
          correct: mixed.findIndex((m) => m.ok),
          ex: item.ex,
        };
      });
    this.qi = 0;
    this.wrong = [];
    this.correctCount = 0;
    this.score = 0;
    this.flashRev = 0;
    this.flashText = '';
    this.flashOk = true;
  }

  answer(index: number): void {
    if (this.phase !== 'play' || this.myFin) return;
    const nowMs = this.now();
    if (nowMs >= this.playDeadline) return;
    if (this.wrong.includes(index)) return;
    const q = this.questions[this.qi];
    if (!q) return;
    if (index === q.correct) {
      const first = this.wrong.length === 0;
      const gain = first ? 10 : 6;
      this.score += gain;
      this.correctCount += 1;
      this.flashOk = true;
      this.flashText = `${first ? '答对啦！+10 分' : '答对啦！+6 分'} ${q.ex}`;
      this.flashRev += 1;
      audio.sfx('match');
      this.wrong = [];
      this.qi += 1;
      if (this.qi >= this.questions.length) {
        this.finishLevel(this.score, { detail: `${this.correctCount}/${this.questions.length} 题 · ${this.score} 分` });
        return;
      }
      this.refreshHud();
      return;
    }
    this.wrong.push(index);
    this.flashOk = false;
    this.flashText = '答错啦，加时 1.5 秒，再想想～';
    this.flashRev += 1;
    audio.sfx('mismatch');
    this.penalize(RIDDLE_WRONG_PENALTY_MS);
  }

  protected onDeadline(nowMs: number): void {
    if (!this.myFin) {
      this.finishLevel(this.score, { ms: nowMs - this.playStart, detail: `${this.correctCount}/${this.questions.length} 题` });
    }
  }

  hudState(): RiddleHud {
    const base = this.baseHud();
    const idx = Math.min(this.qi, this.questions.length - 1);
    const q = this.questions[idx] ?? { prompt: '', opts: ['', '', '', ''], correct: 0, ex: '' };
    return {
      ...base,
      question: q,
      qi: this.qi,
      qTotal: this.questions.length,
      wrong: this.wrong.slice(),
      correctCount: this.correctCount,
      flashRev: this.flashRev,
      flashText: this.flashText,
      flashOk: this.flashOk,
      emojiMode: isEmojiOnly(q.prompt),
    };
  }
}

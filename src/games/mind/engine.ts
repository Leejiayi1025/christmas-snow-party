import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';
import { RaceEngine, type RaceBaseHud, type RaceCallbacks } from '../race/RaceEngine';

export const MIND_LEVELS = 5;
/** grid size per level: 3×3 → 3×3 → 4×4 → 4×4 → 5×5 */
export const MIND_SIZES = [3, 3, 4, 4, 5];
export const MIND_LIT = [3, 4, 5, 6, 7];
export const MIND_WRONG_PENALTY_MS = 1500;

export function mindShowMs(lv: number): number {
  return 2300 - lv * 100;
}
export function mindRecallMs(lv: number): number {
  return 6000 + lv * 700;
}

export interface MindHud extends RaceBaseHud {
  size: number;
  /** indices of lit cells (row-major) */
  lit: number[];
  picked: number[];
  wrongCount: number;
  wrongRev: number;
  showing: boolean;
  showLeftMs: number;
  recallLeftMs: number;
  levelScore: number;
}

export class MindEngine extends RaceEngine {
  size = 3;
  pattern: number[] = [];
  picked: number[] = [];
  wrongCount = 0;
  wrongRev = 0;
  showMs = 2300;
  private goAnnounced = false;

  constructor(round: number, seed: number, client: RoomClient, cb: RaceCallbacks) {
    super('mind', round, seed, client, cb, {
      levels: MIND_LEVELS,
      introMs: 1900,
      revealMs: 2500,
      levelMs: (lv) => mindShowMs(lv) + mindRecallMs(lv),
      title: (lv) => `第 ${lv + 1} 关 · ${MIND_SIZES[lv]}×${MIND_SIZES[lv]} 雪花矩阵`,
      hint: (lv) => (lv === 0 ? '先记住亮起的雪花位置，熄灭后凭记忆全部点出来！' : lv >= 3 ? '格子变多了，点错会加时 1.5 秒，看准再点～' : '亮灯时间会越来越短，集中注意力！'),
    });
  }

  protected prepareLevel(level: number): void {
    const size = MIND_SIZES[level];
    const count = Math.min(MIND_LIT[level], size * size - 2);
    const rng = mulberry32((this.seed ^ (0x51f15e + level * 0x9e3779b9)) >>> 0);
    this.size = size;
    this.pattern = shuffled(
      Array.from({ length: size * size }, (_, i) => i),
      rng,
    ).slice(0, count);
    this.picked = [];
    this.wrongCount = 0;
    this.wrongRev = 0;
    this.showMs = mindShowMs(level);
    this.goAnnounced = false;
  }

  private goAt(): number {
    return this.playStart + this.showMs;
  }

  step(rawDt: number, nowMs = this.now()): void {
    super.step(rawDt, nowMs);
    if (this.phase === 'play' && !this.goAnnounced && nowMs >= this.goAt()) {
      this.goAnnounced = true;
      audio.sfx('go');
      this.refreshHud();
    }
  }

  pick(index: number): void {
    if (this.phase !== 'play' || this.myFin) return;
    const nowMs = this.now();
    if (nowMs < this.goAt() || nowMs >= this.playDeadline) return;
    if (index < 0 || index >= this.size * this.size) return;
    if (this.picked.includes(index)) return;
    if (this.pattern.includes(index)) {
      this.picked.push(index);
      audio.sfx('pickup');
      if (this.picked.length === this.pattern.length) {
        const score = Math.max(10, 100 - this.wrongCount * 15);
        this.finishLevel(score, { detail: `${this.size}×${this.size} 全对` });
        return;
      }
      this.refreshHud();
    } else {
      this.wrongCount += 1;
      this.wrongRev += 1;
      audio.sfx('mismatch');
      this.penalize(MIND_WRONG_PENALTY_MS);
    }
  }

  protected onDeadline(nowMs: number): void {
    if (!this.myFin) {
      this.finishLevel(Math.max(0, this.picked.length * 10), {
        ms: nowMs - this.playStart,
        detail: `${this.picked.length}/${this.pattern.length}`,
      });
    }
  }

  hudState(): MindHud {
    const nowMs = this.now();
    const base = this.baseHud(nowMs);
    const goAt = this.goAt();
    const showing = this.phase === 'play' && nowMs < goAt;
    const canPlay = this.phase === 'play' && !this.myFin && nowMs >= goAt && nowMs < this.playDeadline;
    return {
      ...base,
      canPlay,
      size: this.size,
      lit: this.pattern.slice(),
      picked: this.picked.slice(),
      wrongCount: this.wrongCount,
      wrongRev: this.wrongRev,
      showing,
      showLeftMs: this.phase === 'play' && nowMs < goAt ? goAt - nowMs : 0,
      recallLeftMs: this.phase === 'play' ? Math.max(0, this.playDeadline - Math.max(nowMs, goAt)) : 0,
      levelScore: Math.max(10, 100 - this.wrongCount * 15),
    };
  }
}

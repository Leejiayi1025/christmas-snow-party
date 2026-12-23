import { mulberry32 } from '../../lib/prng';
import type { RoomClient } from '../../net/room';
import { RaceEngine, type RaceBaseHud, type RaceCallbacks } from '../race/RaceEngine';

export const FLING_LEVELS = 3;
export const FLING_SHOTS = 3;

export interface FlingParams {
  /** distance of the target centre from the slingshot (world units, 0..100) */
  targetDist: number;
  /** radius of the outer ring */
  targetR: number;
  /** horizontal sway amplitude of the target (world units) */
  amp: number;
  /** sway angular speed (rad/s) */
  speed: number;
  phase: number;
  /** sideways wind acceleration amplitude (units/s²) */
  wind: number;
}

export interface FlingHud extends RaceBaseHud {
  params: FlingParams;
  partial: number;
  shotsLeft: number;
}

export const FLING_TITLES = ['第 1 关 · 初雪靶场', '第 2 关 · 移动雪靶', '第 3 关 · 极地侧风'];
export const FLING_HINTS = [
  '在画面上向后拉弓，松手发射雪球！每关 3 发，按环数计分。',
  '靶子会左右移动，提前量算准一点，瞄准靶心拿 10 环！',
  '决胜关：靶子更快，还会刮起来回变化的侧风，看箭头判断风向！',
];

export class FlingEngine extends RaceEngine {
  params: FlingParams = { targetDist: 58, targetR: 10, amp: 0, speed: 0, phase: 0, wind: 0 };
  partial = 0;
  shotsLeft = FLING_SHOTS;

  constructor(round: number, seed: number, client: RoomClient, cb: RaceCallbacks) {
    super('fling', round, seed, client, cb, {
      levels: FLING_LEVELS,
      introMs: 2300,
      revealMs: 2700,
      levelMs: () => 40000,
      title: (lv) => FLING_TITLES[lv],
      hint: (lv) => FLING_HINTS[lv],
    });
  }

  protected prepareLevel(level: number): void {
    const rng = mulberry32((this.seed ^ (0x4f1bbcdc + level * 0x9e3779b9)) >>> 0);
    if (level === 0) {
      this.params = { targetDist: 58, targetR: 10, amp: 0, speed: 0, phase: 0, wind: 0 };
    } else if (level === 1) {
      this.params = { targetDist: 66, targetR: 9.2, amp: 10, speed: 1.05 + rng() * 0.35, phase: rng() * 6.283, wind: 0 };
    } else {
      this.params = {
        targetDist: 70,
        targetR: 8.8,
        amp: 11,
        speed: 1.25 + rng() * 0.4,
        phase: rng() * 6.283,
        wind: 20 + rng() * 8,
      };
    }
    this.partial = 0;
    this.shotsLeft = FLING_SHOTS;
  }

  /** Called by the view after each shot so a timeout can still settle a partial score. */
  noteShot(ring: number): void {
    if (this.phase !== 'play' || this.myFin) return;
    this.partial += Math.max(0, ring);
    this.shotsLeft = Math.max(0, this.shotsLeft - 1);
    this.refreshHud();
  }

  protected onDeadline(nowMs: number): void {
    if (!this.myFin) {
      this.finishLevel(this.partial, { ms: nowMs - this.playStart, detail: `${this.partial} 环` });
    }
  }

  hudState(): FlingHud {
    return {
      ...this.baseHud(),
      params: { ...this.params },
      partial: this.partial,
      shotsLeft: this.shotsLeft,
    };
  }
}

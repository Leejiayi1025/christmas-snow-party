import { audio } from '../../lib/audio';
import { mulberry32 } from '../../lib/prng';
import type { RoomClient } from '../../net/room';
import { RaceEngine, type RaceBaseHud, type RaceCallbacks } from '../race/RaceEngine';

export const REFLEX_LEVELS = 5;
export const REFLEX_MIN_WAIT_MS = 1300;
export const REFLEX_WAIT_RANGE_MS = 2700;

export interface ReflexHud extends RaceBaseHud {
  waitMs: number;
  /** true once the aurora turned green and tapping counts */
  go: boolean;
  /** how long until green (0 once green) */
  waitLeftMs: number;
  /** after I tapped: my reaction ms (999999 = false start) */
  myFinDetail: string;
  oppFinDetail: string;
}

export class ReflexEngine extends RaceEngine {
  waitMs = 2000;
  private goAnnounced = false;

  constructor(round: number, seed: number, client: RoomClient, cb: RaceCallbacks) {
    super('reflex', round, seed, client, cb, {
      levels: REFLEX_LEVELS,
      countdownMs: 3000,
      introMs: 1300,
      revealMs: 2200,
      levelMs: () => REFLEX_WAIT_RANGE_MS + REFLEX_MIN_WAIT_MS + 4500,
      title: (lv) => `第 ${lv + 1} / ${REFLEX_LEVELS} 回合 · 极光反应`,
      hint: (lv) =>
        lv === 0
          ? '极光变绿的一瞬间立刻点下去！抢跑直接判负。'
          : lv === 1
            ? '每回合等待时间都不一样，别被节奏骗了～'
            : lv === 2
              ? '手别抖，眼睛盯紧极光颜色！'
              : lv === 3
                ? '已经过半！谁先抢到绿色谁就赢下这一回合。'
                : '决胜回合，屏住呼吸，等绿！',
    });
  }

  protected prepareLevel(level: number): void {
    const rng = mulberry32((this.seed ^ (0x2f6e2b1 + level * 0x85ebca6b)) >>> 0);
    this.waitMs = REFLEX_MIN_WAIT_MS + Math.floor(rng() * REFLEX_WAIT_RANGE_MS);
    this.goAnnounced = false;
  }

  private goAt(): number {
    return this.playStart + this.waitMs;
  }

  step(rawDt: number, nowMs = this.now()): void {
    super.step(rawDt, nowMs);
    if (this.phase === 'play' && !this.goAnnounced && nowMs >= this.goAt()) {
      this.goAnnounced = true;
      audio.sfx('go');
      this.refreshHud();
    }
  }

  tap(nowMs = this.now()): void {
    if (this.phase !== 'play' || this.myFin) return;
    if (nowMs >= this.playDeadline) return;
    if (nowMs < this.goAt()) {
      audio.sfx('mismatch');
      this.finishLevel(0, { ms: 999999, detail: '抢跑' });
      return;
    }
    const react = Math.max(0, Math.round(nowMs - this.goAt()));
    audio.sfx('pickup');
    this.finishLevel(1, { ms: react, detail: `${react}ms` });
  }

  protected onDeadline(nowMs: number): void {
    if (!this.myFin) this.finishLevel(0, { ms: nowMs - this.playStart, detail: '超时' });
  }

  hudState(): ReflexHud {
    const nowMs = this.now();
    const base = this.baseHud(nowMs);
    const goAt = this.goAt();
    const inPlay = this.phase === 'play';
    return {
      ...base,
      waitMs: this.waitMs,
      go: inPlay && nowMs >= goAt,
      waitLeftMs: inPlay ? Math.max(0, goAt - nowMs) : 0,
      myFinDetail: this.myFin?.detail ?? '',
      oppFinDetail: this.oppFin?.detail ?? '',
    };
  }
}

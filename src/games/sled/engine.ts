import { audio } from '../../lib/audio';
import { clamp, damp, lerp, mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const LANE_X = [-1.75, 0, 1.75] as const;
export const TRACK_HALF = 2.75;
export const ROW_SPACING = 7;
export const TOTAL_DIST = 480;
export const BASE_SPEED = 20;
export const BOOST_MUL = 1.17;
export const BOOST_MS = 950;
export const CRASH_FLOOR = 0.26;
export const CRASH_RECOVER_MS = 1150;
export const CRASH_INVULN_MS = 760;
export const RACE_LIMIT_MS = 42000;
export const COUNTDOWN_MS = 3000;
export const VISIBLE_AHEAD = 78;
const PROG_INTERVAL_MS = 110;
const FIN_GRACE_MS = 3200;

export type ObstacleType = 'tree' | 'snowman';

export interface SledRow {
  d: number;
  obstacles: Array<{ lane: number; type: ObstacleType }>;
  gift: { lane: number } | null;
}

export function buildRows(seed: number): SledRow[] {
  const rng = mulberry32((seed ^ 0x5e1d3a7) >>> 0);
  const rows: SledRow[] = [];
  let prevFree = [0, 1, 2];
  const count = Math.floor((TOTAL_DIST - 14) / ROW_SPACING);
  for (let i = 0; i < count; i += 1) {
    const d = 20 + i * ROW_SPACING;
    let blocked: number[] = [];
    let free = [0, 1, 2];
    const r = rng();
    const canBlock = d > 42;
    if (canBlock && r >= 0.34) {
      if (r < 0.76) {
        const bl = Math.floor(rng() * 3);
        blocked = [bl];
        free = [0, 1, 2].filter((l) => l !== bl);
      } else if (d > 70) {
        const cands = [0, 1, 2].filter((l) => prevFree.includes(l));
        const keep = cands[Math.floor(rng() * cands.length)];
        blocked = [0, 1, 2].filter((l) => l !== keep);
        free = [keep];
      }
    }
    const obstacles = blocked.map((lane) => ({ lane, type: (rng() < 0.56 ? 'tree' : 'snowman') as ObstacleType }));
    let gift: { lane: number } | null = null;
    const giftRoll = rng();
    if (d > 24 && free.length > 0 && (i < 3 || giftRoll < 0.46)) {
      const pool = shuffled(free, rng);
      gift = { lane: pool[0] };
    }
    rows.push({ d, obstacles, gift });
    prevFree = free;
  }
  return rows;
}

export interface SledResult {
  winner: 'me' | 'opp' | 'draw';
  reason: 'finish' | 'time';
}

export interface SledHudState {
  phase: 'countdown' | 'racing' | 'over';
  countdownLabel: string;
  timeText: string;
  meDist: number;
  oppDist: number;
  meProgress: number;
  oppProgress: number;
  meFinished: boolean;
  oppFinished: boolean;
  gifts: number;
  speedKmh: number;
  crashing: boolean;
  boosting: boolean;
  result: SledResult | null;
  overVisible: boolean;
  elapsedText: string;
  myTimeText: string;
  oppTimeText: string;
  toast: { id: number; text: string } | null;
}

interface Callbacks {
  hud: () => void;
}

const MOVE_KEYS_LEFT = ['ArrowLeft', 'KeyA'];
const MOVE_KEYS_RIGHT = ['ArrowRight', 'KeyD'];

export function sledMoveDir(code: string): -1 | 0 | 1 {
  if (MOVE_KEYS_LEFT.includes(code)) return -1;
  if (MOVE_KEYS_RIGHT.includes(code)) return 1;
  return 0;
}

export class SledEngine {
  readonly round: number;
  readonly seed: number;
  readonly meId: string;
  readonly oppId: string;
  readonly rows: SledRow[];
  phase: 'countdown' | 'racing' | 'over' = 'countdown';
  countdownStart = 0;
  goAt = 0;
  elapsedMs = 0;
  distance = 0;
  lane = 1;
  vizX = 0;
  gifts = 0;
  crashes = 0;
  crashAt = 0;
  boostUntil = 0;
  invulnUntil = 0;
  laneChangedAt = 0;
  finishedMs: number | null = null;
  selfFinSent = false;
  selfFinAt = 0;
  selfFinalD = 0;
  oppDist = 0;
  oppLane = 1;
  oppFinishedMs: number | null = null;
  oppFin = false;
  oppFinAt = 0;
  oppFinalD = 0;
  result: SledResult | null = null;
  overAt = 0;
  shake = 0;
  toast: { id: number; text: string } | null = null;
  fxQueue: Array<{ kind: 'crash' | 'gift' | 'boost' | 'finish'; x: number; lane: number; d: number }> = [];

  private lastBeep = -1;
  private lastProgSent = 0;
  private lastHudSec = -1;
  private toastSeq = 0;
  private toastTimer = 0;
  private unsub: (() => void) | null = null;
  private client: RoomClient;
  private cb: Callbacks;
  private disposed = false;

  constructor(round: number, seed: number, meId: string, oppId: string, client: RoomClient, cb: Callbacks) {
    this.round = round;
    this.seed = seed;
    this.meId = meId;
    this.oppId = oppId;
    this.client = client;
    this.cb = cb;
    this.rows = buildRows(seed);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'sled') return;
      if (msg.data.r !== this.round) return;
      if (msg.from !== this.oppId) return;
      this.handleMessage(msg.kind, msg.data);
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
    this.client.sendGame('sled', kind, { ...data, r: this.round });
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
    }, 1200);
    this.cb.hud();
  }

  steer(dir: -1 | 1): void {
    if (this.phase !== 'racing' || this.selfFinSent) return;
    const next = clamp(this.lane + dir, 0, 2);
    if (next === this.lane) return;
    this.lane = next;
    this.laneChangedAt = this.now();
    audio.sfx('slide');
  }

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, rawDt);
    if (this.phase === 'countdown') {
      if (this.countdownStart === 0) {
        this.countdownStart = nowMs;
        this.cb.hud();
      }
      const elapsed = nowMs - this.countdownStart;
      const secLeft = Math.ceil((COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= COUNTDOWN_MS) {
        this.phase = 'racing';
        this.goAt = nowMs;
        this.lastProgSent = 0;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase !== 'racing') return;

    this.elapsedMs = nowMs - this.goAt;
    const sec = Math.floor(this.elapsedMs / 1000);
    if (sec !== this.lastHudSec) {
      this.lastHudSec = sec;
      this.cb.hud();
    }

    // ── movement
    const crashing = nowMs < this.crashAt + CRASH_RECOVER_MS;
    const recovery = crashing ? clamp((nowMs - this.crashAt) / CRASH_RECOVER_MS, 0, 1) : 1;
    const crashMul = crashing ? lerp(CRASH_FLOOR, 1, recovery * recovery) : 1;
    const boosting = nowMs < this.boostUntil;
    const mul = crashMul * (boosting ? BOOST_MUL : 1);
    const prevD = this.distance;
    if (!this.selfFinSent) {
      this.distance = Math.min(TOTAL_DIST, this.distance + BASE_SPEED * mul * dt);
    }
    this.vizX = damp(this.vizX, LANE_X[this.lane], 15, dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);

    // ── rows crossed this frame
    if (!this.selfFinSent && this.distance > prevD) {
      for (const row of this.rows) {
        if (row.d <= prevD - 0.1) continue;
        if (row.d > this.distance + 0.35) break;
        for (const ob of row.obstacles) {
          if (ob.lane === this.lane && Math.abs(this.vizX - LANE_X[ob.lane]) < 0.78 && nowMs >= this.invulnUntil) {
            this.crash(ob.type, nowMs);
            break;
          }
        }
        if (row.gift && row.gift.lane === this.lane && Math.abs(this.vizX - LANE_X[row.gift.lane]) < 0.82) {
          this.collectGift(row.gift.lane, nowMs);
        }
      }
    }

    // ── finish / timeout
    if (!this.selfFinSent) {
      if (this.distance >= TOTAL_DIST) {
        this.finishedMs = this.elapsedMs;
        this.selfFinSent = true;
        this.selfFinAt = nowMs;
        this.selfFinalD = TOTAL_DIST;
        this.send('fin', { ms: Math.round(this.finishedMs), d: TOTAL_DIST, g: this.gifts });
        this.fxQueue.push({ kind: 'finish', x: this.vizX, lane: this.lane, d: this.distance });
        audio.sfx('win');
        this.cb.hud();
      } else if (this.elapsedMs >= RACE_LIMIT_MS) {
        this.finishedMs = null;
        this.selfFinSent = true;
        this.selfFinAt = nowMs;
        this.selfFinalD = this.distance;
        this.send('fin', { ms: -1, d: Math.round(this.distance * 10) / 10, g: this.gifts });
        this.cb.hud();
      }
    }

    // ── progress broadcast
    if (nowMs - this.lastProgSent >= PROG_INTERVAL_MS) {
      this.lastProgSent = nowMs;
      this.send('prog', {
        d: Math.round(this.distance * 10) / 10,
        ln: this.lane,
        fin: this.selfFinSent ? 1 : 0,
      });
    }

    this.tryDecide(nowMs);
  }

  private crash(type: ObstacleType, nowMs: number): void {
    this.crashes += 1;
    this.crashAt = nowMs;
    this.invulnUntil = nowMs + CRASH_INVULN_MS;
    this.shake = 1;
    this.fxQueue.push({ kind: 'crash', x: this.vizX, lane: this.lane, d: this.distance });
    audio.sfx('crash');
    this.setToast(type === 'tree' ? '撞到松树啦！减速中…' : '撞到雪人啦！减速中…');
  }

  private collectGift(lane: number, nowMs: number): void {
    this.gifts += 1;
    this.boostUntil = nowMs + BOOST_MS;
    this.fxQueue.push({ kind: 'gift', x: LANE_X[lane], lane, d: this.distance });
    audio.sfx('pickup');
    this.setToast('吃到礼物！加速一小段');
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    const nowMs = this.now();
    if (kind === 'prog') {
      const dist = Number(d.d);
      if (Number.isFinite(dist)) {
        // never let a finished local distance move backwards
        this.oppDist = clamp(dist, this.oppDist, TOTAL_DIST);
        this.oppLane = clamp(Number(d.ln) || 0, 0, 2);
      }
      return;
    }
    if (kind === 'fin') {
      if (this.oppFin) return;
      const ms = Number(d.ms);
      const dist = Number(d.d);
      this.oppFinishedMs = Number.isFinite(ms) && ms >= 0 ? ms : null;
      this.oppFinalD = Number.isFinite(dist) ? clamp(dist, 0, TOTAL_DIST) : 0;
      this.oppDist = Math.max(this.oppDist, this.oppFinalD);
      this.oppFin = true;
      this.oppFinAt = nowMs;
      if (this.oppFinishedMs !== null) audio.sfx('tick');
      this.tryDecide(nowMs);
    }
  }

  private tryDecide(nowMs: number): void {
    if (this.phase !== 'racing' || !this.selfFinSent) return;
    if (!this.oppFin && nowMs - this.selfFinAt < FIN_GRACE_MS) return;
    const myMs = this.finishedMs;
    const oppMs = this.oppFin ? this.oppFinishedMs : null;
    let winner: SledResult['winner'];
    if (myMs !== null && oppMs !== null) {
      winner = myMs < oppMs ? 'me' : myMs > oppMs ? 'opp' : 'draw';
    } else if (myMs !== null) {
      winner = 'me';
    } else if (oppMs !== null) {
      winner = 'opp';
    } else {
      const myD = this.selfFinalD;
      const oppD = this.oppFin ? this.oppFinalD : 0;
      winner = myD > oppD + 0.5 ? 'me' : myD < oppD - 0.5 ? 'opp' : 'draw';
    }
    this.phase = 'over';
    this.result = { winner, reason: myMs !== null && oppMs !== null ? 'finish' : myMs === null && oppMs === null ? 'time' : 'finish' };
    this.overAt = nowMs + 900;
    this.cb.hud();
  }

  hudState(): SledHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    } else if (this.phase === 'racing' && this.elapsedMs < 780) {
      countdownLabel = 'GO!';
    }
    const tsec = Math.floor(this.elapsedMs / 1000);
    const timeText = `${String(Math.floor(tsec / 60)).padStart(2, '0')}:${String(tsec % 60).padStart(2, '0')}`;
    const crashing = this.phase === 'racing' && nowMs < this.crashAt + CRASH_RECOVER_MS * 0.6;
    const boosting = this.phase === 'racing' && nowMs < this.boostUntil;
    const fm = (ms: number | null | undefined) => (typeof ms === 'number' && ms >= 0 ? `${(ms / 1000).toFixed(2)} 秒` : ms === null ? '未完成' : '—');
    return {
      phase: this.phase,
      countdownLabel,
      timeText,
      meDist: this.distance,
      oppDist: this.oppDist,
      meProgress: clamp(this.distance / TOTAL_DIST, 0, 1),
      oppProgress: clamp(this.oppDist / TOTAL_DIST, 0, 1),
      meFinished: this.finishedMs !== null,
      oppFinished: this.oppFin && this.oppFinishedMs !== null,
      gifts: this.gifts,
      speedKmh: Math.round(BASE_SPEED * 3.6 * (crashing ? 0.55 : boosting ? BOOST_MUL : 1)),
      crashing,
      boosting,
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      elapsedText: `${tsec} 秒`,
      myTimeText: fm(this.finishedMs),
      oppTimeText: this.oppFin ? fm(this.oppFinishedMs) : '—',
      toast: this.toast,
    };
  }
}

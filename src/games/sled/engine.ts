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
export const GOLD_BOOST_MUL = 1.26;
export const GOLD_BOOST_MS = 1750;
export const ICE_MUL = 0.7;
export const ICE_MS = 1050;
export const CRASH_FLOOR = 0.26;
export const CRASH_RECOVER_MS = 1150;
export const CRASH_INVULN_MS = 760;
export const RACE_LIMIT_MS = 38000;
export const COUNTDOWN_MS = 3000;
export const REVEAL_MS = 3200;
export const VISIBLE_AHEAD = 78;
const PROG_INTERVAL_MS = 110;
const FIN_GRACE_MS = 3200;

export interface SledLevelCfg {
  name: string;
  dist: number;
  speed: number;
  limitMs: number;
  theme: 'pine' | 'lake' | 'aurora';
  title: string;
  hint: string;
}

export const SLED_LEVELS: SledLevelCfg[] = [
  {
    name: '松林雪道',
    dist: 360,
    speed: 20,
    limitMs: 38000,
    theme: 'pine',
    title: '第 1 关 · 松林雪道',
    hint: '左右换道躲开松树和雪人，吃到礼物会加速！先熟悉一下手感～',
  },
  {
    name: '冰湖疾风',
    dist: 420,
    speed: 22,
    limitMs: 38000,
    theme: 'lake',
    title: '第 2 关 · 冰湖疾风',
    hint: '冰面会打滑减速，金色大礼物能加速更久，注意避开蓝色冰面！',
  },
  {
    name: '极光夜',
    dist: 480,
    speed: 24.5,
    limitMs: 38000,
    theme: 'aurora',
    title: '第 3 关 · 极光夜',
    hint: '决胜关：速度最快、障碍最密，三关总用时更短的人赢得比赛！',
  },
];
export const SLED_TOTAL_LEVELS = SLED_LEVELS.length;
export const SLED_MAX_DIST = 480;

export type ObstacleType = 'tree' | 'snowman';

export interface SledRow {
  d: number;
  obstacles: Array<{ lane: number; type: ObstacleType }>;
  gift: { lane: number; gold: boolean } | null;
  /** lanes covered with ice on this row */
  ice: boolean[];
}

export function buildRows(seed: number, level = 0): SledRow[] {
  const cfg = SLED_LEVELS[Math.max(0, Math.min(SLED_TOTAL_LEVELS - 1, level))];
  const rng = mulberry32((seed ^ (0x5e1d3a7 + level * 0x9e3779b9)) >>> 0);
  const rows: SledRow[] = [];
  let prevFree = [0, 1, 2];
  const count = Math.floor((cfg.dist - 14) / ROW_SPACING);
  const density = 0.34 + level * 0.06;
  const iceChance = level === 0 ? 0 : 0.24 + (level - 1) * 0.08;
  const goldChance = 0.14 + level * 0.04;
  let iceCount = 0;
  for (let i = 0; i < count; i += 1) {
    const d = 20 + i * ROW_SPACING;
    let blocked: number[] = [];
    let free = [0, 1, 2];
    const r = rng();
    const canBlock = d > 42;
    if (canBlock && r >= density) {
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
    // ice patch on one of the free lanes
    const ice = [false, false, false];
    if (d > 28 && free.length > 0 && iceChance > 0 && (rng() < iceChance || (i > count - 5 && iceCount < 3))) {
      const pool = shuffled(free, rng);
      ice[pool[0]] = true;
      iceCount += 1;
    }
    let gift: { lane: number; gold: boolean } | null = null;
    const giftRoll = rng();
    const nonIce = free.filter((l) => !ice[l]);
    const giftPool = nonIce.length ? nonIce : free;
    if (d > 24 && giftPool.length > 0 && (i < 3 || giftRoll < 0.46)) {
      const pool = shuffled(giftPool, rng);
      const gold = i >= 3 && rng() < goldChance;
      gift = { lane: pool[0], gold };
    }
    rows.push({ d, obstacles, gift, ice });
    prevFree = free;
  }
  return rows;
}

export interface SledResult {
  winner: 'me' | 'opp' | 'draw';
  reason: 'finish' | 'time' | 'match';
}

export interface SledLevelResult {
  level: number;
  myMs: number | null;
  oppMs: number | null;
  myDist: number;
  oppDist: number;
  myTimePenalty: number;
  oppTimePenalty: number;
  outcome: 'win' | 'lose' | 'draw';
}

export interface SledHudState {
  phase: 'countdown' | 'racing' | 'reveal' | 'over';
  level: number;
  totalLevels: number;
  levelTitle: string;
  levelHint: string;
  dist: number;
  revealLeftMs: number;
  countdownLabel: string;
  timeText: string;
  meDist: number;
  oppDist: number;
  meProgress: number;
  oppProgress: number;
  meFinished: boolean;
  oppFinished: boolean;
  gifts: number;
  goldGifts: number;
  speedKmh: number;
  crashing: boolean;
  boosting: boolean;
  goldBoosting: boolean;
  icy: boolean;
  levelResults: SledLevelResult[];
  myWins: number;
  oppWins: number;
  myTotalMs: string | null;
  oppTotalMs: string | null;
  levelResult: SledLevelResult | null;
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

/** A timed-out level gets a time penalty proportional to the distance not covered. */
function effectiveMs(ms: number | null, dist: number, cfg: SledLevelCfg): number {
  if (ms !== null) return ms;
  const remaining = Math.max(0, cfg.dist - dist);
  return cfg.limitMs + remaining * 240;
}

export class SledEngine {
  readonly round: number;
  readonly seed: number;
  readonly meId: string;
  readonly oppId: string;
  readonly totalLevels = SLED_TOTAL_LEVELS;
  rows: SledRow[];
  level = 0;
  phase: 'countdown' | 'racing' | 'reveal' | 'over' = 'countdown';
  countdownStart = 0;
  goAt = 0;
  elapsedMs = 0;
  distance = 0;
  lane = 1;
  vizX = 0;
  gifts = 0;
  goldGifts = 0;
  crashes = 0;
  crashAt = 0;
  boostUntil = 0;
  goldUntil = 0;
  iceUntil = 0;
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
  levelResult: SledLevelResult | null = null;
  levelResults: SledLevelResult[] = [];
  myWins = 0;
  oppWins = 0;
  revealStart = 0;
  result: SledResult | null = null;
  overAt = 0;
  shake = 0;
  toast: { id: number; text: string } | null = null;
  fxQueue: Array<{ kind: 'crash' | 'gift' | 'gold' | 'boost' | 'finish' | 'ice'; x: number; lane: number; d: number }> = [];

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
    this.rows = buildRows(seed, 0);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'sled') return;
      if (msg.data.r !== this.round) return;
      if (msg.from !== this.oppId) return;
      this.handleMessage(msg.kind, msg.data);
    });
  }

  get cfg(): SledLevelCfg {
    return SLED_LEVELS[Math.max(0, Math.min(SLED_TOTAL_LEVELS - 1, this.level))];
  }

  dispose(): void {
    this.disposed = true;
    this.unsub?.();
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame('sled', kind, { ...data, r: this.round, lv: this.level });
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

  private startLevel(level: number): void {
    this.level = level;
    this.rows = buildRows(this.seed, level);
    this.phase = 'countdown';
    this.countdownStart = 0;
    this.goAt = 0;
    this.elapsedMs = 0;
    this.distance = 0;
    this.lane = 1;
    this.vizX = 0;
    this.crashes = 0;
    this.crashAt = 0;
    this.boostUntil = 0;
    this.goldUntil = 0;
    this.iceUntil = 0;
    this.invulnUntil = 0;
    this.laneChangedAt = 0;
    this.finishedMs = null;
    this.selfFinSent = false;
    this.selfFinAt = 0;
    this.selfFinalD = 0;
    this.oppDist = 0;
    this.oppLane = 1;
    this.oppFinishedMs = null;
    this.oppFin = false;
    this.oppFinAt = 0;
    this.oppFinalD = 0;
    this.levelResult = null;
    this.revealStart = 0;
    this.lastBeep = -1;
    this.lastProgSent = 0;
    this.lastHudSec = -1;
    this.shake = 0;
    this.toast = null;
    this.fxQueue = [];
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
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= REVEAL_MS) {
        if (this.level + 1 >= this.totalLevels) {
          this.finishOver(nowMs);
        } else {
          audio.sfx('whoosh');
          this.startLevel(this.level + 1);
        }
      }
      return;
    }
    if (this.phase === 'over') return;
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

    const cfg = this.cfg;
    this.elapsedMs = nowMs - this.goAt;
    const sec = Math.floor(this.elapsedMs / 1000);
    if (sec !== this.lastHudSec) {
      this.lastHudSec = sec;
      this.cb.hud();
    }

    // ── movement modifiers
    const crashing = nowMs < this.crashAt + CRASH_RECOVER_MS;
    const recovery = crashing ? clamp((nowMs - this.crashAt) / CRASH_RECOVER_MS, 0, 1) : 1;
    const crashMul = crashing ? lerp(CRASH_FLOOR, 1, recovery * recovery) : 1;
    const goldBoosting = nowMs < this.goldUntil;
    const boosting = goldBoosting || nowMs < this.boostUntil;
    const icy = nowMs < this.iceUntil && !crashing;
    const boostMul = goldBoosting ? GOLD_BOOST_MUL : boosting ? BOOST_MUL : 1;
    const iceMul = icy ? ICE_MUL : 1;
    const mul = crashMul * boostMul * iceMul;
    const prevD = this.distance;
    if (!this.selfFinSent) {
      this.distance = Math.min(cfg.dist, this.distance + cfg.speed * mul * dt);
    }
    this.vizX = damp(this.vizX, LANE_X[this.lane], icy ? 7 : 15, dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);

    // ── rows crossed this frame
    if (!this.selfFinSent && this.distance > prevD) {
      for (const row of this.rows) {
        if (row.d <= prevD - 0.1) continue;
        if (row.d > this.distance + 0.35) break;
        let hitObstacle = false;
        for (const ob of row.obstacles) {
          if (ob.lane === this.lane && Math.abs(this.vizX - LANE_X[ob.lane]) < 0.78 && nowMs >= this.invulnUntil) {
            this.crash(ob.type, nowMs);
            hitObstacle = true;
            break;
          }
        }
        if (hitObstacle) continue;
        if (row.ice[this.lane] && Math.abs(this.vizX - LANE_X[this.lane]) < 0.82) {
          this.slideOnIce(nowMs);
        }
        if (row.gift && row.gift.lane === this.lane && Math.abs(this.vizX - LANE_X[row.gift.lane]) < 0.86) {
          this.collectGift(row.gift.lane, row.gift.gold, nowMs);
        }
      }
    }

    // ── finish / timeout
    if (!this.selfFinSent) {
      if (this.distance >= cfg.dist) {
        this.finishedMs = this.elapsedMs;
        this.selfFinSent = true;
        this.selfFinAt = nowMs;
        this.selfFinalD = cfg.dist;
        this.send('fin', { ms: Math.round(this.finishedMs), d: cfg.dist, g: this.gifts });
        this.fxQueue.push({ kind: 'finish', x: this.vizX, lane: this.lane, d: this.distance });
        audio.sfx('win');
        this.cb.hud();
      } else if (this.elapsedMs >= cfg.limitMs) {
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

  private slideOnIce(nowMs: number): void {
    const wasIcy = nowMs < this.iceUntil;
    this.iceUntil = nowMs + ICE_MS;
    this.fxQueue.push({ kind: 'ice', x: this.vizX, lane: this.lane, d: this.distance });
    if (!wasIcy) {
      audio.sfx('slide');
      this.setToast('踩到冰面啦！打滑减速中…');
    }
  }

  private collectGift(lane: number, gold: boolean, nowMs: number): void {
    this.gifts += 1;
    if (gold) {
      this.goldGifts += 1;
      this.goldUntil = nowMs + GOLD_BOOST_MS;
      this.fxQueue.push({ kind: 'gold', x: LANE_X[lane], lane, d: this.distance });
      audio.sfx('power');
      this.setToast('🌟 金色大礼物！超长加速！');
    } else {
      this.boostUntil = nowMs + BOOST_MS;
      this.fxQueue.push({ kind: 'gift', x: LANE_X[lane], lane, d: this.distance });
      audio.sfx('pickup');
      this.setToast('吃到礼物！加速一小段');
    }
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    const nowMs = this.now();
    if (kind === 'prog') {
      if (Number(d.lv) !== this.level) return;
      const dist = Number(d.d);
      if (Number.isFinite(dist)) {
        // never let a finished local distance move backwards
        this.oppDist = clamp(dist, this.oppDist, this.cfg.dist);
        this.oppLane = clamp(Number(d.ln) || 0, 0, 2);
      }
      return;
    }
    if (kind === 'fin') {
      if (Number(d.lv) !== this.level) return;
      if (this.oppFin) return;
      const ms = Number(d.ms);
      const dist = Number(d.d);
      this.oppFinishedMs = Number.isFinite(ms) && ms >= 0 ? ms : null;
      this.oppFinalD = Number.isFinite(dist) ? clamp(dist, 0, this.cfg.dist) : 0;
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
    if (this.oppFin && nowMs - Math.max(this.selfFinAt, this.oppFinAt) < 650) return;
    const cfg = this.cfg;
    const myMs = this.finishedMs;
    const oppMs = this.oppFin ? this.oppFinishedMs : null;
    const myD = this.selfFinalD;
    const oppD = this.oppFin ? this.oppFinalD : 0;
    const myPen = effectiveMs(myMs, myD, cfg);
    const oppPen = effectiveMs(oppMs, oppD, cfg);
    let outcome: SledLevelResult['outcome'];
    if (Math.abs(myPen - oppPen) < 8) outcome = 'draw';
    else outcome = myPen < oppPen ? 'win' : 'lose';
    const res: SledLevelResult = {
      level: this.level,
      myMs,
      oppMs,
      myDist: Math.round(myD * 10) / 10,
      oppDist: Math.round(oppD * 10) / 10,
      myTimePenalty: Math.round(myPen),
      oppTimePenalty: Math.round(oppPen),
      outcome,
    };
    this.levelResult = res;
    this.levelResults.push(res);
    if (outcome === 'win') this.myWins += 1;
    else if (outcome === 'lose') this.oppWins += 1;
    this.phase = 'reveal';
    this.revealStart = nowMs;
    audio.sfx(outcome === 'win' ? 'match' : outcome === 'lose' ? 'mismatch' : 'ding');
    this.cb.hud();
  }

  private finishOver(nowMs: number): void {
    if (this.phase === 'over') return;
    const myTotal = this.levelResults.reduce((n, r) => n + r.myTimePenalty, 0);
    const oppTotal = this.levelResults.reduce((n, r) => n + r.oppTimePenalty, 0);
    const winner: SledResult['winner'] = Math.abs(myTotal - oppTotal) < 10 ? 'draw' : myTotal < oppTotal ? 'me' : 'opp';
    this.phase = 'over';
    this.result = { winner, reason: 'match' };
    this.overAt = nowMs + 900;
    audio.sfx(winner === 'me' ? 'win' : winner === 'opp' ? 'lose' : 'ding');
    this.cb.hud();
  }

  hudState(): SledHudState {
    const nowMs = this.now();
    const cfg = this.cfg;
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
    const goldBoosting = this.phase === 'racing' && nowMs < this.goldUntil;
    const boosting = this.phase === 'racing' && (goldBoosting || nowMs < this.boostUntil);
    const icy = this.phase === 'racing' && nowMs < this.iceUntil && !crashing;
    const fm = (ms: number | null | undefined) => (typeof ms === 'number' && ms >= 0 ? `${(ms / 1000).toFixed(2)} 秒` : ms === null ? '超时' : '—');
    const totalOf = (key: 'myTimePenalty' | 'oppTimePenalty') =>
      this.levelResults.length ? `${(this.levelResults.reduce((n, r) => n + r[key], 0) / 1000).toFixed(2)}s` : null;
    const speed = cfg.speed * (crashing ? 0.55 : icy ? ICE_MUL : 1) * (goldBoosting ? GOLD_BOOST_MUL : boosting ? BOOST_MUL : 1);
    return {
      phase: this.phase,
      level: this.level,
      totalLevels: this.totalLevels,
      levelTitle: cfg.title,
      levelHint: cfg.hint,
      dist: cfg.dist,
      revealLeftMs: this.phase === 'reveal' ? Math.max(0, REVEAL_MS - (nowMs - this.revealStart)) : 0,
      countdownLabel,
      timeText,
      meDist: this.distance,
      oppDist: this.oppDist,
      meProgress: clamp(this.distance / cfg.dist, 0, 1),
      oppProgress: clamp(this.oppDist / cfg.dist, 0, 1),
      meFinished: this.finishedMs !== null,
      oppFinished: this.oppFin && this.oppFinishedMs !== null,
      gifts: this.gifts,
      goldGifts: this.goldGifts,
      speedKmh: Math.round(speed * 3.6),
      crashing,
      boosting,
      goldBoosting,
      icy,
      levelResults: this.levelResults.map((r) => ({ ...r })),
      myWins: this.myWins,
      oppWins: this.oppWins,
      myTotalMs: totalOf('myTimePenalty'),
      oppTotalMs: totalOf('oppTimePenalty'),
      levelResult: this.levelResult,
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      elapsedText: `${tsec} 秒`,
      myTimeText: fm(this.finishedMs),
      oppTimeText: this.oppFin ? fm(this.oppFinishedMs) : '—',
      toast: this.toast,
    };
  }
}

import type { SfxName } from '../../lib/audio';
import { mulberry32, clamp } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const ARENA = { halfW: 4.4, halfD: 6.2 };
export const PLAYER_R = 0.42;
export interface Obstacle {
  x: number;
  z: number;
  r: number;
}
export const OBSTACLES: Obstacle[] = [
  { x: 0, z: 0.2, r: 1.55 },
  { x: -2.9, z: 3.0, r: 0.95 },
  { x: 2.9, z: -2.6, r: 0.95 },
];
export const SPAWN_POINTS: Record<'host' | 'guest', { x: number; z: number }> = {
  host: { x: -2.6, z: 4.5 },
  guest: { x: 2.6, z: -4.4 },
};
export const MAX_HP = 5;
export const MOVE_SPEED = 5.1;
export const ROUND_MS = 100000;
export const COUNTDOWN_MS = 3000;
export const THROW_COOLDOWN_MS = 560;
export const BALL_SPEED = 12.6;
export const GIANT_SPEED = 10.6;
export const BALL_RADIUS = 0.4;
export const GIANT_RADIUS = 0.68;
export const BALL_RANGE = 14.5;
export const HIT_RADIUS = 0.6;
export const INVULN_MS = 720;
export const POWERUP_FIRST_MS = 5200;
export const POWERUP_EVERY_MS = 7600;
export const POWERUP_LIFE_MS = 10500;
export const POWERUP_SPOTS: Array<{ x: number; z: number }> = [
  { x: -3.15, z: -3.2 },
  { x: 3.15, z: 3.2 },
  { x: -3.25, z: 0.2 },
  { x: 3.25, z: -0.2 },
];
export const STATE_INTERVAL_MS = 66;
export const SNOWBALL_ROUNDS = 3;
export const SNOWBALL_WINS_NEEDED = 2;
export const ROUND_END_MS = 2900;

export interface Pickup {
  id: number;
  t: number;
  x: number;
  z: number;
  type: 'heart' | 'giant' | 'shield';
  collectedBy: string | null;
}

export interface Ball {
  id: string;
  from: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  radius: number;
  dmg: number;
  giant: boolean;
  traveled: number;
}

export interface FxItem {
  kind: 'hit' | 'poof' | 'ko' | 'pickup' | 'throw';
  x: number;
  z: number;
  t: number;
  color?: string;
}

export type SnowballResult = { winner: 'me' | 'opp' | 'draw'; reason: 'ko' | 'time' | 'match' };

export interface SnowballHudState {
  phase: 'countdown' | 'playing' | 'roundEnd' | 'over';
  countdownLabel: string;
  timeText: string;
  meHp: number;
  oppHp: number;
  giantShots: number;
  shield: boolean;
  oppShield: boolean;
  pickups: Pickup[];
  obstacles: Obstacle[];
  roundIndex: number;
  totalRounds: number;
  winsNeeded: number;
  myRoundWins: number;
  oppRoundWins: number;
  roundResult: SnowballResult | null;
  roundEndLeftMs: number;
  result: SnowballResult | null;
  hits: number;
  throws: number;
  elapsedText: string;
  toast: { id: number; text: string } | null;
  overVisible: boolean;
}

interface EngineCallbacks {
  sfx: (name: SfxName) => void;
  hud: () => void;
}

const FIREWORKS_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export function isMoveKey(code: string): boolean {
  return FIREWORKS_KEYS.includes(code);
}

/** Random obstacle layout for each round: one big center tree + 2–3 smaller gifts, never blocking spawns. */
export function buildObstacles(seed: number, roundIndex: number): Obstacle[] {
  const rng = mulberry32((seed ^ (0x0b57ac1e + roundIndex * 0x9e3779b9)) >>> 0);
  const out: Obstacle[] = [{ x: (rng() * 2 - 1) * 0.9, z: (rng() * 2 - 1) * 0.9, r: 1.45 + rng() * 0.25 }];
  const extra = 2 + Math.floor(rng() * 2);
  let guard = 0;
  while (out.length < 1 + extra && guard < 80) {
    guard += 1;
    const x = (rng() * 2 - 1) * (ARENA.halfW - 1.15);
    const z = (rng() * 2 - 1) * (ARENA.halfD - 1.35);
    const r = 0.82 + rng() * 0.28;
    if (Math.hypot(x - SPAWN_POINTS.host.x, z - SPAWN_POINTS.host.z) < 2.7) continue;
    if (Math.hypot(x - SPAWN_POINTS.guest.x, z - SPAWN_POINTS.guest.z) < 2.7) continue;
    if (out.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + r + 1.25)) continue;
    out.push({ x, z, r });
  }
  return out;
}

function buildPickups(seed: number, roundIndex: number): Pickup[] {
  const rng = mulberry32((seed ^ 0x51ed270b ^ (roundIndex * 0x9e3779b9)) >>> 0);
  const list: Pickup[] = [];
  for (let k = 0; k < 12; k += 1) {
    const spot = POWERUP_SPOTS[Math.floor(rng() * POWERUP_SPOTS.length)];
    const roll = rng();
    const type: Pickup['type'] = roll < 0.36 ? 'heart' : roll < 0.66 ? 'giant' : 'shield';
    list.push({ id: k, t: POWERUP_FIRST_MS + k * POWERUP_EVERY_MS, x: spot.x, z: spot.z, type, collectedBy: null });
  }
  return list;
}

export class SnowballEngine {
  readonly round: number;
  readonly seed: number;
  readonly meId: string;
  readonly oppId: string;
  readonly side: 'host' | 'guest';
  readonly totalRounds = SNOWBALL_ROUNDS;
  readonly winsNeeded = SNOWBALL_WINS_NEEDED;
  phase: 'countdown' | 'playing' | 'roundEnd' | 'over' = 'countdown';
  roundIndex = 0;
  countdownStart = 0;
  goAt = 0;
  elapsedMs = 0;
  mePos = { x: 0, z: 0 };
  oppPos = { x: 0, z: 0 };
  private oppTarget = { x: 0, z: 0 };
  meFacing = { x: 0, z: 1 };
  oppFacing = { x: 0, z: -1 };
  meMoving = false;
  oppMoving = false;
  meHp = MAX_HP;
  oppHp = MAX_HP;
  giantShots = 0;
  shield = false;
  oppShield = false;
  invulnUntil = 0;
  hitAt = 0;
  throwAt = 0;
  oppHitAt = 0;
  oppThrowAt = 0;
  oppGiant = 0;
  shake = 0;
  roundResult: SnowballResult | null = null;
  result: SnowballResult | null = null;
  myRoundWins = 0;
  oppRoundWins = 0;
  roundEndAt = 0;
  overAt = 0;
  hits = 0;
  throws = 0;
  balls: Ball[] = [];
  pickups: Pickup[] = [];
  obstacles: Obstacle[] = [];
  fxQueue: FxItem[] = [];
  toast: { id: number; text: string } | null = null;

  input = { x: 0, y: 0 };
  private pendingThrow = false;
  private kb = { x: 0, z: 0, t: 0 };
  private nextThrowAt = 0;
  private ballSeq = 0;
  private toastTimer = 0;
  private toastSeq = 0;
  private lastStateSent = 0;
  private lastBeep = -1;
  private lastTimerSec = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private cb: EngineCallbacks;

  constructor(round: number, seed: number, side: 'host' | 'guest', meId: string, oppId: string, client: RoomClient, cb: EngineCallbacks) {
    this.round = round;
    this.seed = seed;
    this.side = side;
    this.meId = meId;
    this.oppId = oppId;
    this.cb = cb;
    this.clientRef = client;
    this.startRound(0);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'snowball') return;
      if (msg.data.r !== this.round) return;
      this.handleMessage(msg.kind, msg.data, msg.from);
    });
  }

  /** Reset everything for a fresh round (positions, HP, pickups, random obstacles). */
  private startRound(index: number): void {
    this.roundIndex = index;
    this.obstacles = buildObstacles(this.seed, index);
    this.pickups = buildPickups(this.seed, index);
    const mySpawn = SPAWN_POINTS[this.side];
    const oppSpawn = SPAWN_POINTS[this.side === 'host' ? 'guest' : 'host'];
    this.mePos = { ...mySpawn };
    this.oppPos = { ...oppSpawn };
    this.oppTarget = { ...oppSpawn };
    this.meFacing = { x: -mySpawn.x, z: -mySpawn.z };
    const fl = Math.hypot(this.meFacing.x, this.meFacing.z) || 1;
    this.meFacing.x /= fl;
    this.meFacing.z /= fl;
    this.oppFacing = { x: -this.meFacing.x, z: -this.meFacing.z };
    this.meHp = MAX_HP;
    this.oppHp = MAX_HP;
    this.giantShots = 0;
    this.oppGiant = 0;
    this.shield = false;
    this.oppShield = false;
    this.invulnUntil = 0;
    this.hitAt = 0;
    this.throwAt = 0;
    this.oppHitAt = 0;
    this.oppThrowAt = 0;
    this.shake = 0;
    this.balls = [];
    this.fxQueue = [];
    this.elapsedMs = 0;
    this.goAt = 0;
    this.countdownStart = 0;
    this.lastBeep = -1;
    this.lastTimerSec = -1;
    this.lastStateSent = 0;
    this.nextThrowAt = 0;
    this.pendingThrow = false;
    this.kb = { x: 0, z: 0, t: 0 };
    this.roundResult = null;
    this.roundEndAt = 0;
    this.toast = null;
    this.phase = 'countdown';
    this.cb.hud();
  }

  dispose(): void {
    this.disposed = true;
    this.unsub?.();
  }

  /* ─────────────── helpers ─────────────── */

  private send(kind: string, data: Record<string, unknown>): void {
    this.clientRef?.sendGame('snowball', kind, { ...data, r: this.round, rd: this.roundIndex });
  }

  clientRef: RoomClient | null = null;

  private now(): number {
    return performance.now();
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
    }, 1400);
    this.cb.hud();
  }

  queueThrow(): void {
    this.pendingThrow = true;
  }

  /* ─────────────── main loop ─────────────── */

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, rawDt);
    if (this.phase === 'roundEnd') {
      if (nowMs >= this.roundEndAt) this.startRound(this.roundIndex + 1);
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
        this.cb.sfx('beep');
      }
      if (elapsed >= COUNTDOWN_MS) {
        this.phase = 'playing';
        this.goAt = nowMs;
        this.cb.sfx('go');
        this.lastStateSent = 0;
        this.cb.hud();
      }
      return;
    }

    this.elapsedMs = nowMs - this.goAt;
    const sec = Math.floor(this.elapsedMs / 1000);
    if (sec !== this.lastTimerSec) {
      this.lastTimerSec = sec;
      this.cb.hud();
    }

    // ── local movement
    let ix = this.input.x;
    let iy = this.input.y;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }
    ix = clamp(ix, -1, 1);
    iy = clamp(iy, -1, 1);
    const moving = Math.abs(ix) + Math.abs(iy) > 0.12;
    this.meMoving = moving;
    const vx = ix * MOVE_SPEED;
    const vz = -iy * MOVE_SPEED;
    let nx = this.mePos.x + (vx + this.kb.x) * dt;
    let nz = this.mePos.z + (vz + this.kb.z) * dt;
    if (this.kb.t > 0) {
      this.kb.t -= dt;
      this.kb.x *= 0.88;
      this.kb.z *= 0.88;
    }
    nx = clamp(nx, -ARENA.halfW + PLAYER_R, ARENA.halfW - PLAYER_R);
    nz = clamp(nz, -ARENA.halfD + PLAYER_R, ARENA.halfD - PLAYER_R);
    for (const ob of this.obstacles) {
      const dx = nx - ob.x;
      const dz = nz - ob.z;
      const dist = Math.hypot(dx, dz);
      const min = ob.r + PLAYER_R;
      if (dist < min && dist > 0.0001) {
        nx = ob.x + (dx / dist) * min;
        nz = ob.z + (dz / dist) * min;
      }
    }
    this.mePos.x = nx;
    this.mePos.z = nz;

    // facing
    if (moving) {
      this.meFacing.x = ix;
      this.meFacing.z = -iy;
    } else {
      const dx = this.oppPos.x - this.mePos.x;
      const dz = this.oppPos.z - this.mePos.z;
      const d = Math.hypot(dx, dz) || 1;
      this.meFacing.x = dx / d;
      this.meFacing.z = dz / d;
    }

    // ── throwing
    if (this.pendingThrow) {
      this.pendingThrow = false;
      this.tryThrow(nowMs);
    }

    // ── balls
    const remaining: Ball[] = [];
    for (const ball of this.balls) {
      const move = ball.speed * dt;
      ball.x += ball.dx * move;
      ball.z += ball.dz * move;
      ball.traveled += move;
      let dead = false;
      if (ball.traveled > BALL_RANGE || Math.abs(ball.x) > ARENA.halfW + 1.2 || Math.abs(ball.z) > ARENA.halfD + 1.2) {
        dead = true;
        this.fxQueue.push({ kind: 'poof', x: ball.x, z: ball.z, t: nowMs });
      } else if (ball.from === this.meId) {
        for (const ob of this.obstacles) {
          if (Math.hypot(ball.x - ob.x, ball.z - ob.z) < ob.r + ball.radius * 0.4) {
            dead = true;
            this.fxQueue.push({ kind: 'poof', x: ball.x, z: ball.z, t: nowMs });
            break;
          }
        }
      } else if (nowMs > this.invulnUntil && Math.hypot(ball.x - this.mePos.x, ball.z - this.mePos.z) < HIT_RADIUS + ball.radius * 0.45) {
        dead = true;
        this.applyHit(ball, nowMs);
      }
      if (!dead) remaining.push(ball);
    }
    this.balls = remaining;

    // ── pickups
    for (const pk of this.pickups) {
      if (pk.collectedBy) continue;
      const active = this.elapsedMs >= pk.t && this.elapsedMs < pk.t + POWERUP_LIFE_MS;
      if (active && Math.hypot(this.mePos.x - pk.x, this.mePos.z - pk.z) < 0.95) {
        pk.collectedBy = this.meId;
        this.send('pu', { id: pk.id, by: this.meId });
        this.applyPickup(pk.type, pk.x, pk.z, nowMs);
      }
    }

    // ── opponent smoothing
    this.oppPos.x += (this.oppTarget.x - this.oppPos.x) * Math.min(1, dt * 14);
    this.oppPos.z += (this.oppTarget.z - this.oppPos.z) * Math.min(1, dt * 14);

    // ── timeout
    if (this.elapsedMs >= ROUND_MS) {
      const winner: SnowballResult['winner'] = this.meHp > this.oppHp ? 'me' : this.meHp < this.oppHp ? 'opp' : 'draw';
      this.finishRound(winner, 'time', false, nowMs);
    }

    // ── state broadcast
    if (nowMs - this.lastStateSent >= STATE_INTERVAL_MS) {
      this.lastStateSent = nowMs;
      this.send('state', {
        x: Math.round(this.mePos.x * 50) / 50,
        z: Math.round(this.mePos.z * 50) / 50,
        fx: Math.round(this.meFacing.x * 50) / 50,
        fz: Math.round(this.meFacing.z * 50) / 50,
        hp: this.meHp,
        mv: this.meMoving ? 1 : 0,
        sh: this.shield ? 1 : 0,
      });
    }
  }

  private tryThrow(nowMs: number): void {
    if (this.phase !== 'playing' || nowMs < this.nextThrowAt) return;
    this.nextThrowAt = nowMs + THROW_COOLDOWN_MS;
    this.throws += 1;
    const giant = this.giantShots > 0;
    if (giant) this.giantShots -= 1;
    const dx = this.oppPos.x - this.mePos.x;
    const dz = this.oppPos.z - this.mePos.z;
    const d = Math.hypot(dx, dz) || 1;
    const dirX = dx / d;
    const dirZ = dz / d;
    const id = `${this.meId.slice(0, 5)}-${this.round}-${this.roundIndex}-${(this.ballSeq += 1)}`;
    const originX = this.mePos.x + dirX * 0.6;
    const originZ = this.mePos.z + dirZ * 0.6;
    this.meFacing.x = dirX;
    this.meFacing.z = dirZ;
    this.throwAt = nowMs;
    this.balls.push({
      id,
      from: this.meId,
      x: originX,
      z: originZ,
      dx: dirX,
      dz: dirZ,
      speed: giant ? GIANT_SPEED : BALL_SPEED,
      radius: giant ? GIANT_RADIUS : BALL_RADIUS,
      dmg: giant ? 2 : 1,
      giant,
      traveled: 0,
    });
    this.cb.sfx(giant ? 'power' : 'whoosh');
    this.fxQueue.push({ kind: 'throw', x: originX, z: originZ, t: nowMs, color: giant ? '#ffe08a' : '#ffffff' });
    this.send('throw', { id, x: originX, z: originZ, tx: this.oppPos.x, tz: this.oppPos.z, k: giant ? 'giant' : 'normal' });
    this.cb.hud();
  }

  private applyHit(ball: Ball, nowMs: number): void {
    const len = Math.hypot(ball.dx, ball.dz) || 1;
    if (this.shield) {
      this.shield = false;
      this.invulnUntil = nowMs + INVULN_MS;
      this.hitAt = nowMs;
      this.shake = Math.min(1, 0.6);
      this.kb = { x: (ball.dx / len) * 3.6, z: (ball.dz / len) * 3.6, t: 0.2 };
      this.send('shieldbreak', {});
      this.fxQueue.push({ kind: 'hit', x: this.mePos.x, z: this.mePos.z, t: nowMs, color: '#7fd0ff' });
      this.cb.sfx('pickup');
      this.setToast('🛡 护盾挡下了这一击！');
      return;
    }
    this.meHp = Math.max(0, this.meHp - ball.dmg);
    this.invulnUntil = nowMs + INVULN_MS;
    this.hitAt = nowMs;
    this.shake = Math.min(1, 0.7 + ball.dmg * 0.2);
    this.kb = { x: (ball.dx / len) * (ball.giant ? 6 : 4.2), z: (ball.dz / len) * (ball.giant ? 6 : 4.2), t: 0.24 };
    this.send('hit', { id: ball.id, hp: this.meHp, dmg: ball.dmg });
    this.fxQueue.push({ kind: 'hit', x: this.mePos.x, z: this.mePos.z, t: nowMs, color: ball.giant ? '#ffe08a' : '#ffffff' });
    this.cb.sfx('splat');
    this.cb.sfx('hurt');
    this.setToast(ball.dmg > 1 ? '-2 ❤ 被巨型雪球砸中了！' : '-1 ❤ 被雪球砸中了！');
    if (this.meHp <= 0) {
      this.finishRound('opp', 'ko', true, nowMs);
    }
  }

  private applyPickup(type: Pickup['type'], x: number, z: number, nowMs: number): void {
    if (type === 'heart') {
      this.meHp = Math.min(MAX_HP, this.meHp + 1);
      this.fxQueue.push({ kind: 'pickup', x, z, t: nowMs, color: '#ff7a9a' });
      this.cb.sfx('pickup');
      this.setToast('+1 ❤ 捡到一颗爱心');
    } else if (type === 'giant') {
      this.giantShots = Math.min(5, this.giantShots + 3);
      this.fxQueue.push({ kind: 'pickup', x, z, t: nowMs, color: '#ffe08a' });
      this.cb.sfx('power');
      this.setToast('巨型雪球 ×3 已装备！');
    } else {
      this.shield = true;
      this.fxQueue.push({ kind: 'pickup', x, z, t: nowMs, color: '#7fd0ff' });
      this.cb.sfx('power');
      this.setToast('🛡 护盾已装备，可挡下一次伤害！');
    }
    this.cb.hud();
  }

  private finishRound(winner: SnowballResult['winner'], reason: SnowballResult['reason'], announceKo: boolean, nowMs: number): void {
    if (this.phase !== 'playing') return;
    this.roundResult = { winner, reason };
    if (winner === 'me') this.myRoundWins += 1;
    else if (winner === 'opp') this.oppRoundWins += 1;
    if (announceKo) this.send('ko', { loser: this.meId, reason });
    this.cb.sfx('ko');
    this.fxQueue.push({ kind: 'ko', x: this.mePos.x, z: this.mePos.z, t: nowMs });
    const matchOver = this.myRoundWins >= this.winsNeeded || this.oppRoundWins >= this.winsNeeded || this.roundIndex + 1 >= this.totalRounds;
    if (matchOver) {
      const mw: SnowballResult['winner'] = this.myRoundWins > this.oppRoundWins ? 'me' : this.myRoundWins < this.oppRoundWins ? 'opp' : 'draw';
      this.result = { winner: mw, reason: 'match' };
      this.phase = 'over';
      this.overAt = nowMs + 1100;
      this.cb.sfx(mw === 'me' ? 'win' : mw === 'opp' ? 'lose' : 'ding');
    } else {
      this.phase = 'roundEnd';
      this.roundEndAt = nowMs + ROUND_END_MS;
      this.cb.sfx(winner === 'me' ? 'match' : winner === 'opp' ? 'mismatch' : 'ding');
    }
    this.cb.hud();
  }

  private handleMessage(kind: string, d: Record<string, unknown>, from: string): void {
    if (from !== this.oppId || this.disposed) return;
    if (Number(d.rd) !== this.roundIndex) return;
    const nowMs = this.now();
    switch (kind) {
      case 'state': {
        if (this.phase !== 'playing' && this.phase !== 'countdown') return;
        const x = Number(d.x);
        const z = Number(d.z);
        if (Number.isFinite(x) && Number.isFinite(z)) {
          this.oppTarget.x = clamp(x, -ARENA.halfW, ARENA.halfW);
          this.oppTarget.z = clamp(z, -ARENA.halfD, ARENA.halfD);
        }
        if (Math.hypot(this.oppPos.x - this.oppTarget.x, this.oppPos.z - this.oppTarget.z) > 3.5) {
          this.oppPos.x = this.oppTarget.x;
          this.oppPos.z = this.oppTarget.z;
        }
        const fx = Number(d.fx);
        const fz = Number(d.fz);
        if (Number.isFinite(fx) && Number.isFinite(fz) && (fx !== 0 || fz !== 0)) {
          const fl = Math.hypot(fx, fz) || 1;
          this.oppFacing.x = fx / fl;
          this.oppFacing.z = fz / fl;
        }
        this.oppMoving = d.mv === 1;
        if (typeof d.sh === 'number') this.oppShield = d.sh === 1;
        break;
      }
      case 'throw': {
        if (this.phase !== 'playing') return;
        const x = Number(d.x);
        const z = Number(d.z);
        const tx = Number(d.tx);
        const tz = Number(d.tz);
        if (![x, z, tx, tz].every(Number.isFinite)) return;
        let dx = tx - x;
        let dz = tz - z;
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;
        const giant = d.k === 'giant';
        this.oppFacing.x = dx;
        this.oppFacing.z = dz;
        this.oppThrowAt = nowMs;
        if (giant) this.oppGiant = Math.max(0, this.oppGiant - 1);
        this.balls.push({
          id: String(d.id || `${from}-${nowMs}`),
          from,
          x,
          z,
          dx,
          dz,
          speed: giant ? GIANT_SPEED : BALL_SPEED,
          radius: giant ? GIANT_RADIUS : BALL_RADIUS,
          dmg: giant ? 2 : 1,
          giant,
          traveled: 0,
        });
        this.cb.sfx(giant ? 'power' : 'whoosh');
        this.fxQueue.push({ kind: 'throw', x, z, t: nowMs, color: giant ? '#ffe08a' : '#ffffff' });
        break;
      }
      case 'hit': {
        if (this.phase !== 'playing') return;
        const id = String(d.id || '');
        const idx = this.balls.findIndex((b) => b.id === id);
        let hx = this.oppPos.x;
        let hz = this.oppPos.z;
        if (idx >= 0) {
          hx = this.balls[idx].x;
          hz = this.balls[idx].z;
          this.balls.splice(idx, 1);
        }
        const hp = Number(d.hp);
        if (Number.isFinite(hp)) this.oppHp = hp;
        this.hits += 1;
        this.oppHitAt = nowMs;
        this.fxQueue.push({ kind: 'hit', x: hx, z: hz, t: nowMs, color: d.dmg === 2 ? '#ffe08a' : '#ffffff' });
        this.cb.sfx('pickup');
        this.cb.hud();
        break;
      }
      case 'shieldbreak': {
        if (this.phase !== 'playing') return;
        this.oppShield = false;
        this.fxQueue.push({ kind: 'hit', x: this.oppPos.x, z: this.oppPos.z, t: nowMs, color: '#7fd0ff' });
        this.cb.sfx('pickup');
        this.cb.hud();
        break;
      }
      case 'ko': {
        if (this.phase === 'playing' && d.loser === this.oppId) {
          this.finishRound('me', 'ko', false, nowMs);
        }
        break;
      }
      case 'pu': {
        const id = Number(d.id);
        const pk = this.pickups.find((p) => p.id === id);
        if (pk && !pk.collectedBy) {
          pk.collectedBy = String(d.by || from);
          if (pk.collectedBy === this.oppId) {
            if (pk.type === 'giant') this.oppGiant = Math.min(5, this.oppGiant + 3);
            if (pk.type === 'shield') this.oppShield = true;
          }
          this.fxQueue.push({ kind: 'pickup', x: pk.x, z: pk.z, t: nowMs, color: pk.type === 'heart' ? '#ff7a9a' : pk.type === 'shield' ? '#7fd0ff' : '#ffe08a' });
        }
        break;
      }
      default:
        break;
    }
  }

  hudState(): SnowballHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    } else if (this.phase === 'playing' && this.elapsedMs < 780) {
      countdownLabel = 'GO!';
    }
    const remain = Math.max(0, ROUND_MS - this.elapsedMs);
    const tsec = Math.ceil(remain / 1000);
    const timeText = `${String(Math.floor(tsec / 60)).padStart(2, '0')}:${String(tsec % 60).padStart(2, '0')}`;
    const esec = Math.floor(this.elapsedMs / 1000);
    const elapsedText = `${esec} 秒`;
    return {
      phase: this.phase,
      countdownLabel,
      timeText,
      meHp: this.meHp,
      oppHp: this.oppHp,
      giantShots: this.giantShots,
      shield: this.shield,
      oppShield: this.oppShield,
      pickups: this.pickups,
      obstacles: this.obstacles,
      roundIndex: this.roundIndex,
      totalRounds: this.totalRounds,
      winsNeeded: this.winsNeeded,
      myRoundWins: this.myRoundWins,
      oppRoundWins: this.oppRoundWins,
      roundResult: this.roundResult,
      roundEndLeftMs: this.phase === 'roundEnd' ? Math.max(0, this.roundEndAt - nowMs) : 0,
      result: this.result,
      hits: this.hits,
      throws: this.throws,
      elapsedText,
      toast: this.toast,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
    };
  }
}

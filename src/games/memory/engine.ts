import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const MEMORY_GRID = 4;
export const MEMORY_CARD_COUNT = MEMORY_GRID * MEMORY_GRID;
export const MEMORY_COUNTDOWN_MS = 3000;
export const MEMORY_MISMATCH_MS = 1150;

export type MemoryColor = 'r' | 'g';
export type MemoryCardState = 'down' | 'up' | 'matched';
export type MemoryResult = 'win' | 'lose' | 'draw';

export interface MemoryPair {
  emoji: string;
  accent: string;
  name: string;
}

export const MEMORY_PAIRS: MemoryPair[] = [
  { emoji: '🎄', accent: '#1fa86b', name: '圣诞树' },
  { emoji: '🎁', accent: '#e8453c', name: '礼物盒' },
  { emoji: '⛄', accent: '#4fb2f2', name: '小雪人' },
  { emoji: '🔔', accent: '#f6b23c', name: '小铃铛' },
  { emoji: '🍬', accent: '#ff7ab0', name: '拐杖糖' },
  { emoji: '🦌', accent: '#b4713d', name: '小驯鹿' },
  { emoji: '⭐', accent: '#f0b429', name: '小星星' },
  { emoji: '🧦', accent: '#c2333c', name: '圣诞袜' },
];

export interface MemoryCard extends MemoryPair {
  pair: number;
}

export interface MemoryHudState {
  phase: 'countdown' | 'play' | 'over';
  countdownLabel: string;
  cards: MemoryCard[];
  state: MemoryCardState[];
  owner: Array<MemoryColor | null>;
  flipAt: number[];
  matchedAt: number[];
  pending: number[];
  locked: boolean;
  turnColor: MemoryColor;
  myTurn: boolean;
  canFlip: boolean;
  scores: { r: number; g: number };
  myColor: MemoryColor;
  oppColor: MemoryColor;
  matched: number;
  totalPairs: number;
  turns: number;
  result: MemoryResult | null;
  overVisible: boolean;
  lastMatchAt: number;
  lastMatchBy: MemoryColor | null;
}

type MemoryFxKind = 'flip' | 'match' | 'mismatch' | 'turn' | 'over';

export class MemoryEngine {
  readonly round: number;
  readonly seed: number;
  readonly meIsHost: boolean;
  readonly myColor: MemoryColor;
  readonly oppColor: MemoryColor;
  readonly cards: MemoryCard[];
  phase: 'countdown' | 'play' | 'over' = 'countdown';
  cardState: MemoryCardState[] = Array.from({ length: MEMORY_CARD_COUNT }, () => 'down');
  owner: Array<MemoryColor | null> = Array.from({ length: MEMORY_CARD_COUNT }, () => null);
  flipAt: number[] = Array.from({ length: MEMORY_CARD_COUNT }, () => 0);
  matchedAt: number[] = Array.from({ length: MEMORY_CARD_COUNT }, () => 0);
  pending: number[] = [];
  lockUntil = 0;
  turnColor: MemoryColor = 'r';
  scores: { r: number; g: number } = { r: 0, g: 0 };
  matchedCount = 0;
  turns = 0;
  countdownStart = 0;
  overAt = 0;
  result: MemoryResult | null = null;
  lastMatchAt = 0;
  lastMatchBy: MemoryColor | null = null;
  oppOnline = true;

  private lastBeep = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void; fx?: (kind: MemoryFxKind, index: number) => void };

  constructor(round: number, seed: number, meIsHost: boolean, client: RoomClient, cb: { hud: () => void; fx?: (kind: MemoryFxKind, index: number) => void }) {
    this.round = round;
    this.seed = seed;
    this.meIsHost = meIsHost;
    this.myColor = meIsHost ? 'r' : 'g';
    this.oppColor = meIsHost ? 'g' : 'r';
    this.client = client;
    this.cb = cb;
    const rng = mulberry32((seed ^ 0x51a7e5) >>> 0);
    const deck: MemoryCard[] = [];
    MEMORY_PAIRS.forEach((p, pair) => {
      deck.push({ ...p, pair });
      deck.push({ ...p, pair });
    });
    this.cards = shuffled(deck, rng);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'memory') return;
      if (msg.data.r !== this.round) return;
      this.handleMessage(msg.kind, msg.data);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.unsub?.();
  }

  setOppOnline(online: boolean): void {
    this.oppOnline = online;
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame('memory', kind, { ...data, r: this.round });
  }

  private startPlaying(_nowMs: number): void {
    this.phase = 'play';
    audio.sfx('go');
    this.cb.hud();
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    if (kind !== 'flip') return;
    if (this.phase === 'over') return;
    const nowMs = this.now();
    if (this.phase === 'countdown') this.startPlaying(nowMs);
    // If a mismatch is still animating here, the opponent's new flip means their turn already began.
    if (this.lockUntil > 0) this.resolveMismatch(nowMs, false);
    const i = Number(d.i);
    if (!Number.isInteger(i) || i < 0 || i >= MEMORY_CARD_COUNT) return;
    if (this.turnColor === this.myColor) return; // it's my turn, remote flip is stale
    if (this.pending.length >= 2 || this.cardState[i] !== 'down') return;
    this.applyFlip(i, nowMs);
    this.cb.hud();
  }

  private applyFlip(i: number, nowMs: number): void {
    this.cardState[i] = 'up';
    this.flipAt[i] = nowMs;
    this.pending.push(i);
    if (this.pending.length === 1) {
      audio.sfx('flip');
      this.cb.fx?.('flip', i);
      return;
    }
    const a = this.pending[0];
    const b = this.pending[1];
    this.turns += 1;
    if (this.cards[a].pair === this.cards[b].pair) {
      this.cardState[a] = 'matched';
      this.cardState[b] = 'matched';
      this.matchedAt[a] = nowMs;
      this.matchedAt[b] = nowMs;
      this.owner[a] = this.turnColor;
      this.owner[b] = this.turnColor;
      this.scores[this.turnColor] += 1;
      this.matchedCount += 1;
      this.pending = [];
      this.lastMatchAt = nowMs;
      this.lastMatchBy = this.turnColor;
      audio.sfx('ding');
      this.cb.fx?.('match', b);
      if (this.matchedCount >= MEMORY_PAIRS.length) {
        this.finishOver(nowMs);
      }
    } else {
      this.lockUntil = nowMs + MEMORY_MISMATCH_MS;
      audio.sfx('flip');
      this.cb.fx?.('mismatch', b);
    }
  }

  private resolveMismatch(nowMs: number, withSound = true): void {
    for (const i of this.pending) {
      if (this.cardState[i] === 'up') this.cardState[i] = 'down';
      this.flipAt[i] = 0;
    }
    this.pending = [];
    this.lockUntil = 0;
    this.turnColor = this.turnColor === 'r' ? 'g' : 'r';
    if (withSound) audio.sfx('back');
    this.cb.fx?.('turn', -1);
    void nowMs;
  }

  /** Flip a face-down card on my turn. */
  flip(i: number): void {
    if (this.phase !== 'play' || this.turnColor !== this.myColor) return;
    if (this.lockUntil > 0 || this.pending.length >= 2) return;
    if (!Number.isInteger(i) || i < 0 || i >= MEMORY_CARD_COUNT) return;
    if (this.cardState[i] !== 'down') return;
    const nowMs = this.now();
    this.applyFlip(i, nowMs);
    this.send('flip', { i });
    this.cb.hud();
  }

  private finishOver(nowMs: number): void {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.overAt = nowMs + 820;
    const mine = this.scores[this.myColor];
    const theirs = this.scores[this.oppColor];
    this.result = mine > theirs ? 'win' : mine < theirs ? 'lose' : 'draw';
    audio.sfx(this.result === 'win' ? 'win' : this.result === 'lose' ? 'lose' : 'ding');
    this.cb.fx?.('over', -1);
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
      const secLeft = Math.ceil((MEMORY_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= MEMORY_COUNTDOWN_MS) this.startPlaying(nowMs);
      return;
    }
    if (this.phase === 'play' && this.lockUntil > 0 && nowMs >= this.lockUntil) {
      this.resolveMismatch(nowMs);
      this.cb.hud();
    }
  }

  hudState(): MemoryHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((MEMORY_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    const locked = this.lockUntil > 0 && nowMs < this.lockUntil;
    const myTurn = this.phase === 'play' && this.turnColor === this.myColor;
    return {
      phase: this.phase,
      countdownLabel,
      cards: this.cards,
      state: this.cardState.slice(),
      owner: this.owner.slice(),
      flipAt: this.flipAt.slice(),
      matchedAt: this.matchedAt.slice(),
      pending: this.pending.slice(),
      locked,
      turnColor: this.turnColor,
      myTurn,
      canFlip: this.phase === 'play' && !locked && myTurn && this.pending.length < 2 && this.oppOnline,
      scores: { ...this.scores },
      myColor: this.myColor,
      oppColor: this.oppColor,
      matched: this.matchedCount,
      totalPairs: MEMORY_PAIRS.length,
      turns: this.turns,
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
      lastMatchAt: this.lastMatchAt,
      lastMatchBy: this.lastMatchBy,
    };
  }
}

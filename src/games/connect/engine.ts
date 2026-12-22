import { audio } from '../../lib/audio';
import type { RoomClient } from '../../net/room';

export const CONNECT_COLS = 7;
export const CONNECT_ROWS = 6;
export const CONNECT_COUNTDOWN_MS = 3000;

export type ConnectColor = 'r' | 'g';
export type ConnectResult = 'win' | 'lose' | 'draw';
export type ConnectReason = 'four' | 'resign' | 'full';

const DIRS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export interface ConnectLastMove {
  index: number;
  col: number;
  row: number;
  color: ConnectColor;
  at: number;
}

export interface ConnectHudState {
  phase: 'countdown' | 'play' | 'over';
  countdownLabel: string;
  board: Array<ConnectColor | null>;
  placedAt: number[];
  heights: number[];
  winLine: number[];
  winner: ConnectColor | null;
  reason: ConnectReason | null;
  myColor: ConnectColor;
  oppColor: ConnectColor;
  turnColor: ConnectColor;
  myTurn: boolean;
  canDrop: boolean;
  moves: number;
  lastMove: ConnectLastMove | null;
  result: ConnectResult | null;
  overVisible: boolean;
}

function scanWin(board: Array<ConnectColor | null>, prefer: number): number[] {
  let fallback: number[] = [];
  for (let r = 0; r < CONNECT_ROWS; r += 1) {
    for (let c = 0; c < CONNECT_COLS; c += 1) {
      const color = board[r * CONNECT_COLS + c];
      if (!color) continue;
      for (const [dc, dr] of DIRS) {
        const cells = [r * CONNECT_COLS + c];
        for (let k = 1; k < 4; k += 1) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= CONNECT_ROWS || cc < 0 || cc >= CONNECT_COLS) break;
          if (board[rr * CONNECT_COLS + cc] !== color) break;
          cells.push(rr * CONNECT_COLS + cc);
        }
        if (cells.length === 4) {
          if (prefer >= 0 && cells.includes(prefer)) return cells;
          if (fallback.length === 0) fallback = cells;
        }
      }
    }
  }
  return fallback;
}

export class ConnectEngine {
  readonly round: number;
  readonly seed: number;
  readonly meIsHost: boolean;
  readonly myColor: ConnectColor;
  readonly oppColor: ConnectColor;
  phase: 'countdown' | 'play' | 'over' = 'countdown';
  board: Array<ConnectColor | null> = Array.from({ length: CONNECT_COLS * CONNECT_ROWS }, () => null);
  placedAt: number[] = Array.from({ length: CONNECT_COLS * CONNECT_ROWS }, () => 0);
  heights: number[] = Array.from({ length: CONNECT_COLS }, () => 0);
  winLine: number[] = [];
  winner: ConnectColor | null = null;
  reason: ConnectReason | null = null;
  moves = 0;
  lastMove: ConnectLastMove | null = null;
  countdownStart = 0;
  overAt = 0;
  result: ConnectResult | null = null;
  oppOnline = true;

  private lastBeep = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void; fx?: (kind: 'drop' | 'over', index: number) => void };

  constructor(round: number, seed: number, meIsHost: boolean, client: RoomClient, cb: { hud: () => void; fx?: (kind: 'drop' | 'over', index: number) => void }) {
    this.round = round;
    this.seed = seed;
    this.meIsHost = meIsHost;
    this.myColor = meIsHost ? 'r' : 'g';
    this.oppColor = meIsHost ? 'g' : 'r';
    this.client = client;
    this.cb = cb;
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'connect') return;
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
    this.client.sendGame('connect', kind, { ...data, r: this.round });
  }

  /** Red (host) moves on even move counts, green (guest) on odd. */
  turnColor(): ConnectColor {
    return this.moves % 2 === 0 ? 'r' : 'g';
  }

  boardString(): string {
    return this.board.map((c) => c ?? '.').join('');
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    const nowMs = this.now();
    if (this.phase === 'over') return;
    if (kind === 'drop') {
      if (this.winner) return;
      if (this.phase === 'countdown') this.startPlaying(nowMs);
      if (this.turnColor() === this.myColor) return; // it's my move, a remote drop is stale
      const col = Number(d.col);
      if (!Number.isInteger(col) || col < 0 || col >= CONNECT_COLS) return;
      if (this.heights[col] >= CONNECT_ROWS) return;
      this.applyDrop(col, this.oppColor, nowMs);
      if (typeof d.b === 'string' && d.b.length === CONNECT_COLS * CONNECT_ROWS && d.b !== this.boardString()) {
        this.resyncFrom(d.b, nowMs);
      }
      if (this.winner || this.moves >= CONNECT_COLS * CONNECT_ROWS) {
        this.finishOver(nowMs);
      } else {
        this.cb.hud();
      }
      return;
    }
    if (kind === 'resign') {
      if (this.winner) return;
      if (this.phase === 'countdown') this.startPlaying(nowMs);
      // 对手认输： winner 用「对手颜色」只在本机认输时成立；远端发来的认输应当算我赢
      this.winner = this.myColor;
      this.reason = 'resign';
      this.finishOver(nowMs);
    }
  }

  private resyncFrom(text: string, nowMs: number): void {
    const next = Array.from({ length: CONNECT_COLS * CONNECT_ROWS }, (_, i) => {
      const ch = text[i];
      return ch === 'r' || ch === 'g' ? (ch as ConnectColor) : null;
    });
    for (let i = 0; i < next.length; i += 1) {
      if (next[i] !== this.board[i]) this.placedAt[i] = next[i] ? nowMs : 0;
    }
    this.board = next;
    this.heights = Array.from({ length: CONNECT_COLS }, (_, c) => {
      let h = 0;
      for (let r = 0; r < CONNECT_ROWS; r += 1) if (next[r * CONNECT_COLS + c]) h += 1;
      return h;
    });
    this.moves = next.filter(Boolean).length;
    const line = scanWin(next, -1);
    if (line.length === 4) {
      this.winner = next[line[0]];
      this.winLine = line;
      this.reason = 'four';
    } else if (this.moves >= CONNECT_COLS * CONNECT_ROWS) {
      this.reason = 'full';
    }
  }

  private applyDrop(col: number, color: ConnectColor, nowMs: number): boolean {
    const row = this.heights[col];
    if (row >= CONNECT_ROWS) return false;
    const index = row * CONNECT_COLS + col;
    this.board[index] = color;
    this.placedAt[index] = nowMs;
    this.heights[col] = row + 1;
    this.moves += 1;
    this.lastMove = { index, col, row, color, at: nowMs };
    const line = scanWin(this.board, index);
    if (line.length === 4) {
      this.winner = color;
      this.winLine = line;
      this.reason = 'four';
    } else if (this.moves >= CONNECT_COLS * CONNECT_ROWS) {
      this.reason = 'full';
    }
    audio.sfx('drop');
    this.cb.fx?.('drop', index);
    return true;
  }

  drop(col: number): void {
    if (this.phase !== 'play' || this.winner) return;
    if (this.turnColor() !== this.myColor) return;
    if (!Number.isInteger(col) || col < 0 || col >= CONNECT_COLS) return;
    if (this.heights[col] >= CONNECT_ROWS) return;
    const nowMs = this.now();
    this.applyDrop(col, this.myColor, nowMs);
    this.send('drop', { col, b: this.boardString(), n: this.moves });
    if (this.winner || this.moves >= CONNECT_COLS * CONNECT_ROWS) {
      this.finishOver(nowMs);
      return;
    }
    this.cb.hud();
  }

  resign(): void {
    if (this.phase !== 'play' || this.winner) return;
    const nowMs = this.now();
    this.winner = this.oppColor;
    this.reason = 'resign';
    this.send('resign', { n: this.moves });
    this.finishOver(nowMs);
  }

  private startPlaying(_nowMs: number): void {
    this.phase = 'play';
    audio.sfx('go');
    this.cb.hud();
  }

  private finishOver(nowMs: number): void {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.overAt = nowMs + 560;
    if (!this.winner) this.result = 'draw';
    else this.result = this.winner === this.myColor ? 'win' : 'lose';
    audio.sfx(this.result === 'win' ? 'win' : this.result === 'lose' ? 'lose' : 'ding');
    this.cb.fx?.('over', -1);
    this.cb.hud();
  }

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    void rawDt;
    if (this.phase !== 'countdown') return;
    if (this.countdownStart === 0) {
      this.countdownStart = nowMs;
      this.cb.hud();
    }
    const elapsed = nowMs - this.countdownStart;
    const secLeft = Math.ceil((CONNECT_COUNTDOWN_MS - elapsed) / 1000);
    if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
      this.lastBeep = secLeft;
      audio.sfx('beep');
    }
    if (elapsed >= CONNECT_COUNTDOWN_MS) this.startPlaying(nowMs);
  }

  hudState(): ConnectHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((CONNECT_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    const turnColor = this.turnColor();
    const myTurn = this.phase === 'play' && !this.winner && turnColor === this.myColor;
    return {
      phase: this.phase,
      countdownLabel,
      board: this.board.slice(),
      placedAt: this.placedAt.slice(),
      heights: this.heights.slice(),
      winLine: this.winLine.slice(),
      winner: this.winner,
      reason: this.reason,
      myColor: this.myColor,
      oppColor: this.oppColor,
      turnColor,
      myTurn,
      canDrop: myTurn && this.oppOnline,
      moves: this.moves,
      lastMove: this.lastMove,
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
    };
  }
}

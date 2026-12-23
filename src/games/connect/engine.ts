import { audio } from '../../lib/audio';
import type { RoomClient } from '../../net/room';

export const CONNECT_LEVELS = [
  { cols: 7, rows: 6, win: 4, title: '第 1 局 · 经典 7×6 连 4', hint: '红方先手，横、竖、斜连成 4 个同色礼盒就赢下这一局！' },
  { cols: 6, rows: 6, win: 4, title: '第 2 局 · 紧凑 6×6 连 4', hint: '棋盘变小了，每一步都要更小心，连成 4 个获胜！' },
  { cols: 7, rows: 7, win: 5, title: '决胜局 · 7×7 连 5', hint: '决胜局要连成 5 个礼盒！先赢两局的人赢得比赛。' },
] as const;
export const CONNECT_TOTAL_LEVELS = CONNECT_LEVELS.length;
export const CONNECT_WINS_NEEDED = 2;
export const CONNECT_COUNTDOWN_MS = 3000;
export const CONNECT_REVEAL_MS = 3000;
export const CONNECT_COLS = 7;
export const CONNECT_ROWS = 6;

export type ConnectColor = 'r' | 'g';
export type ConnectResult = 'win' | 'lose' | 'draw';
export type ConnectReason = 'line' | 'resign' | 'full';
export type ConnectFxKind = 'drop' | 'over' | 'reveal';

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

export interface ConnectLevelResult {
  /** level index 0..2 */
  level: number;
  cols: number;
  rows: number;
  win: number;
  winner: ConnectColor | null;
  reason: ConnectReason | null;
  myResult: ConnectResult;
  moves: number;
}

export interface ConnectHudState {
  phase: 'countdown' | 'play' | 'reveal' | 'over';
  countdownLabel: string;
  level: number;
  totalLevels: number;
  cols: number;
  rows: number;
  win: number;
  levelTitle: string;
  levelHint: string;
  revealLeftMs: number;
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
  /** current level outcome relative to me */
  roundResult: ConnectResult | null;
  myWins: number;
  oppWins: number;
  levelResults: ConnectLevelResult[];
  /** best-of-three outcome relative to me (only set once the match is over) */
  result: ConnectResult | null;
  overVisible: boolean;
}

function scanWin(board: Array<ConnectColor | null>, cols: number, rows: number, win: number, prefer: number): number[] {
  let fallback: number[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const color = board[r * cols + c];
      if (!color) continue;
      for (const [dc, dr] of DIRS) {
        const cells = [r * cols + c];
        for (let k = 1; k < win; k += 1) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) break;
          if (board[rr * cols + cc] !== color) break;
          cells.push(rr * cols + cc);
        }
        if (cells.length === win) {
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
  readonly totalLevels = CONNECT_TOTAL_LEVELS;

  phase: 'countdown' | 'play' | 'reveal' | 'over' = 'countdown';
  level = 0;
  cols: number = CONNECT_LEVELS[0].cols;
  rows: number = CONNECT_LEVELS[0].rows;
  win: number = CONNECT_LEVELS[0].win;
  board: Array<ConnectColor | null> = [];
  placedAt: number[] = [];
  heights: number[] = [];
  winLine: number[] = [];
  winner: ConnectColor | null = null;
  reason: ConnectReason | null = null;
  moves = 0;
  lastMove: ConnectLastMove | null = null;
  countdownStart = 0;
  revealStart = 0;
  overAt = 0;
  roundResult: ConnectResult | null = null;
  result: ConnectResult | null = null;
  myWins = 0;
  oppWins = 0;
  levelResults: ConnectLevelResult[] = [];
  oppOnline = true;

  private lastBeep = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void; fx?: (kind: ConnectFxKind, index: number) => void };

  constructor(round: number, seed: number, meIsHost: boolean, client: RoomClient, cb: { hud: () => void; fx?: (kind: ConnectFxKind, index: number) => void }) {
    this.round = round;
    this.seed = seed;
    this.meIsHost = meIsHost;
    this.myColor = meIsHost ? 'r' : 'g';
    this.oppColor = meIsHost ? 'g' : 'r';
    this.client = client;
    this.cb = cb;
    this.loadLevel(0);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'connect') return;
      if (msg.data.r !== this.round) return;
      this.handleMessage(msg.kind, msg.data);
    });
  }

  private loadLevel(level: number): void {
    const cfg = CONNECT_LEVELS[Math.max(0, Math.min(CONNECT_TOTAL_LEVELS - 1, level))];
    this.level = level;
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.win = cfg.win;
    this.board = Array.from({ length: cfg.cols * cfg.rows }, () => null);
    this.placedAt = Array.from({ length: cfg.cols * cfg.rows }, () => 0);
    this.heights = Array.from({ length: cfg.cols }, () => 0);
    this.winLine = [];
    this.winner = null;
    this.reason = null;
    this.moves = 0;
    this.lastMove = null;
    this.roundResult = null;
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
    if (this.phase !== 'play' && this.phase !== 'countdown') return;
    if (Number(d.lv) !== this.level) return;
    if (kind === 'drop') {
      if (this.winner) return;
      if (this.phase === 'countdown') this.startPlaying(nowMs);
      if (this.turnColor() === this.myColor) return; // it's my move, a remote drop is stale
      const col = Number(d.col);
      if (!Number.isInteger(col) || col < 0 || col >= this.cols) return;
      if (this.heights[col] >= this.rows) return;
      this.applyDrop(col, this.oppColor, nowMs);
      if (typeof d.b === 'string' && d.b.length === this.cols * this.rows && d.b !== this.boardString()) {
        this.resyncFrom(d.b, nowMs);
      }
      if (this.winner || this.moves >= this.cols * this.rows) {
        this.finishLevel(nowMs);
      } else {
        this.cb.hud();
      }
      return;
    }
    if (kind === 'resign') {
      if (this.winner) return;
      if (this.phase === 'countdown') this.startPlaying(nowMs);
      // 对手认输算我赢下这一局
      this.winner = this.myColor;
      this.reason = 'resign';
      this.finishLevel(nowMs);
    }
  }

  private resyncFrom(text: string, nowMs: number): void {
    const cols = this.cols;
    const rows = this.rows;
    const next = Array.from({ length: cols * rows }, (_, i) => {
      const ch = text[i];
      return ch === 'r' || ch === 'g' ? (ch as ConnectColor) : null;
    });
    for (let i = 0; i < next.length; i += 1) {
      if (next[i] !== this.board[i]) this.placedAt[i] = next[i] ? nowMs : 0;
    }
    this.board = next;
    this.heights = Array.from({ length: cols }, (_, c) => {
      let h = 0;
      for (let r = 0; r < rows; r += 1) if (next[r * cols + c]) h += 1;
      return h;
    });
    this.moves = next.filter(Boolean).length;
    const line = scanWin(next, cols, rows, this.win, -1);
    if (line.length === this.win) {
      this.winner = next[line[0]];
      this.winLine = line;
      this.reason = 'line';
    } else if (this.moves >= cols * rows) {
      this.reason = 'full';
    }
  }

  private applyDrop(col: number, color: ConnectColor, nowMs: number): boolean {
    const cols = this.cols;
    const rows = this.rows;
    const row = this.heights[col];
    if (row >= rows) return false;
    const index = row * cols + col;
    this.board[index] = color;
    this.placedAt[index] = nowMs;
    this.heights[col] = row + 1;
    this.moves += 1;
    this.lastMove = { index, col, row, color, at: nowMs };
    const line = scanWin(this.board, cols, rows, this.win, index);
    if (line.length === this.win) {
      this.winner = color;
      this.winLine = line;
      this.reason = 'line';
    } else if (this.moves >= cols * rows) {
      this.reason = 'full';
    }
    audio.sfx('drop');
    this.cb.fx?.('drop', index);
    return true;
  }

  drop(col: number): void {
    if (this.phase !== 'play' || this.winner) return;
    if (this.turnColor() !== this.myColor) return;
    if (!Number.isInteger(col) || col < 0 || col >= this.cols) return;
    if (this.heights[col] >= this.rows) return;
    const nowMs = this.now();
    this.applyDrop(col, this.myColor, nowMs);
    this.send('drop', { col, b: this.boardString(), n: this.moves, lv: this.level });
    if (this.winner || this.moves >= this.cols * this.rows) {
      this.finishLevel(nowMs);
      return;
    }
    this.cb.hud();
  }

  resign(): void {
    if (this.phase !== 'play' || this.winner) return;
    const nowMs = this.now();
    this.winner = this.oppColor;
    this.reason = 'resign';
    this.send('resign', { n: this.moves, lv: this.level });
    this.finishLevel(nowMs);
  }

  private startPlaying(_nowMs: number): void {
    this.phase = 'play';
    audio.sfx('go');
    this.cb.hud();
  }

  private finishLevel(nowMs: number): void {
    if (this.phase !== 'play') return;
    const mine = this.winner === null ? 'draw' : this.winner === this.myColor ? 'win' : 'lose';
    this.roundResult = mine;
    if (mine === 'win') this.myWins += 1;
    else if (mine === 'lose') this.oppWins += 1;
    this.levelResults.push({
      level: this.level,
      cols: this.cols,
      rows: this.rows,
      win: this.win,
      winner: this.winner,
      reason: this.reason,
      myResult: mine,
      moves: this.moves,
    });
    const matchOver = this.myWins >= CONNECT_WINS_NEEDED || this.oppWins >= CONNECT_WINS_NEEDED || this.level + 1 >= this.totalLevels;
    if (matchOver) {
      this.result = this.myWins > this.oppWins ? 'win' : this.myWins < this.oppWins ? 'lose' : 'draw';
      this.phase = 'over';
      this.overAt = nowMs + 720;
      audio.sfx(this.result === 'win' ? 'win' : this.result === 'lose' ? 'lose' : 'ding');
      this.cb.fx?.('over', -1);
      this.cb.hud();
      return;
    }
    this.phase = 'reveal';
    this.revealStart = nowMs;
    audio.sfx(mine === 'win' ? 'match' : mine === 'lose' ? 'mismatch' : 'ding');
    this.cb.fx?.('reveal', -1);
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
      const secLeft = Math.ceil((CONNECT_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= CONNECT_COUNTDOWN_MS) this.startPlaying(nowMs);
      return;
    }
    if (this.phase === 'reveal' && nowMs - this.revealStart >= CONNECT_REVEAL_MS) {
      this.loadLevel(this.level + 1);
      this.phase = 'countdown';
      this.countdownStart = 0;
      this.lastBeep = -1;
      audio.sfx('whoosh');
      this.cb.hud();
    }
  }

  levelTitle(level = this.level): string {
    const cfg = CONNECT_LEVELS[Math.max(0, Math.min(CONNECT_TOTAL_LEVELS - 1, level))];
    return cfg.title;
  }

  levelHint(level = this.level): string {
    const cfg = CONNECT_LEVELS[Math.max(0, Math.min(CONNECT_TOTAL_LEVELS - 1, level))];
    return cfg.hint;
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
      level: this.level,
      totalLevels: this.totalLevels,
      cols: this.cols,
      rows: this.rows,
      win: this.win,
      levelTitle: this.levelTitle(),
      levelHint: this.levelHint(),
      revealLeftMs: this.phase === 'reveal' ? Math.max(0, CONNECT_REVEAL_MS - (nowMs - this.revealStart)) : 0,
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
      roundResult: this.roundResult,
      myWins: this.myWins,
      oppWins: this.oppWins,
      levelResults: this.levelResults.map((r) => ({ ...r })),
      result: this.result,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
    };
  }
}

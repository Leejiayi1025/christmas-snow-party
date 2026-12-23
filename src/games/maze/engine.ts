import { audio } from '../../lib/audio';
import { mulberry32 } from '../../lib/prng';
import type { RoomClient } from '../../net/room';
import { RaceEngine, type RaceBaseHud, type RaceCallbacks } from '../race/RaceEngine';

export const MAZE_LEVELS = 6;

export interface MazeStar {
  r: number;
  c: number;
  got: boolean;
}

export interface MazeHud extends RaceBaseHud {
  cols: number;
  rows: number;
  /** right[r][c] = wall between (r,c) and (r,c+1) */
  right: boolean[][];
  /** down[r][c] = wall between (r,c) and (r+1,c) */
  down: boolean[][];
  player: { r: number; c: number };
  exit: { r: number; c: number };
  stars: MazeStar[];
  starsGot: number;
  moves: number;
  gridRev: number;
}

function mazeSize(level: number): { cols: number; rows: number } {
  const n = 5 + level;
  return { cols: n, rows: n };
}

export class MazeEngine extends RaceEngine {
  cols = 5;
  rows = 5;
  right: boolean[][] = [];
  down: boolean[][] = [];
  player = { r: 0, c: 0 };
  exit = { r: 4, c: 4 };
  stars: MazeStar[] = [];
  starsGot = 0;
  moves = 0;
  gridRev = 0;
  private startDist = 1;

  constructor(round: number, seed: number, client: RoomClient, cb: RaceCallbacks) {
    super('maze', round, seed, client, cb, {
      levels: MAZE_LEVELS,
      introMs: 2000,
      revealMs: 2500,
      levelMs: (lv) => 32000 + lv * 5000,
      title: (lv) => `第 ${lv + 1} 关 · ${5 + lv}×${5 + lv} 雪夜迷宫`,
      hint: (lv) => (lv === 0 ? '用方向键 / 滑动走到出口，顺路收集 ❄ 雪花加分！' : '雪花越多分越高，但别让 TA 先到出口～'),
    });
    // Build level 0 right away so the board is drawable during the opening countdown.
    this.prepareLevel(0);
  }

  protected prepareLevel(level: number): void {
    const { cols, rows } = mazeSize(level);
    this.cols = cols;
    this.rows = rows;
    const rng = mulberry32((this.seed ^ (0x6d2b79f5 + level * 0x9e3779b1)) >>> 0);
    const right = Array.from({ length: rows }, () => Array.from({ length: cols }, () => true));
    const down = Array.from({ length: rows }, () => Array.from({ length: cols }, () => true));
    const visited = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
    const stack: Array<[number, number]> = [[0, 0]];
    visited[0][0] = true;
    while (stack.length > 0) {
      const [r, c] = stack[stack.length - 1];
      const dirs: Array<[number, number]> = [];
      if (r > 0 && !visited[r - 1][c]) dirs.push([-1, 0]);
      if (r < rows - 1 && !visited[r + 1][c]) dirs.push([1, 0]);
      if (c > 0 && !visited[r][c - 1]) dirs.push([0, -1]);
      if (c < cols - 1 && !visited[r][c + 1]) dirs.push([0, 1]);
      if (dirs.length === 0) {
        stack.pop();
        continue;
      }
      const [dr, dc] = dirs[Math.floor(rng() * dirs.length)];
      const nr = r + dr;
      const nc = c + dc;
      if (dr === 1) down[r][c] = false;
      else if (dr === -1) down[nr][nc] = false;
      else if (dc === 1) right[r][c] = false;
      else right[nr][nc] = false;
      visited[nr][nc] = true;
      stack.push([nr, nc]);
    }
    // knock down a few extra walls so the maze has loops and alternate routes
    const extra = Math.floor(cols * rows * 0.09);
    for (let k = 0; k < extra; k += 1) {
      const r = Math.floor(rng() * rows);
      const c = Math.floor(rng() * cols);
      if (rng() < 0.5 && c < cols - 1) right[r][c] = false;
      else if (r < rows - 1) down[r][c] = false;
    }
    this.right = right;
    this.down = down;

    // BFS distances from start
    const dist = this.bfs(0, 0);
    let far = { r: rows - 1, c: cols - 1 };
    let farD = -1;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (dist[r][c] > farD) {
          farD = dist[r][c];
          far = { r, c };
        }
      }
    }
    this.exit = far;
    this.startDist = Math.max(1, farD);

    // stars: pick 2-4 cells far from start and not the exit
    const starCount = Math.min(4, 2 + Math.floor(level / 2));
    const candidates: Array<{ r: number; c: number; d: number }> = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if ((r === 0 && c === 0) || (r === far.r && c === far.c)) continue;
        if (dist[r][c] >= Math.max(2, Math.floor(farD * 0.3))) candidates.push({ r, c, d: dist[r][c] });
      }
    }
    // shuffle deterministically
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    this.stars = candidates.slice(0, starCount).map((s) => ({ r: s.r, c: s.c, got: false }));
    this.player = { r: 0, c: 0 };
    this.starsGot = 0;
    this.moves = 0;
    this.gridRev += 1;
  }

  private bfs(sr: number, sc: number): number[][] {
    const dist = Array.from({ length: this.rows }, () => Array.from({ length: this.cols }, () => -1));
    const q: Array<[number, number]> = [[sr, sc]];
    dist[sr][sc] = 0;
    for (let head = 0; head < q.length; head += 1) {
      const [r, c] = q[head];
      const d = dist[r][c];
      if (r > 0 && !this.down[r - 1][c] && dist[r - 1][c] < 0) {
        dist[r - 1][c] = d + 1;
        q.push([r - 1, c]);
      }
      if (r < this.rows - 1 && !this.down[r][c] && dist[r + 1][c] < 0) {
        dist[r + 1][c] = d + 1;
        q.push([r + 1, c]);
      }
      if (c > 0 && !this.right[r][c - 1] && dist[r][c - 1] < 0) {
        dist[r][c - 1] = d + 1;
        q.push([r, c - 1]);
      }
      if (c < this.cols - 1 && !this.right[r][c] && dist[r][c + 1] < 0) {
        dist[r][c + 1] = d + 1;
        q.push([r, c + 1]);
      }
    }
    return dist;
  }

  move(dr: number, dc: number): boolean {
    if (this.phase !== 'play' || this.myFin) return false;
    const nowMs = this.now();
    if (nowMs >= this.playDeadline) return false;
    const { r, c } = this.player;
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) return false;
    if (dr === 1 && this.down[r][c]) return false;
    if (dr === -1 && this.down[nr][nc]) return false;
    if (dc === 1 && this.right[r][c]) return false;
    if (dc === -1 && this.right[nr][nc]) return false;
    this.player = { r: nr, c: nc };
    this.moves += 1;
    audio.sfx('tap');
    const star = this.stars.find((s) => !s.got && s.r === nr && s.c === nc);
    if (star) {
      star.got = true;
      this.starsGot += 1;
      audio.sfx('pickup');
    }
    if (nr === this.exit.r && nc === this.exit.c) {
      this.finishLevel(this.starsGot * 10, { detail: `${this.starsGot}❄` });
      return true;
    }
    const dist = this.bfs(nr, nc);
    const d = dist[this.exit.r][this.exit.c];
    if (d >= 0) this.sendProg(Math.max(0, Math.min(0.96, 1 - d / this.startDist)), nowMs);
    this.refreshHud();
    return true;
  }

  protected onDeadline(nowMs: number): void {
    if (!this.myFin) this.finishLevel(this.starsGot * 10, { ms: nowMs - this.playStart, detail: `${this.starsGot}❄` });
  }

  hudState(): MazeHud {
    return {
      ...this.baseHud(),
      cols: this.cols,
      rows: this.rows,
      right: this.right,
      down: this.down,
      player: { ...this.player },
      exit: { ...this.exit },
      stars: this.stars.map((s) => ({ ...s })),
      starsGot: this.starsGot,
      moves: this.moves,
      gridRev: this.gridRev,
    };
  }
}

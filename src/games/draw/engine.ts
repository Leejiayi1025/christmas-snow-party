import { DRAW_EASY, DRAW_HARD, DRAW_MEDIUM, type DrawWord } from '../../data/drawWords';
import { audio } from '../../lib/audio';
import { clamp, mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const DRAW_ROUNDS = 4;
export const DRAW_COUNTDOWN_MS = 3000;
export const DRAW_PICK_MS = 15000;
export const DRAW_DRAW_MS = 75000;
export const DRAW_REVEAL_MS = 3800;
export const DRAW_HINT_MS = 36000;
export const DRAW_MAX_POINTS = 520;
export const DRAW_MAX_STROKES = 260;
export const DRAW_COORD = 1000;

export const DRAW_COLORS: Array<{ key: string; value: string; name: string }> = [
  { key: 'c0', value: '#24304d', name: '墨黑' },
  { key: 'c1', value: '#e8453c', name: '圣诞红' },
  { key: 'c2', value: '#ff8a2b', name: '橘子橙' },
  { key: 'c3', value: '#f2b705', name: '闪光黄' },
  { key: 'c4', value: '#1fa86b', name: '松树绿' },
  { key: 'c5', value: '#2f7df6', name: '冰川蓝' },
  { key: 'c6', value: '#8b5cf6', name: '星空紫' },
  { key: 'c7', value: '#a8653a', name: '姜饼棕' },
];
export const DRAW_SIZE_VALUES = [9, 17, 30] as const;
export const DRAW_PAPER = '#fffaf0';

export type DrawOption = DrawWord;

export interface DrawStroke {
  /** color key: 'c0'..'c7' or 'e' for eraser */
  c: string;
  /** brush size index 0..2 */
  s: number;
  /** flat normalized coordinates [x0, y0, x1, y1, ...] in 0..1000 */
  pts: number[];
}

export interface DrawGuessBubble {
  id: number;
  text: string;
  fromMe: boolean;
}

export interface DrawRoundResult {
  q: number;
  word: string;
  guessed: boolean;
  reason: 'ok' | 'timeout' | 'skip';
  ms: number | null;
  drawerIsMe: boolean;
}

export interface DrawHudState {
  phase: 'countdown' | 'pick' | 'draw' | 'reveal' | 'over';
  countdownLabel: string;
  q: number;
  total: number;
  drawerIsMe: boolean;
  options: DrawOption[];
  pickIndex: number | null;
  pickTimeLeftMs: number;
  word: string | null;
  /** masked characters for the guesser (e.g. ['?', '?', '?']) */
  mask: string[];
  hintOn: boolean;
  elapsedMs: number;
  timeLeftMs: number;
  reveal: DrawRoundResult | null;
  results: DrawRoundResult[];
  guessedCount: number;
  rev: number;
  strokeCount: number;
  guesses: DrawGuessBubble[];
  bestMs: number | null;
  avgMs: number | null;
  overVisible: boolean;
}

function buildRoundOptions(seed: number): DrawOption[][] {
  const rng = mulberry32((seed ^ 0xd4a7c0de) >>> 0);
  const easy = shuffled(DRAW_EASY, rng);
  const medium = shuffled(DRAW_MEDIUM, rng);
  const hard = shuffled(DRAW_HARD, rng);
  const out: DrawOption[][] = [];
  for (let r = 0; r < DRAW_ROUNDS; r += 1) {
    out.push([
      { word: easy[r % easy.length], level: 0 },
      { word: medium[r % medium.length], level: 1 },
      { word: hard[r % hard.length], level: 2 },
    ]);
  }
  return out;
}

export function normalizeGuess(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。,.!！?？、~～…'"“”‘’·\-—_]/g, '');
}

interface Callbacks {
  hud: () => void;
}

interface LocalStroke {
  index: number;
  key: string;
  size: number;
  pts: number[];
  sent: number;
  lastSentAt: number;
}

export class DrawEngine {
  readonly round: number;
  readonly seed: number;
  readonly meId: string;
  readonly meIsHost: boolean;
  readonly roundOptions: DrawOption[][];
  readonly results: DrawRoundResult[] = [];

  phase: 'countdown' | 'pick' | 'draw' | 'reveal' | 'over' = 'countdown';
  q = 0;
  countdownStart = 0;
  pickStart = 0;
  pickDeadline = 0;
  drawStart = 0;
  drawDeadline = 0;
  revealStart = 0;
  overAt = 0;
  pickIndex: number | null = null;
  word: string | null = null;
  reveal: DrawRoundResult | null = null;
  strokes: DrawStroke[] = [];
  rev = 0;
  guesses: DrawGuessBubble[] = [];
  guessedCount = 0;
  localStroke: LocalStroke | null = null;

  private lastBeep = -1;
  private lastGuessAt = 0;
  private lastGuessText = '';
  private bubbleSeq = 0;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: Callbacks;

  constructor(round: number, seed: number, meId: string, meIsHost: boolean, client: RoomClient, cb: Callbacks) {
    this.round = round;
    this.seed = seed;
    this.meId = meId;
    this.meIsHost = meIsHost;
    this.client = client;
    this.cb = cb;
    this.roundOptions = buildRoundOptions(seed);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'draw') return;
      if (msg.data.r !== this.round) return;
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
    this.client.sendGame('draw', kind, { ...data, r: this.round });
  }

  /** Host draws rounds 1 & 3, guest draws rounds 2 & 4. */
  drawerIsMeAt(q: number): boolean {
    return (q % 2 === 0) === this.meIsHost;
  }

  /* ───────────────────────── main loop ───────────────────────── */

  step(rawDt: number, nowMs = this.now()): void {
    if (this.disposed) return;
    void rawDt;
    if (this.phase === 'countdown') {
      if (this.countdownStart === 0) {
        this.countdownStart = nowMs;
        this.cb.hud();
      }
      const elapsed = nowMs - this.countdownStart;
      const secLeft = Math.ceil((DRAW_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= DRAW_COUNTDOWN_MS) {
        audio.sfx('go');
        this.beginPick(nowMs, false);
      }
      return;
    }
    if (this.phase === 'pick') {
      if (this.drawerIsMeAt(this.q) && this.pickIndex === null && nowMs >= this.pickDeadline) {
        // drawer ran out of time: auto-pick the easiest word
        this.pick(0, nowMs);
      }
      return;
    }
    if (this.phase === 'draw') {
      if (nowMs >= this.drawDeadline) {
        this.finishRound(false, 'timeout', null, nowMs);
      }
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= DRAW_REVEAL_MS) {
        if (this.q + 1 >= DRAW_ROUNDS) {
          this.phase = 'over';
          this.reveal = null;
          this.overAt = nowMs + 320;
          this.cb.hud();
        } else {
          this.q += 1;
          this.beginPick(nowMs, true);
        }
      }
    }
  }

  private beginPick(nowMs: number, tick: boolean): void {
    this.phase = 'pick';
    this.pickIndex = null;
    this.word = null;
    this.reveal = null;
    this.strokes = [];
    this.guesses = [];
    this.localStroke = null;
    this.rev += 1;
    this.pickStart = nowMs;
    this.pickDeadline = nowMs + DRAW_PICK_MS;
    if (tick) audio.sfx('tick');
    this.cb.hud();
  }

  /* ───────────────────────── picking a word ───────────────────────── */

  pick(index: number, nowMs = this.now()): void {
    if (this.phase !== 'pick') return;
    if (!this.drawerIsMeAt(this.q)) return;
    if (this.pickIndex !== null) return;
    if (!Number.isInteger(index) || index < 0 || index >= this.roundOptions[this.q].length) return;
    const opt = this.roundOptions[this.q][index];
    this.pickIndex = index;
    this.word = opt.word;
    this.send('pick', { q: this.q, i: index, w: opt.word });
    this.startDraw(nowMs, true);
  }

  private startDraw(nowMs: number, mine: boolean): void {
    this.phase = 'draw';
    this.strokes = [];
    this.guesses = [];
    this.localStroke = null;
    this.rev += 1;
    this.drawStart = nowMs;
    this.drawDeadline = nowMs + DRAW_DRAW_MS;
    audio.sfx(mine ? 'select' : 'tick');
    this.cb.hud();
  }

  private handlePick(d: Record<string, unknown>): void {
    if (this.drawerIsMeAt(this.q)) return;
    if (this.phase === 'countdown') {
      // partner's countdown finished first and they already picked a word — catch up immediately
      this.beginPick(this.now(), false);
    }
    if (this.phase !== 'pick') return;
    const q = Number(d.q);
    if (q !== this.q) return;
    const i = Number(d.i);
    if (!Number.isInteger(i) || i < 0 || i >= this.roundOptions[this.q].length) return;
    if (this.pickIndex !== null) return;
    const opt = this.roundOptions[this.q][i];
    this.pickIndex = i;
    this.word = opt.word;
    this.startDraw(this.now(), false);
  }

  /* ───────────────────────── drawing ───────────────────────── */

  canDraw(): boolean {
    return this.phase === 'draw' && this.drawerIsMeAt(this.q);
  }

  beginStroke(c: string, s: number, x: number, y: number, nowMs = this.now()): void {
    if (!this.canDraw() || this.localStroke) return;
    if (this.strokes.length >= DRAW_MAX_STROKES) return;
    const nx = clamp(Math.round(x), 0, DRAW_COORD);
    const ny = clamp(Math.round(y), 0, DRAW_COORD);
    const stroke: DrawStroke = { c, s: clamp(Math.round(s), 0, 2), pts: [nx, ny] };
    this.strokes.push(stroke);
    this.localStroke = { index: this.strokes.length - 1, key: c, size: stroke.s, pts: stroke.pts, sent: 0, lastSentAt: nowMs };
    this.rev += 1;
    this.sendPenChunk(false, nowMs);
    this.cb.hud();
  }

  addPoint(x: number, y: number, nowMs = this.now()): boolean {
    const ls = this.localStroke;
    if (!ls || !this.canDraw()) return false;
    const nx = clamp(Math.round(x), 0, DRAW_COORD);
    const ny = clamp(Math.round(y), 0, DRAW_COORD);
    const n = ls.pts.length;
    if (n >= 2 && ls.pts[n - 2] === nx && ls.pts[n - 1] === ny) return false;
    if (ls.pts.length / 2 >= DRAW_MAX_POINTS) return false;
    // skip points that are too close together to keep payloads tiny
    if (n >= 2) {
      const dx = nx - ls.pts[n - 2];
      const dy = ny - ls.pts[n - 1];
      if (dx * dx + dy * dy < 12) return false;
    }
    ls.pts.push(nx, ny);
    const pending = (ls.pts.length - ls.sent) / 2;
    if (pending >= 5 || nowMs - ls.lastSentAt >= 80) {
      this.sendPenChunk(true, nowMs);
    }
    return true;
  }

  endStroke(nowMs = this.now()): void {
    const ls = this.localStroke;
    if (!ls) return;
    this.sendPenChunk(false, nowMs);
    this.localStroke = null;
    this.cb.hud();
  }

  private sendPenChunk(more: boolean, nowMs: number): void {
    const ls = this.localStroke;
    if (!ls) return;
    const flat = ls.pts.slice(ls.sent);
    if (flat.length === 0 && more) return;
    const points: number[][] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
    ls.sent = ls.pts.length;
    ls.lastSentAt = nowMs;
    this.send('pen', { q: this.q, i: ls.index, c: ls.key, s: ls.size, p: points, more: more ? 1 : 0 });
  }

  private handlePen(d: Record<string, unknown>): void {
    if (this.phase !== 'draw' || this.drawerIsMeAt(this.q)) return;
    if (Number(d.q) !== this.q) return;
    const i = Number(d.i);
    if (!Number.isInteger(i) || i < 0 || i >= DRAW_MAX_STROKES) return;
    const key = typeof d.c === 'string' && /^c[0-7]$/.test(d.c) ? d.c : d.c === 'e' ? 'e' : null;
    const size = Number(d.s);
    if (key === null || !Number.isInteger(size) || size < 0 || size > 2) return;
    const raw = Array.isArray(d.p) ? d.p : [];
    const flat: number[] = [];
    for (const pair of raw) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const px = Number(pair[0]);
      const py = Number(pair[1]);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      flat.push(clamp(Math.round(px), 0, DRAW_COORD), clamp(Math.round(py), 0, DRAW_COORD));
    }
    if (i > this.strokes.length) return; // out-of-order chunk for a stroke we never saw
    if (i === this.strokes.length) {
      if (this.strokes.length >= DRAW_MAX_STROKES) return;
      this.strokes.push({ c: key, s: size, pts: [] });
    }
    const stroke = this.strokes[i];
    stroke.c = key;
    stroke.s = size;
    const room = DRAW_MAX_POINTS * 2 - stroke.pts.length;
    if (room > 0 && flat.length > 0) stroke.pts.push(...flat.slice(0, room));
    this.rev += 1;
    this.cb.hud();
  }

  undo(nowMs = this.now()): void {
    if (!this.canDraw()) return;
    if (this.localStroke) this.endStroke(nowMs);
    if (this.strokes.length === 0) return;
    this.strokes.pop();
    this.send('undo', { q: this.q, to: this.strokes.length });
    this.rev += 1;
    audio.sfx('back');
    this.cb.hud();
  }

  clear(nowMs = this.now()): void {
    if (!this.canDraw()) return;
    if (this.localStroke) this.endStroke(nowMs);
    if (this.strokes.length === 0) return;
    this.strokes = [];
    this.send('clear', { q: this.q });
    this.rev += 1;
    audio.sfx('back');
    this.cb.hud();
  }

  private handleUndo(d: Record<string, unknown>): void {
    if (this.phase !== 'draw' || this.drawerIsMeAt(this.q)) return;
    if (Number(d.q) !== this.q) return;
    const to = Number(d.to);
    if (!Number.isInteger(to) || to < 0) return;
    if (to < this.strokes.length) this.strokes.length = to;
    this.rev += 1;
    this.cb.hud();
  }

  private handleClear(d: Record<string, unknown>): void {
    if (this.phase !== 'draw' || this.drawerIsMeAt(this.q)) return;
    if (Number(d.q) !== this.q) return;
    this.strokes = [];
    this.rev += 1;
    this.cb.hud();
  }

  /* ───────────────────────── guessing ───────────────────────── */

  /** Guesser submits a text guess. Returns 'correct' | 'wrong' | 'ignored'. */
  submitGuess(text: string, nowMs = this.now()): 'correct' | 'wrong' | 'ignored' {
    if (this.phase !== 'draw' || this.drawerIsMeAt(this.q) || !this.word) return 'ignored';
    const raw = text.trim().slice(0, 16);
    const norm = normalizeGuess(raw);
    if (!norm) return 'ignored';
    if (nowMs - this.lastGuessAt < 280 && norm === this.lastGuessText) return 'ignored';
    this.lastGuessAt = nowMs;
    this.lastGuessText = norm;
    if (norm === normalizeGuess(this.word)) {
      const ms = Math.max(0, nowMs - this.drawStart);
      this.send('ok', { q: this.q, ms: Math.round(ms) });
      this.finishRound(true, 'ok', ms, nowMs);
      return 'correct';
    }
    this.pushBubble(raw, true);
    this.send('wrong', { q: this.q, text: raw });
    audio.sfx('mismatch');
    this.cb.hud();
    return 'wrong';
  }

  skip(nowMs = this.now()): void {
    if (this.phase !== 'draw') return;
    if (this.drawerIsMeAt(this.q) && this.localStroke) this.endStroke(nowMs);
    this.send('skip', { q: this.q });
    this.finishRound(false, 'skip', null, nowMs);
  }

  private pushBubble(text: string, fromMe: boolean): void {
    this.bubbleSeq += 1;
    this.guesses.push({ id: this.bubbleSeq, text: text.slice(0, 16), fromMe });
    if (this.guesses.length > 4) this.guesses.shift();
  }

  private handleWrong(d: Record<string, unknown>): void {
    if (this.phase !== 'draw' || !this.drawerIsMeAt(this.q)) return;
    if (Number(d.q) !== this.q) return;
    const text = typeof d.text === 'string' ? d.text.trim().slice(0, 16) : '';
    if (!text) return;
    this.pushBubble(text, false);
    audio.sfx('mismatch');
    this.cb.hud();
  }

  private handleOk(d: Record<string, unknown>): void {
    if (this.phase !== 'draw' || !this.drawerIsMeAt(this.q)) return;
    if (Number(d.q) !== this.q) return;
    const raw = Number(d.ms);
    const ms = Number.isFinite(raw) ? clamp(raw, 0, DRAW_DRAW_MS) : null;
    this.finishRound(true, 'ok', ms, this.now());
  }

  private handleSkip(d: Record<string, unknown>): void {
    if (this.phase !== 'draw') return;
    if (Number(d.q) !== this.q) return;
    this.finishRound(false, 'skip', null, this.now());
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    switch (kind) {
      case 'pick':
        this.handlePick(d);
        break;
      case 'pen':
        this.handlePen(d);
        break;
      case 'undo':
        this.handleUndo(d);
        break;
      case 'clear':
        this.handleClear(d);
        break;
      case 'wrong':
        this.handleWrong(d);
        break;
      case 'ok':
        this.handleOk(d);
        break;
      case 'skip':
        this.handleSkip(d);
        break;
      default:
        break;
    }
  }

  private finishRound(guessed: boolean, reason: DrawRoundResult['reason'], ms: number | null, nowMs: number): void {
    if (this.phase !== 'draw' || !this.word) return;
    const result: DrawRoundResult = {
      q: this.q,
      word: this.word,
      guessed,
      reason,
      ms: guessed && ms !== null ? Math.round(ms) : null,
      drawerIsMe: this.drawerIsMeAt(this.q),
    };
    this.localStroke = null;
    this.reveal = result;
    this.results.push(result);
    this.results.sort((a, b) => a.q - b.q);
    if (guessed) this.guessedCount += 1;
    this.phase = 'reveal';
    this.revealStart = nowMs;
    audio.sfx(guessed ? 'match' : reason === 'skip' ? 'back' : 'mismatch');
    this.cb.hud();
  }

  /* ───────────────────────── view state ───────────────────────── */

  hudState(): DrawHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((DRAW_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    const options = this.roundOptions[this.q] ?? [];
    const elapsedMs = this.phase === 'draw' ? Math.max(0, nowMs - this.drawStart) : 0;
    const hintOn = elapsedMs >= DRAW_HINT_MS;
    const mask: string[] = [];
    if (this.word) {
      const chars = Array.from(this.word);
      for (let i = 0; i < chars.length; i += 1) {
        const show = this.phase !== 'draw' || (hintOn && i === 0);
        mask.push(show || this.drawerIsMeAt(this.q) ? chars[i] : '?');
      }
    }
    const times = this.results.filter((r) => r.guessed && r.ms !== null).map((r) => r.ms as number);
    const bestMs = times.length ? Math.min(...times) : null;
    const avgMs = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
    const timeLeftMs = this.phase === 'draw' ? Math.max(0, this.drawDeadline - nowMs) : 0;
    return {
      phase: this.phase,
      countdownLabel,
      q: this.q,
      total: DRAW_ROUNDS,
      drawerIsMe: this.drawerIsMeAt(this.q),
      options,
      pickIndex: this.pickIndex,
      pickTimeLeftMs: this.phase === 'pick' ? Math.max(0, this.pickDeadline - nowMs) : 0,
      word: this.word,
      mask,
      hintOn,
      elapsedMs,
      timeLeftMs,
      reveal: this.reveal,
      results: this.results,
      guessedCount: this.guessedCount,
      rev: this.rev,
      strokeCount: this.strokes.length,
      guesses: this.guesses.slice(),
      bestMs,
      avgMs,
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
    };
  }

  roundCountWord(): string {
    return `${DRAW_ROUNDS}`;
  }
}

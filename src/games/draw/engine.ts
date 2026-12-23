import { DRAW_CATEGORIES, DRAW_LEVELS, type DrawCategory, type DrawWord } from '../../data/drawWords';
import { audio } from '../../lib/audio';
import { clamp, mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const DRAW_ROUNDS = 6;
export const DRAW_COUNTDOWN_MS = 3000;
export const DRAW_PICK_MS = 20000;
export const DRAW_DRAW_MS = 65000;
export const DRAW_REVEAL_MS = 3800;
export const DRAW_HINT_TIMES = [24000, 40000, 54000] as const;
export const DRAW_HINT_MS = DRAW_HINT_TIMES[0];
export const DRAW_MAX_STROKES = 260;
export const DRAW_MAX_POINTS = 320;
export const DRAW_COORD = 1000;
export const DRAW_MAX_SCORE = DRAW_ROUNDS * 20;
export const DRAW_CUSTOM_MIN = 2;
export const DRAW_CUSTOM_MAX = 12;

export const DRAW_COLORS: Array<{ key: string; value: string; name: string }> = [
  { key: 'c0', value: '#24304d', name: '墨黑' },
  { key: 'c1', value: '#e8453c', name: '圣诞红' },
  { key: 'c2', value: '#ff8a2b', name: '橘子橙' },
  { key: 'c3', value: '#f2b705', name: '闪光黄' },
  { key: 'c4', value: '#1fa86b', name: '松树绿' },
  { key: 'c5', value: '#2f7df6', name: '冰川蓝' },
  { key: 'c6', value: '#8b5cf6', name: '星空紫' },
  { key: 'c7', value: '#a8653a', name: '姜饼棕' },
  { key: 'c8', value: '#ff6fa5', name: '樱花粉' },
  { key: 'c9', value: '#0ea5a5', name: '极光青' },
  { key: 'c10', value: '#ffffff', name: '雪白' },
  { key: 'c11', value: '#f5c9a3', name: '肤色' },
];
export const DRAW_COLOR_KEYS = new Set(DRAW_COLORS.map((c) => c.key));
export const DRAW_SIZE_VALUES = [9, 17, 30] as const;
export const DRAW_PAPER = '#fffaf0';

export type DrawOption = DrawWord;

export interface DrawStroke {
  /** color key: 'c0'..'c11' or 'e' for eraser */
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
  /** close to the answer but not exact */
  near?: boolean;
}

export interface DrawRoundResult {
  q: number;
  word: string;
  guessed: boolean;
  reason: 'ok' | 'timeout' | 'skip';
  ms: number | null;
  drawerIsMe: boolean;
  pts: number;
  categoryName: string;
  hintStage: number;
}

export interface DrawGalleryItem {
  q: number;
  word: string;
  guessed: boolean;
  pts: number;
  drawerIsMe: boolean;
  categoryName: string;
  strokes: DrawStroke[];
}

export interface DrawHudState {
  phase: 'countdown' | 'pick' | 'draw' | 'reveal' | 'over';
  countdownLabel: string;
  q: number;
  total: number;
  drawerIsMe: boolean;
  categoryName: string;
  categoryEmoji: string;
  options: DrawOption[];
  pickIndex: number | null;
  pickTimeLeftMs: number;
  word: string | null;
  /** masked characters for the guesser (e.g. ['?', '?', '?']) */
  mask: string[];
  hintStage: number;
  hintOn: boolean;
  nextHintMs: number;
  elapsedMs: number;
  timeLeftMs: number;
  reveal: DrawRoundResult | null;
  results: DrawRoundResult[];
  gallery: DrawGalleryItem[];
  guessedCount: number;
  totalScore: number;
  maxScore: number;
  rev: number;
  strokeCount: number;
  guesses: DrawGuessBubble[];
  bestMs: number | null;
  avgMs: number | null;
  overVisible: boolean;
}

function buildRoundPlan(seed: number): { categories: DrawCategory[]; options: DrawOption[][] } {
  const rng = mulberry32((seed ^ 0xd4a7c0de) >>> 0);
  const categories = shuffled(DRAW_CATEGORIES, rng).slice(0, DRAW_ROUNDS);
  const used = new Set<string>();
  const options: DrawOption[][] = [];
  for (const cat of categories) {
    const picks: DrawOption[] = [];
    const pools = [cat.easy, cat.medium, cat.hard];
    for (let lvl = 0; lvl < 3; lvl += 1) {
      const pool = shuffled(pools[lvl], rng);
      const word = pool.find((w) => !used.has(w)) ?? pool[0] ?? '礼物';
      used.add(word);
      picks.push({ word, level: lvl as 0 | 1 | 2 });
    }
    options.push(picks);
  }
  return { categories, options };
}

export function normalizeGuess(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。,.!！?？、~～…'"“”‘’·\-—_]/g, '');
}

/** Keep only CJK / letters / digits / spaces so the custom word stays guessable. */
export function sanitizeCustomWord(text: string): string {
  return text
    .replace(/[^\u4e00-\u9fffA-Za-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, DRAW_CUSTOM_MAX);
}

function isNearGuess(norm: string, answer: string): boolean {
  if (!norm || !answer || norm === answer) return false;
  if (answer.includes(norm) || norm.includes(answer)) return true;
  if (norm.length !== answer.length) return false;
  let diff = 0;
  for (let i = 0; i < norm.length; i += 1) if (norm[i] !== answer[i]) diff += 1;
  return diff <= 1;
}

/** Which character positions are revealed for a word of `len` chars at hint stage 0..3. */
export function revealedIndices(len: number, stage: number): number[] {
  if (stage <= 0 || len <= 1) return [];
  const count = Math.min(stage, len - 1);
  const order = [0, len - 1];
  for (let i = 1; i < len - 1; i += 1) order.push(i);
  return order.slice(0, count);
}

export function scoreForMs(ms: number): number {
  const remain = clamp(1 - ms / DRAW_DRAW_MS, 0, 1);
  return 10 + Math.round(remain * 10);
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
  readonly roundCategories: DrawCategory[];
  readonly roundOptions: DrawOption[][];
  readonly results: DrawRoundResult[] = [];
  readonly gallery: DrawGalleryItem[] = [];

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
  roundCustom: boolean[] = [];
  reveal: DrawRoundResult | null = null;
  strokes: DrawStroke[] = [];
  rev = 0;
  guesses: DrawGuessBubble[] = [];
  guessedCount = 0;
  totalScore = 0;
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
    const plan = buildRoundPlan(seed);
    this.roundCategories = plan.categories;
    this.roundOptions = plan.options;
    this.roundCustom = Array.from({ length: DRAW_ROUNDS }, () => false);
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

  /** Host draws rounds 1, 3, 5; guest draws rounds 2, 4, 6. */
  drawerIsMeAt(q: number): boolean {
    return (q % 2 === 0) === this.meIsHost;
  }

  categoryAt(q = this.q): { name: string; emoji: string } {
    if (this.roundCustom[q] || this.pickIndex === -1) return { name: '自定义出词', emoji: '✍️' };
    const cat = this.roundCategories[q];
    return { name: cat.name, emoji: cat.emoji };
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
    this.roundCustom[this.q] = false;
    this.word = opt.word;
    this.send('pick', { q: this.q, i: index });
    this.startDraw(nowMs, true);
  }

  /** Drawer types their own word (2–12 chars). Returns false when rejected. */
  pickCustom(text: string, nowMs = this.now()): boolean {
    if (this.phase !== 'pick' || !this.drawerIsMeAt(this.q) || this.pickIndex !== null) return false;
    const clean = sanitizeCustomWord(text);
    if (Array.from(clean).length < DRAW_CUSTOM_MIN) return false;
    this.pickIndex = -1;
    this.roundCustom[this.q] = true;
    this.word = clean;
    this.send('pick', { q: this.q, i: -1, w: clean });
    this.startDraw(nowMs, true);
    return true;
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
    if (this.pickIndex !== null) return;
    const i = Number(d.i);
    if (i === -1) {
      if (typeof d.w !== 'string') return;
      const clean = sanitizeCustomWord(d.w);
      if (Array.from(clean).length < DRAW_CUSTOM_MIN) return;
      this.pickIndex = -1;
      this.roundCustom[this.q] = true;
      this.word = clean;
      this.startDraw(this.now(), false);
      return;
    }
    if (!Number.isInteger(i) || i < 0 || i >= this.roundOptions[this.q].length) return;
    const opt = this.roundOptions[this.q][i];
    this.pickIndex = i;
    this.roundCustom[this.q] = false;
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
    if (!DRAW_COLOR_KEYS.has(c)) c = 'c0';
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
    const key = typeof d.c === 'string' && (DRAW_COLOR_KEYS.has(d.c) || d.c === 'e') ? d.c : null;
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

  hintStageAt(nowMs: number): number {
    if (this.phase !== 'draw') return 0;
    const elapsed = nowMs - this.drawStart;
    let stage = 0;
    for (const t of DRAW_HINT_TIMES) if (elapsed >= t) stage += 1;
    return stage;
  }

  /** Guesser submits a text guess. Returns 'correct' | 'near' | 'wrong' | 'ignored'. */
  submitGuess(text: string, nowMs = this.now()): 'correct' | 'near' | 'wrong' | 'ignored' {
    if (this.phase !== 'draw' || this.drawerIsMeAt(this.q) || !this.word) return 'ignored';
    const raw = text.trim().slice(0, DRAW_CUSTOM_MAX);
    const norm = normalizeGuess(raw);
    if (!norm) return 'ignored';
    if (nowMs - this.lastGuessAt < 280 && norm === this.lastGuessText) return 'ignored';
    this.lastGuessAt = nowMs;
    this.lastGuessText = norm;
    if (norm === normalizeGuess(this.word)) {
      const ms = Math.max(0, Math.round(nowMs - this.drawStart));
      this.send('ok', { q: this.q, ms });
      this.finishRound(true, 'ok', ms, nowMs);
      return 'correct';
    }
    const near = isNearGuess(norm, normalizeGuess(this.word));
    this.pushBubble(raw, true, near);
    this.send('wrong', { q: this.q, text: raw, near: near ? 1 : 0 });
    audio.sfx(near ? 'ding' : 'mismatch');
    this.cb.hud();
    return near ? 'near' : 'wrong';
  }

  skip(nowMs = this.now()): void {
    if (this.phase !== 'draw') return;
    if (this.drawerIsMeAt(this.q) && this.localStroke) this.endStroke(nowMs);
    this.send('skip', { q: this.q });
    this.finishRound(false, 'skip', null, nowMs);
  }

  private pushBubble(text: string, fromMe: boolean, near = false): void {
    this.bubbleSeq += 1;
    this.guesses.push({ id: this.bubbleSeq, text: text.slice(0, DRAW_CUSTOM_MAX), fromMe, near });
    if (this.guesses.length > 5) this.guesses.shift();
  }

  private handleWrong(d: Record<string, unknown>): void {
    if (this.phase !== 'draw' || !this.drawerIsMeAt(this.q)) return;
    if (Number(d.q) !== this.q) return;
    const text = typeof d.text === 'string' ? d.text.trim().slice(0, DRAW_CUSTOM_MAX) : '';
    if (!text) return;
    this.pushBubble(text, false, d.near === 1);
    audio.sfx(d.near === 1 ? 'ding' : 'mismatch');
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
    const pts = guessed && ms !== null ? scoreForMs(ms) : 0;
    const cat = this.categoryAt(this.q);
    const result: DrawRoundResult = {
      q: this.q,
      word: this.word,
      guessed,
      reason,
      ms: guessed && ms !== null ? Math.round(ms) : null,
      drawerIsMe: this.drawerIsMeAt(this.q),
      pts,
      categoryName: cat.name,
      hintStage: this.hintStageAt(nowMs),
    };
    if (this.localStroke) {
      this.sendPenChunk(false, nowMs);
      this.localStroke = null;
    }
    this.gallery.push({
      q: this.q,
      word: this.word,
      guessed,
      pts,
      drawerIsMe: result.drawerIsMe,
      categoryName: cat.name,
      strokes: this.strokes.map((s) => ({ c: s.c, s: s.s, pts: s.pts.slice() })),
    });
    this.reveal = result;
    this.results.push(result);
    this.results.sort((a, b) => a.q - b.q);
    this.gallery.sort((a, b) => a.q - b.q);
    if (guessed) {
      this.guessedCount += 1;
      this.totalScore += pts;
    }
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
    const cat = this.categoryAt(this.q);
    const elapsedMs = this.phase === 'draw' ? Math.max(0, nowMs - this.drawStart) : 0;
    const hintStage = this.phase === 'draw' ? this.hintStageAt(nowMs) : 0;
    const mask: string[] = [];
    if (this.word) {
      const chars = Array.from(this.word);
      const open = this.phase !== 'draw' || this.drawerIsMeAt(this.q) ? chars.map((_, i) => i) : revealedIndices(chars.length, hintStage);
      for (let i = 0; i < chars.length; i += 1) mask.push(open.includes(i) ? chars[i] : '?');
    }
    const nextAt = DRAW_HINT_TIMES.find((t) => elapsedMs < t);
    const nextHintMs = this.phase === 'draw' && nextAt !== undefined ? nextAt - elapsedMs : 0;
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
      categoryName: cat.name,
      categoryEmoji: cat.emoji,
      options,
      pickIndex: this.pickIndex,
      pickTimeLeftMs: this.phase === 'pick' ? Math.max(0, this.pickDeadline - nowMs) : 0,
      word: this.word,
      mask,
      hintStage,
      hintOn: hintStage > 0,
      nextHintMs,
      elapsedMs,
      timeLeftMs,
      reveal: this.reveal,
      results: this.results,
      gallery: this.gallery.map((g) => ({ ...g, strokes: g.strokes.map((s) => ({ c: s.c, s: s.s, pts: s.pts.slice() })) })),
      guessedCount: this.guessedCount,
      totalScore: this.totalScore,
      maxScore: DRAW_MAX_SCORE,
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

  levelHint(level: number): string {
    return DRAW_LEVELS[level]?.hint ?? '';
  }
}

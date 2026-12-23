import { KNOWME_QUESTIONS, KNOWME_VERDICTS, type KnowMeQuestion, type KnowMeVerdict } from '../../data/knowme';
import { audio } from '../../lib/audio';
import { mulberry32, shuffled } from '../../lib/prng';
import type { RoomClient } from '../../net/room';

export const KM_MIN_COUNT = 8;
export const KM_MAX_COUNT = 12;
export const KM_ANSWER_MS = 25000;
export const KM_REVEAL_MS = 3400;
export const KM_COUNTDOWN_MS = 3000;

export interface KnowMeHistoryItem {
  q: number;
  subjectPick: number | null;
  guessPick: number | null;
  match: boolean;
  subjectIsMe: boolean;
}

export interface KnowMeReveal {
  q: number;
  subjectPick: number | null;
  guessPick: number | null;
  match: boolean;
  at: number;
  subjectIsMe: boolean;
}

export interface KnowMeHudState {
  phase: 'countdown' | 'question' | 'reveal' | 'over';
  countdownLabel: string;
  qIndex: number;
  total: number;
  question: KnowMeQuestion;
  /** true when I am the one answering about myself this question */
  subjectIsMe: boolean;
  /** my own pick (as subject or as guesser), null before I answer */
  myPick: number | null;
  /** the partner's pick for this question, null if they have not answered yet */
  oppPick: number | null;
  oppAnswered: boolean;
  reveal: KnowMeReveal | null;
  /** total questions where the prediction matched the true answer */
  score: number;
  /** how many questions I was the guesser in and how many of them I got right */
  myGuessTotal: number;
  myGuessHits: number;
  /** how many questions TA was the guesser in and how many of them I got right */
  oppGuessTotal: number;
  oppGuessHits: number;
  timeLeftMs: number;
  history: KnowMeHistoryItem[];
  verdict: KnowMeVerdict;
  overVisible: boolean;
}

export class KnowMeEngine {
  readonly round: number;
  readonly seed: number;
  readonly questions: KnowMeQuestion[];
  readonly meIsHost: boolean;
  phase: 'countdown' | 'question' | 'reveal' | 'over' = 'countdown';
  qIndex = 0;
  score = 0;
  countdownStart = 0;
  qDeadline = 0;
  revealStart = 0;
  overAt = 0;
  reveal: KnowMeReveal | null = null;
  history: KnowMeHistoryItem[] = [];
  subjectPicks: Array<number | null>;
  guessPicks: Array<number | null>;
  oppOnline = true;

  private lastBeep = -1;
  private unsub: (() => void) | null = null;
  private disposed = false;
  private client: RoomClient;
  private cb: { hud: () => void };

  constructor(round: number, seed: number, meIsHost: boolean, client: RoomClient, cb: { hud: () => void }) {
    this.round = round;
    this.seed = seed;
    this.meIsHost = meIsHost;
    this.client = client;
    this.cb = cb;
    const rng = mulberry32((seed ^ 0x51ed270b) >>> 0);
    // 每局从大题库随机抽 8–12 题，选项顺序也打乱；相同种子保证双方看到同一套题
    const count = KM_MIN_COUNT + Math.floor(rng() * (KM_MAX_COUNT - KM_MIN_COUNT + 1));
    this.questions = shuffled(KNOWME_QUESTIONS, rng)
      .slice(0, count)
      .map((item) => ({
        q: item.q,
        options: shuffled(item.options, rng) as [string, string, string, string],
      }));
    this.subjectPicks = Array.from({ length: this.questions.length }, () => null);
    this.guessPicks = Array.from({ length: this.questions.length }, () => null);
    this.unsub = client.on('game', (msg) => {
      if (this.disposed || msg.game !== 'knowme') return;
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

  /** Whether I am the one answering about myself on question index q. Host answers odd-numbered (1st, 3rd…) questions. */
  subjectIsMeAt(q: number): boolean {
    return (q % 2 === 0) === this.meIsHost;
  }

  private now(): number {
    return performance.now();
  }

  private send(kind: string, data: Record<string, unknown>): void {
    this.client.sendGame('knowme', kind, { ...data, r: this.round });
  }

  private handleMessage(kind: string, d: Record<string, unknown>): void {
    if (this.phase === 'countdown') {
      // The partner already started answering while my local countdown was still running:
      // skip the rest of it so their answer is never dropped.
      this.phase = 'question';
      this.qDeadline = this.now() + KM_ANSWER_MS;
      audio.sfx('go');
      this.cb.hud();
    }
    if (this.phase !== 'question') return;
    const qi = Number(d.q);
    const pick = Number(d.pick);
    if (qi !== this.qIndex) return;
    if (!Number.isInteger(pick) || pick < 0 || pick > 3) return;
    if (kind === 'ans') {
      if (this.subjectIsMeAt(qi)) return;
      if (this.subjectPicks[qi] === pick) return;
      this.subjectPicks[qi] = pick;
      this.cb.hud();
    } else if (kind === 'guess') {
      if (!this.subjectIsMeAt(qi)) return;
      if (this.guessPicks[qi] === pick) return;
      this.guessPicks[qi] = pick;
      this.cb.hud();
    }
  }

  pick(index: number): void {
    if (this.phase !== 'question') return;
    if (index < 0 || index > 3) return;
    if (this.myPickAt(this.qIndex) !== null) return;
    audio.sfx('tap');
    if (this.subjectIsMeAt(this.qIndex)) {
      this.subjectPicks[this.qIndex] = index;
      this.send('ans', { q: this.qIndex, pick: index });
    } else {
      this.guessPicks[this.qIndex] = index;
      this.send('guess', { q: this.qIndex, pick: index });
    }
    this.cb.hud();
  }

  private myPickAt(q: number): number | null {
    return this.subjectIsMeAt(q) ? this.subjectPicks[q] : this.guessPicks[q];
  }

  private oppPickAt(q: number): number | null {
    return this.subjectIsMeAt(q) ? this.guessPicks[q] : this.subjectPicks[q];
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
      const secLeft = Math.ceil((KM_COUNTDOWN_MS - elapsed) / 1000);
      if (secLeft !== this.lastBeep && secLeft >= 1 && secLeft <= 3) {
        this.lastBeep = secLeft;
        audio.sfx('beep');
      }
      if (elapsed >= KM_COUNTDOWN_MS) {
        this.phase = 'question';
        this.qDeadline = nowMs + KM_ANSWER_MS;
        audio.sfx('go');
        this.cb.hud();
      }
      return;
    }
    if (this.phase === 'question') {
      const q = this.qIndex;
      const both = this.subjectPicks[q] !== null && this.guessPicks[q] !== null;
      if (both || nowMs >= this.qDeadline) this.startReveal(nowMs);
      return;
    }
    if (this.phase === 'reveal') {
      if (nowMs - this.revealStart >= KM_REVEAL_MS) {
        if (this.qIndex + 1 >= this.questions.length) {
          this.phase = 'over';
          this.overAt = nowMs + 320;
          this.cb.hud();
        } else {
          this.qIndex += 1;
          this.phase = 'question';
          this.qDeadline = nowMs + KM_ANSWER_MS;
          this.reveal = null;
          audio.sfx('tick');
          this.cb.hud();
        }
      }
    }
  }

  private startReveal(nowMs: number): void {
    const q = this.qIndex;
    const subjectPick = this.subjectPicks[q];
    const guessPick = this.guessPicks[q];
    const match = subjectPick !== null && guessPick !== null && subjectPick === guessPick;
    if (match) this.score += 1;
    const subjectIsMe = this.subjectIsMeAt(q);
    this.reveal = { q, subjectPick, guessPick, match, at: nowMs, subjectIsMe };
    this.history.push({ q, subjectPick, guessPick, match, subjectIsMe });
    this.revealStart = nowMs;
    this.phase = 'reveal';
    audio.sfx(match ? 'match' : 'mismatch');
    this.cb.hud();
  }

  verdict(): KnowMeVerdict {
    const ratio = this.questions.length > 0 ? this.score / this.questions.length : 0;
    return KNOWME_VERDICTS.find((v) => ratio >= v.minRatio) ?? KNOWME_VERDICTS[KNOWME_VERDICTS.length - 1];
  }

  counts(): { myGuessTotal: number; myGuessHits: number; oppGuessTotal: number; oppGuessHits: number } {
    let myGuessTotal = 0;
    let myGuessHits = 0;
    let oppGuessTotal = 0;
    let oppGuessHits = 0;
    for (const h of this.history) {
      if (h.subjectIsMe) {
        oppGuessTotal += 1;
        if (h.match) oppGuessHits += 1;
      } else {
        myGuessTotal += 1;
        if (h.match) myGuessHits += 1;
      }
    }
    return { myGuessTotal, myGuessHits, oppGuessTotal, oppGuessHits };
  }

  hudState(): KnowMeHudState {
    const nowMs = this.now();
    let countdownLabel = '';
    if (this.phase === 'countdown') {
      const elapsed = this.countdownStart === 0 ? 0 : nowMs - this.countdownStart;
      const secLeft = Math.ceil((KM_COUNTDOWN_MS - elapsed) / 1000);
      countdownLabel = secLeft >= 1 ? String(Math.min(3, secLeft)) : 'GO!';
      if (elapsed < 0) countdownLabel = '3';
    }
    const timeLeftMs =
      this.phase === 'question'
        ? Math.max(0, this.qDeadline - nowMs)
        : this.phase === 'reveal'
          ? Math.max(0, KM_REVEAL_MS - (nowMs - this.revealStart))
          : 0;
    const counts = this.counts();
    return {
      phase: this.phase,
      countdownLabel,
      qIndex: this.qIndex,
      total: this.questions.length,
      question: this.questions[this.qIndex],
      subjectIsMe: this.subjectIsMeAt(this.qIndex),
      myPick: this.myPickAt(this.qIndex),
      oppPick: this.oppPickAt(this.qIndex),
      oppAnswered: this.oppPickAt(this.qIndex) !== null,
      reveal: this.reveal,
      score: this.score,
      ...counts,
      timeLeftMs,
      history: this.history,
      verdict: this.verdict(),
      overVisible: this.phase === 'over' && nowMs >= this.overAt,
    };
  }
}

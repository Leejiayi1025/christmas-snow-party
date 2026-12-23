import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types';
import { RaceView } from '../race/RaceView';
import type { RaceLevelResult } from '../race/RaceEngine';
import { FLING_SHOTS, FlingEngine, type FlingHud, type FlingParams } from './engine';

const WORLD_W = 100;
const ANCHOR = { x: 15, y: 17 };
const MAX_PULL = 16.5;
const LAUNCH_K = 7;
const GRAVITY = 150;
const BALL_R = 1.6;
const GROUND_PAD = 10;

function targetX(p: FlingParams, tl: number): number {
  return p.targetDist + (p.amp > 0 ? Math.sin(tl * p.speed + p.phase) * p.amp : 0);
}
function targetY(p: FlingParams): number {
  return p.targetR + 4;
}
function windAt(p: FlingParams, tl: number): number {
  return p.wind > 0 ? Math.sin(tl * 2.1 + p.phase) * p.wind : 0;
}
function ringOf(dist: number, R: number): number {
  if (dist <= R * 0.28) return 10;
  if (dist <= R * 0.55) return 8;
  if (dist <= R * 0.8) return 5;
  if (dist <= R) return 3;
  if (dist <= R * 1.25) return 1;
  return 0;
}
function clampPull(dx: number, dy: number): { x: number; y: number } {
  let x = Math.max(0, Math.min(MAX_PULL, dx));
  let y = Math.max(-6, Math.min(MAX_PULL, dy));
  const m = Math.hypot(x, y);
  if (m > MAX_PULL) {
    x = (x / m) * MAX_PULL;
    y = (y / m) * MAX_PULL;
  }
  return { x, y };
}

interface Popup {
  key: number;
  text: string;
  tone: 'gold' | 'good' | 'bad';
}

interface Sim {
  level: number;
  mode: 'idle' | 'aiming' | 'flying' | 'result' | 'done';
  pull: { x: number; y: number };
  ball: { x: number; y: number; vx: number; vy: number };
  trail: Array<{ x: number; y: number }>;
  minDist: number;
  shots: number;
  total: number;
  resultAt: number;
  resultRing: number | null;
  levelStart: number;
  popupKey: number;
  pointerId: number | null;
  last: number;
}

function fmtMs(ms: number | null): string {
  return ms === null ? '未完成' : `${(ms / 1000).toFixed(1)}s`;
}

function FlingBoard({ hud, engine }: { hud: FlingHud; engine: FlingEngine }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const [popup, setPopup] = useState<Popup | null>(null);
  const [ui, setUi] = useState({ shots: 0, total: 0 });
  const sizeRef = useRef({ w: 320, h: 340 });
  const sim = useRef<Sim>({
    level: -1,
    mode: 'idle',
    pull: { x: 0, y: 0 },
    ball: { x: ANCHOR.x, y: ANCHOR.y, vx: 0, vy: 0 },
    trail: [],
    minDist: 1e9,
    shots: 0,
    total: 0,
    resultAt: 0,
    resultRing: null,
    levelStart: 0,
    popupKey: 0,
    pointerId: null,
    last: 0,
  });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const r = wrap.getBoundingClientRect();
      sizeRef.current = { w: Math.max(220, Math.floor(r.width)), h: Math.max(220, Math.floor(r.height)) };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (hud.phase === 'play') {
      const s = sim.current;
      s.level = hud.level;
      s.mode = 'idle';
      s.pull = { x: 0, y: 0 };
      s.ball = { x: ANCHOR.x, y: ANCHOR.y, vx: 0, vy: 0 };
      s.trail = [];
      s.minDist = 1e9;
      s.shots = 0;
      s.total = 0;
      s.resultAt = 0;
      s.resultRing = null;
      s.levelStart = performance.now();
      s.popupKey = 0;
      s.pointerId = null;
      s.last = 0;
      setUi({ shots: 0, total: 0 });
      setPopup(null);
    } else {
      const s = sim.current;
      if (s.mode === 'aiming') {
        s.mode = 'idle';
        s.pull = { x: 0, y: 0 };
        s.pointerId = null;
      }
    }
  }, [hud.phase, hud.level]);

  useEffect(() => {
    let raf = 0;
    const stepSim = (now: number) => {
      const s = sim.current;
      const h = hudRef.current;
      const eng = engineRef.current;
      const p = h.params;
      const dt = Math.min(0.05, s.last ? (now - s.last) / 1000 : 0.016);
      s.last = now;
      const tl = (now - s.levelStart) / 1000;
      if (h.phase !== 'play' || !h.canPlay) {
        if (s.mode === 'aiming') {
          s.mode = 'idle';
          s.pull = { x: 0, y: 0 };
          s.pointerId = null;
        }
        return;
      }
      if (s.mode !== 'flying') return;
      const b = s.ball;
      const steps = Math.max(1, Math.ceil(dt / 0.004));
      const hh = dt / steps;
      let landed = false;
      for (let i = 0; i < steps; i += 1) {
        const wind = windAt(p, tl);
        b.vy -= GRAVITY * hh;
        b.vx += wind * hh;
        b.x += b.vx * hh;
        b.y += b.vy * hh;
        const tx = targetX(p, tl);
        const ty = targetY(p);
        const dist = Math.hypot(b.x - tx, b.y - ty);
        if (dist < s.minDist) s.minDist = dist;
        if (b.y <= BALL_R || b.x > WORLD_W + 6 || b.x < -4) {
          landed = true;
          break;
        }
      }
      s.trail.push({ x: b.x, y: b.y });
      if (s.trail.length > 36) s.trail.shift();
      if (!landed) return;
      b.y = Math.max(BALL_R, b.y);
      const ring = ringOf(s.minDist, p.targetR);
      s.mode = 'result';
      s.resultAt = now;
      s.resultRing = ring;
      s.shots += 1;
      s.total += ring;
      s.popupKey += 1;
      eng.noteShot(ring);
      eng.sendProg(Math.min(1, s.shots / FLING_SHOTS), now);
      setUi({ shots: s.shots, total: s.total });
      setPopup({
        key: s.popupKey,
        text: ring === 10 ? '🎯 10 环！正中靶心！' : ring >= 8 ? `✨ ${ring} 环！好准！` : ring > 0 ? `${ring} 环，差一点点！` : '❄ 脱靶啦…',
        tone: ring === 10 ? 'gold' : ring >= 3 ? 'good' : 'bad',
      });
    };

    const advanceResults = (now: number) => {
      const s = sim.current;
      const h = hudRef.current;
      const eng = engineRef.current;
      if (s.mode !== 'result' || h.phase !== 'play' || !h.canPlay) return;
      if (now - s.resultAt < 1050) return;
      if (s.shots >= FLING_SHOTS) {
        s.mode = 'done';
        eng.finishLevel(s.total, { detail: `${s.total} 环` });
      } else {
        s.mode = 'idle';
        s.pull = { x: 0, y: 0 };
        s.ball = { x: ANCHOR.x, y: ANCHOR.y, vx: 0, vy: 0 };
        s.trail = [];
      }
    };

    const draw = () => {
      const c = canvasRef.current;
      if (!c) return;
      const { w, h } = sizeRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = sim.current;
      const hudNow = hudRef.current;
      const p = hudNow.params;
      const lv = hudNow.level;
      const sc = w / WORLD_W;
      const groundY = h - GROUND_PAD;
      const X = (x: number) => x * sc;
      const Y = (y: number) => groundY - y * sc;
      const nowMs = performance.now();
      const tl = s.levelStart ? (nowMs - s.levelStart) / 1000 : 0;

      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (lv >= 1) {
        sky.addColorStop(0, '#0a1036');
        sky.addColorStop(0.5, '#14315f');
        sky.addColorStop(1, '#5a8fcb');
      } else {
        sky.addColorStop(0, '#122352');
        sky.addColorStop(0.55, '#2a4f8f');
        sky.addColorStop(1, '#7fb2e3');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // stars
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 34; i += 1) {
        const sx = ((i * 73 + 11) % 100) / 100 * w;
        const sy = ((i * 41 + 7) % 46) / 100 * h * 0.75;
        const tw = 0.5 + 0.5 * Math.sin(nowMs / 700 + i);
        ctx.globalAlpha = 0.25 + tw * 0.5;
        ctx.beginPath();
        ctx.arc(sx, sy, 0.9 + (i % 3) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // aurora ribbons
      if (lv >= 1) {
        const colors = lv === 2 ? ['rgba(110,231,183,0.30)', 'rgba(167,139,250,0.24)', 'rgba(125,211,252,0.20)'] : ['rgba(110,231,183,0.18)', 'rgba(167,139,250,0.14)'];
        colors.forEach((col, k) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = 9 - k * 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let x = -10; x <= w + 10; x += 8) {
            const y = h * 0.2 + k * 15 + Math.sin(x * 0.022 + tl * 0.7 + k * 1.7) * 13 + Math.sin(x * 0.05 - tl * 0.4 + k) * 5;
            if (x === -10) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        });
      }

      // far hills
      ctx.fillStyle = lv >= 1 ? 'rgba(180,210,245,0.28)' : 'rgba(210,230,255,0.35)';
      for (let i = 0; i < 3; i += 1) {
        const cx = w * (0.2 + i * 0.32);
        const rw = w * (0.3 + (i % 2) * 0.08);
        const rh = h * (0.12 + (i % 2) * 0.04);
        ctx.beginPath();
        ctx.ellipse(cx, groundY, rw, rh, 0, Math.PI, 0);
        ctx.fill();
      }

      // snow ground
      const snow = ctx.createLinearGradient(0, groundY - 6, 0, h);
      snow.addColorStop(0, '#ffffff');
      snow.addColorStop(1, '#c7def7');
      ctx.fillStyle = snow;
      ctx.fillRect(0, groundY - 2, w, GROUND_PAD + 6);

      // moving target
      const tx = targetX(p, tl);
      const ty = targetY(p);
      const R = p.targetR;
      const TX = X(tx);
      const TY = Y(ty);
      const TR = R * sc;
      // stand
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = Math.max(3, 0.9 * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(TX, groundY + 1);
      ctx.lineTo(TX, TY);
      ctx.stroke();
      ctx.strokeStyle = '#a8653a';
      ctx.lineWidth = Math.max(1.5, 0.35 * sc);
      ctx.beginPath();
      ctx.moveTo(TX, groundY + 1);
      ctx.lineTo(TX, TY);
      ctx.stroke();
      // board shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(TX, groundY + 2, TR * 0.55, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // rings
      const rings: Array<[number, string]> = [
        [1, '#fff6ea'],
        [0.8, '#ff6b5e'],
        [0.58, '#fff6ea'],
        [0.36, '#e8453c'],
        [0.17, '#ffd36b'],
      ];
      for (const [k, col] of rings) {
        ctx.beginPath();
        ctx.arc(TX, TY, TR * k, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(90,30,30,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(TX, TY, TR, 0, Math.PI * 2);
      ctx.stroke();
      // hit glow
      if (s.mode === 'result' && s.resultRing !== null && s.resultRing > 0 && nowMs - s.resultAt < 420) {
        const k = 1 - (nowMs - s.resultAt) / 420;
        ctx.strokeStyle = `rgba(255,224,138,${0.85 * k})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(TX, TY, TR + 8 + (1 - k) * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      // snow spray under moving target
      if (p.amp > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 4; i += 1) {
          const px = TX + (i - 1.5) * TR * 0.28;
          const py = groundY - Math.abs(Math.sin(tl * 5 + i)) * 4;
          ctx.beginPath();
          ctx.arc(px, py, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // trajectory preview while aiming
      const b = s.ball;
      const sAnchor = { x: X(ANCHOR.x), y: Y(ANCHOR.y) };
      let ballWorld = { x: ANCHOR.x, y: ANCHOR.y };
      if (s.mode === 'aiming') {
        ballWorld = { x: ANCHOR.x - s.pull.x, y: ANCHOR.y - s.pull.y };
        if (Math.hypot(s.pull.x, s.pull.y) > 2.5) {
          let px = ballWorld.x;
          let py = ballWorld.y;
          let vx = s.pull.x * LAUNCH_K;
          let vy = s.pull.y * LAUNCH_K;
          const wind = windAt(p, tl);
          const hh = 0.03;
          ctx.fillStyle = 'rgba(255,255,255,0.62)';
          for (let i = 0; i < 46; i += 1) {
            vy -= GRAVITY * hh;
            vx += wind * hh;
            px += vx * hh;
            py += vy * hh;
            if (py <= BALL_R || px > WORLD_W + 4) break;
            if (i % 2 === 0) {
              ctx.globalAlpha = Math.max(0.15, 0.7 - i * 0.012);
              ctx.beginPath();
              ctx.arc(X(px), Y(py), Math.max(1.4, 0.6 * sc - i * 0.012 * sc), 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
        }
      }

      // slingshot
      const AX = X(ANCHOR.x);
      const AY = Y(ANCHOR.y);
      const forkL = { x: AX - 2.6 * sc, y: AY - 3.2 * sc };
      const forkR = { x: AX + 2.6 * sc, y: AY - 3.2 * sc };
      const ballScreen = s.mode === 'aiming' ? { x: X(ballWorld.x), y: Y(ballWorld.y) } : s.mode === 'flying' || s.mode === 'result' || s.mode === 'done' ? { x: X(b.x), y: Y(b.y) } : sAnchor;
      // rubber bands
      ctx.strokeStyle = '#3a2418';
      ctx.lineWidth = Math.max(2.5, 0.6 * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(forkL.x, forkL.y);
      ctx.lineTo(ballScreen.x, ballScreen.y);
      ctx.moveTo(forkR.x, forkR.y);
      ctx.lineTo(ballScreen.x, ballScreen.y);
      ctx.stroke();
      // wood
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = Math.max(4, 1.1 * sc);
      ctx.beginPath();
      ctx.moveTo(AX, groundY + 2);
      ctx.lineTo(AX, AY + 0.4 * sc);
      ctx.lineTo(forkL.x, forkL.y);
      ctx.moveTo(AX, AY + 0.4 * sc);
      ctx.lineTo(forkR.x, forkR.y);
      ctx.stroke();
      ctx.strokeStyle = '#c0844a';
      ctx.lineWidth = Math.max(1.5, 0.35 * sc);
      ctx.beginPath();
      ctx.moveTo(AX, groundY);
      ctx.lineTo(AX, AY + 0.4 * sc);
      ctx.stroke();

      // ball trail
      if (s.mode === 'flying' || s.mode === 'result' || s.mode === 'done') {
        s.trail.forEach((t, i) => {
          ctx.globalAlpha = (i / s.trail.length) * 0.55;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(X(t.x), Y(t.y), BALL_R * sc * (0.3 + (i / s.trail.length) * 0.5), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      }

      // ball
      const br = BALL_R * sc;
      const bg = ctx.createRadialGradient(ballScreen.x - br * 0.35, ballScreen.y - br * 0.35, br * 0.15, ballScreen.x, ballScreen.y, br);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.65, '#eef6ff');
      bg.addColorStop(1, '#b9d6f5');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(ballScreen.x, ballScreen.y, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,130,180,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // wind indicator
      if (p.wind > 0) {
        const wind = windAt(p, tl);
        const dir = wind >= 0 ? 1 : -1;
        const strength = Math.min(1, Math.abs(wind) / p.wind);
        const pw = 128;
        const ph = 26;
        const px = w / 2 - pw / 2;
        const py = 8;
        ctx.fillStyle = 'rgba(8,20,40,0.55)';
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 13);
        ctx.fill();
        ctx.fillStyle = '#dbeafe';
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('侧风', px + 10, py + ph / 2 + 1);
        // arrow
        const ax0 = px + 46;
        const len = 22 + strength * 30;
        ctx.strokeStyle = strength > 0.65 ? '#fca5a5' : strength > 0.3 ? '#fde68a' : '#a7f3d0';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dir > 0 ? ax0 : ax0 + len, py + ph / 2);
        ctx.lineTo(dir > 0 ? ax0 + len : ax0, py + ph / 2);
        ctx.stroke();
        ctx.beginPath();
        const headX = dir > 0 ? ax0 + len : ax0;
        ctx.moveTo(headX - dir * 5, py + ph / 2 - 4);
        ctx.lineTo(headX, py + ph / 2);
        ctx.lineTo(headX - dir * 5, py + ph / 2 + 4);
        ctx.stroke();
      }
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      stepSim(now);
      advanceResults(now);
      draw();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toWorld = (e: React.PointerEvent) => {
    const c = canvasRef.current;
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const { w, h } = sizeRef.current;
    const px = ((e.clientX - r.left) / r.width) * w;
    const py = ((e.clientY - r.top) / r.height) * h;
    const sc = w / WORLD_W;
    return { x: px / sc, y: (h - GROUND_PAD - py) / sc };
  };

  const onDown = (e: React.PointerEvent) => {
    const s = sim.current;
    const h = hudRef.current;
    if (!h.canPlay || s.mode !== 'idle') return;
    const wp = toWorld(e);
    if (!wp) return;
    e.preventDefault();
    try {
      canvasRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    s.pointerId = e.pointerId;
    s.mode = 'aiming';
    s.pull = clampPull(ANCHOR.x - wp.x, ANCHOR.y - wp.y);
    setPopup(null);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sim.current;
    if (s.mode !== 'aiming' || s.pointerId !== e.pointerId) return;
    const wp = toWorld(e);
    if (!wp) return;
    e.preventDefault();
    s.pull = clampPull(ANCHOR.x - wp.x, ANCHOR.y - wp.y);
  };
  const release = (e: React.PointerEvent) => {
    const s = sim.current;
    if (s.mode !== 'aiming' || s.pointerId !== e.pointerId) return;
    s.pointerId = null;
    const len = Math.hypot(s.pull.x, s.pull.y);
    if (len < 3.2) {
      s.mode = 'idle';
      s.pull = { x: 0, y: 0 };
      return;
    }
    const start = { x: ANCHOR.x - s.pull.x, y: ANCHOR.y - s.pull.y };
    s.ball = { x: start.x, y: start.y, vx: s.pull.x * LAUNCH_K, vy: s.pull.y * LAUNCH_K };
    s.trail = [{ x: start.x, y: start.y }];
    s.minDist = 1e9;
    s.mode = 'flying';
    s.pull = { x: 0, y: 0 };
  };

  const shotsUsed = ui.shots;
  const waitReset = hud.phase === 'play' && !hud.myLevelDone && hud.playLeftMs > 0;
  const statusText = hud.myLevelDone
    ? '本关完成，等 TA…'
    : hud.phase === 'reveal'
      ? '本关揭晓'
      : hud.phase === 'play'
        ? `还有 ${Math.max(0, FLING_SHOTS - shotsUsed)} 发`
        : '准备';

  return (
    <div className="fling">
      <div className="fling__chips">
        <span className="fling__chip glass">
          🏹 第 <strong>{Math.max(1, Math.min(FLING_SHOTS, shotsUsed + (waitReset ? 1 : 0)))}</strong> / {FLING_SHOTS} 发
        </span>
        <span className="fling__chip glass">
          ✨ 本关 <strong>{ui.total}</strong> 环
        </span>
        <span className="fling__chip glass fling__chip--time">{statusText}</span>
      </div>

      <div ref={wrapRef} className="fling__stage">
        <canvas
          ref={canvasRef}
          className="fling__canvas"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={release}
          onPointerCancel={release}
          aria-label="极地弹射：拖拽拉弓，松手发射雪球"
        />
        {popup && (
          <div key={popup.key} className={`fling__popup is-${popup.tone}`} aria-live="polite">
            {popup.text}
          </div>
        )}
        {hud.phase === 'play' && shotsUsed === 0 && waitReset && !popup && (
          <div className="fling__coach">
            <span>👆 按住任意位置向后拉弓，再松手发射</span>
          </div>
        )}
      </div>
      <p className="fling__hint">
        {hud.level === 2
          ? '瞄准时看顶部侧风箭头 · 靶心 10 环 / 内圈 8 环 / 中圈 5 环 / 外圈 3 环 / 擦边 1 环'
          : '靶心 10 环 · 内圈 8 环 · 中圈 5 环 · 外圈 3 环 · 擦边 1 环，3 发总环数越高越好'}
      </p>
    </div>
  );
}

export function FlingGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  void isHost;
  const engine = useMemo(() => new FlingEngine(session.round, session.seed, client, {}), [client, session.round, session.seed]);

  return (
    <RaceView
      engine={engine}
      me={me}
      opp={opp}
      oppOnline={oppOnline}
      rematchPending={rematchPending}
      onExit={onExit}
      onRematch={onRematch}
      variant="fling"
      glyph="🎯"
      en="POLAR FLING · 3 LEVELS"
      scoreLabel="关胜"
      formatScore={(h) => ({ me: `${h.myWins}`, opp: `${h.oppWins}` })}
      formatLevelResult={(r: RaceLevelResult) => `${r.myDetail || fmtMs(r.myMs)}|${r.oppDetail || fmtMs(r.oppMs)}`}
      overCopy={(h) => {
        const win = h.result === 'win';
        const draw = h.result === 'draw';
        return {
          badge: win ? '🏆' : draw ? '🤝' : '🎯',
          title: win ? '神射手本手！' : draw ? '箭术不分上下！' : '手感来了就挡不住',
          desc: win
            ? `3 关弹射你拿下 ${h.myWins} 关，共打出 ${h.myTotalScore} 环，靶心都被你打穿了！`
            : draw
              ? `两边都拿下 ${h.myWins} 关，连环数都差不多。`
              : `TA 拿下了 ${h.oppWins} 关，下一局记得把靶子的移动提前量算进去～`,
          fun: '小技巧：拉得越靠后劲越大，45° 左右最容易扔到远处，第 3 关盯住风向箭头。',
        };
      }}
    >
      {(hud, eng) => <FlingBoard hud={hud} engine={eng} />}
    </RaceView>
  );
}

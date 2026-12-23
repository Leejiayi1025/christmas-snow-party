import { useEffect, useMemo, useRef, useState, type FormEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { audio } from '../../lib/audio';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { NightSky, PineTree, Snowfall } from '../../three/props';
import { SnowPodium, StageCamera } from '../../three/stage';
import { easelTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { DRAW_COLORS, DRAW_DRAW_MS, DRAW_PAPER, DRAW_SIZE_VALUES, DrawEngine, type DrawHudState, type DrawStroke } from './engine';
import { DRAW_LEVELS } from '../../data/drawWords';

const COUNTDOWN_BUFFER = '准备开画';

/* ───────────────────────── canvas painting helpers ───────────────────────── */

function strokeColor(key: string): string {
  if (key === 'e') return DRAW_PAPER;
  return DRAW_COLORS.find((c) => c.key === key)?.value ?? '#24304d';
}

function strokeLineWidth(sizeIdx: number, cssWidth: number): number {
  const base = DRAW_SIZE_VALUES[Math.max(0, Math.min(2, Math.round(sizeIdx)))] ?? 17;
  return Math.max(1.6, (base / 1000) * cssWidth);
}

function paintPaper(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = DRAW_PAPER;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(140, 100, 70, 0.11)';
  for (let y = 20; y < h; y += 27) {
    for (let x = 20; x < w; x += 27) {
      ctx.beginPath();
      ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintStroke(ctx: CanvasRenderingContext2D, stroke: DrawStroke, w: number, h: number): void {
  const p = stroke.pts;
  const n = Math.floor(p.length / 2);
  if (n <= 0) return;
  const sx = w / 1000;
  const sy = h / 1000;
  const color = strokeColor(stroke.c);
  const lw = strokeLineWidth(stroke.s, w);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (n === 1) {
    ctx.beginPath();
    ctx.arc(p[0] * sx, p[1] * sy, lw / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0] * sx, p[1] * sy);
  for (let i = 1; i < n; i += 1) {
    const cx = p[i * 2] * sx;
    const cy = p[i * 2 + 1] * sy;
    if (i < n - 1) {
      const nx = p[(i + 1) * 2] * sx;
      const ny = p[(i + 1) * 2 + 1] * sy;
      ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    } else {
      ctx.lineTo(cx, cy);
    }
  }
  ctx.stroke();
}

function paintAll(ctx: CanvasRenderingContext2D, strokes: DrawStroke[], w: number, h: number): void {
  paintPaper(ctx, w, h);
  for (const s of strokes) paintStroke(ctx, s, w, h);
}

/** Small read-only canvas used in the end-of-game gallery. */
function DrawThumb({ strokes }: { strokes: DrawStroke[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const w = 168;
    const h = 168;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintAll(ctx, strokes, w, h);
  }, [strokes]);
  return <canvas ref={ref} className="draw__thumb-canvas" aria-hidden="true" />;
}

/* ───────────────────────── 3D stage: easel + two mascots ───────────────────────── */

function DrawStage({
  myVariant,
  oppVariant,
  myName,
  oppName,
  activeRef,
  cheerKey,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  activeRef: MutableRefObject<'me' | 'opp' | null>;
  cheerKey: number;
}) {
  const easelTex = useMemo(() => easelTexture(), []);
  const myAnim = useRef<MascotAnim>({});
  const oppAnim = useRef<MascotAnim>({});

  useEffect(() => {
    if (cheerKey > 0) {
      const now = performance.now();
      myAnim.current.cheerAt = now;
      oppAnim.current.cheerAt = now;
    }
  }, [cheerKey]);

  useFrame(() => {
    myAnim.current.moving = activeRef.current === 'me';
    oppAnim.current.moving = activeRef.current === 'opp';
  });

  return (
    <>
      <StageCamera halfH={3.0} fov={34} tilt={4} back={1.2} />
      <NightSky radius={70} moonPosition={[5.9, 4.4, -28]} />
      <hemisphereLight args={['#c4dcff', '#23335a', 1.0]} />
      <ambientLight intensity={0.22} color="#ffd9b5" />
      <directionalLight
        position={[-5, 11, 8]}
        intensity={2.0}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={7}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[6, 5, -8]} intensity={0.9} color="#74adff" />
      <pointLight position={[0, 3.4, 2.0]} intensity={28} distance={10} decay={2} color="#ffbd66" />

      <SnowPodium radius={3.25} rimRadius={3.15} />

      <PineTree position={[-2.72, 0, -1.55]} height={2.2} radius={0.64} star lights={12} />
      <PineTree position={[2.72, 0, -1.55]} height={2.0} radius={0.6} lights={10} />

      {/* easel */}
      <group position={[0, 0, -0.35]}>
        <mesh position={[-0.6, 1.05, 0.08]} rotation={[0, 0, 0.14]} castShadow>
          <boxGeometry args={[0.1, 2.3, 0.1]} />
          <meshStandardMaterial color="#8a5a2b" roughness={0.82} />
        </mesh>
        <mesh position={[0.6, 1.05, 0.08]} rotation={[0, 0, -0.14]} castShadow>
          <boxGeometry args={[0.1, 2.3, 0.1]} />
          <meshStandardMaterial color="#8a5a2b" roughness={0.82} />
        </mesh>
        <mesh position={[0, 1.0, -0.5]} rotation={[0.36, 0, 0]} castShadow>
          <boxGeometry args={[0.09, 2.2, 0.09]} />
          <meshStandardMaterial color="#744a22" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.64, 0.18]} castShadow>
          <boxGeometry args={[1.84, 0.11, 0.24]} />
          <meshStandardMaterial color="#8a5a2b" roughness={0.82} />
        </mesh>
        <group position={[0, 1.5, 0.1]} rotation={[-0.12, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[2.06, 1.56, 0.08]} />
            <meshStandardMaterial color="#a8683a" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0.046]}>
            <planeGeometry args={[1.86, 1.36]} />
            <meshStandardMaterial map={easelTex} roughness={0.95} />
          </mesh>
          <mesh position={[-0.93, 0.72, 0.02]} scale={[0.9, 0.32, 0.5]}>
            <sphereGeometry args={[0.24, 10, 8]} />
            <meshStandardMaterial color="#f4f9ff" roughness={0.9} />
          </mesh>
        </group>
        <mesh position={[0.52, 0.78, 0.3]} rotation={[0.1, 0, -0.25]}>
          <cylinderGeometry args={[0.035, 0.035, 0.62, 6]} />
          <meshStandardMaterial color="#e8453c" roughness={0.6} />
        </mesh>
        <mesh position={[0.62, 1.06, 0.23]} rotation={[0.1, 0, -0.25]}>
          <coneGeometry args={[0.085, 0.2, 7]} />
          <meshStandardMaterial color="#24304d" roughness={0.6} />
        </mesh>
      </group>

      <group position={[-1.62, 0, 0.42]} rotation={[0, 0.3, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.86} />
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 2.38, 0]} width={1.36} />
      </group>
      <group position={[1.62, 0, 0.42]} rotation={[0, -0.3, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.86} />
        <NameTag name={oppName} color={oppVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 2.38, 0]} width={1.36} />
      </group>

      <Snowfall count={quality.coarse ? 70 : 120} area={[13, 7, 8]} center={[0, 2.6, 0]} speed={1.2} size={0.075} />
      <fog attach="fog" args={['#0c2042', 16, 40]} />
    </>
  );
}

/* ───────────────────────── drawing board ───────────────────────── */

function DrawBoard({
  engine,
  hud,
  isDrawer,
  color,
  size,
  onDrawingChange,
}: {
  engine: DrawEngine;
  hud: DrawHudState;
  isDrawer: boolean;
  color: string;
  size: number;
  onDrawingChange: (drawing: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const styleRef = useRef<{ c: string; s: number }>({ c: color, s: size });

  const resize = () => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (Math.abs(sizeRef.current.w - w) < 0.5 && Math.abs(sizeRef.current.h - h) < 0.5 && sizeRef.current.dpr === dpr) return;
    sizeRef.current = { w, h, dpr };
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxRef.current = ctx;
    }
    const c = ctxRef.current;
    if (c) paintAll(c, engine.strokes, w, h);
  };

  const redrawAll = () => {
    const ctx = ctxRef.current;
    const { w, h } = sizeRef.current;
    if (!ctx || w === 0) return;
    paintAll(ctx, engine.strokes, w, h);
  };

  useEffect(() => {
    resize();
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => resize());
    ro.observe(wrap);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // full repaint whenever the shared stroke list changes (remote chunks, undo, clear, new round)
  useEffect(() => {
    resize();
    redrawAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud.rev, hud.phase, hud.q]);

  // cancel an in-progress stroke if the round leaves the drawing phase
  useEffect(() => {
    if (hud.phase !== 'draw' && drawingRef.current) {
      drawingRef.current = false;
      lastRef.current = null;
      onDrawingChange(false);
    }
  }, [hud.phase, onDrawingChange]);

  const toPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const r = canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * 1000,
      y: ((clientY - r.top) / Math.max(1, r.height)) * 1000,
    };
  };

  const paintSegment = (from: { x: number; y: number }, to: { x: number; y: number }, st: { c: string; s: number }) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const { w, h } = sizeRef.current;
    const sx = w / 1000;
    const sy = h / 1000;
    ctx.strokeStyle = strokeColor(st.c);
    ctx.lineWidth = strokeLineWidth(st.s, w);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x * sx, from.y * sy);
    ctx.lineTo(to.x * sx, to.y * sy);
    ctx.stroke();
  };

  const paintDot = (p: { x: number; y: number }, st: { c: string; s: number }) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const { w, h } = sizeRef.current;
    const lw = strokeLineWidth(st.s, w);
    ctx.fillStyle = strokeColor(st.c);
    ctx.beginPath();
    ctx.arc((p.x / 1000) * w, (p.y / 1000) * h, lw / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || hud.phase !== 'draw' || drawingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const p = toPoint(e.clientX, e.clientY);
    const st = { c: color, s: size };
    styleRef.current = st;
    drawingRef.current = true;
    lastRef.current = p;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    onDrawingChange(true);
    engine.beginStroke(st.c, st.s, p.x, p.y, performance.now());
    paintDot(p, st);
  };

  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const native = e.nativeEvent;
    const list: Array<{ clientX: number; clientY: number }> =
      typeof native.getCoalescedEvents === 'function' && native.getCoalescedEvents().length > 0 ? native.getCoalescedEvents() : [native];
    const now = performance.now();
    for (const item of list) {
      const p = toPoint(item.clientX, item.clientY);
      const prev = lastRef.current;
      if (prev && prev.x === p.x && prev.y === p.y) continue;
      const accepted = engine.addPoint(p.x, p.y, now);
      if (accepted && prev) {
        paintSegment(prev, p, styleRef.current);
        lastRef.current = p;
      } else if (!accepted && !prev) {
        lastRef.current = p;
      }
    }
  };

  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    drawingRef.current = false;
    lastRef.current = null;
    onDrawingChange(false);
    engine.endStroke(performance.now());
  };

  return (
    <div ref={wrapRef} className={`draw__canvas-wrap ${isDrawer && hud.phase === 'draw' ? 'is-drawer' : ''}`}>
      <canvas
        ref={canvasRef}
        className="draw__canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={(e) => {
          if (drawingRef.current) up(e);
        }}
        aria-label={isDrawer ? '画板，按住拖动来画画' : 'TA 的画板'}
      />
      {!isDrawer && hud.phase === 'draw' && (
        <span className="draw__board-badge" aria-hidden="true">
          {hud.strokeCount === 0 ? '等 TA 落笔…' : '看着 TA 画…'}
        </span>
      )}
      {isDrawer && hud.phase === 'draw' && hud.strokeCount === 0 && (
        <span className="draw__board-badge draw__board-badge--mine" aria-hidden="true">
          在画板上按住拖动，开始画吧 ✏️
        </span>
      )}
    </div>
  );
}

/* ───────────────────────── result copy ───────────────────────── */

function resultCopy(score: number, max: number): { title: string; desc: string; badge: string } {
  const ratio = max > 0 ? score / max : 0;
  if (ratio >= 0.85) return { title: '神仙画手 & 灵魂猜手', desc: '默契分几乎拉满！你们俩简直是自带翻译的心灵画室。', badge: '🎨' };
  if (ratio >= 0.65) return { title: '默契画室', desc: '大部分都秒猜中，下一局把最抽象的那张赢回来就满分啦。', badge: '🖌️' };
  if (ratio >= 0.45) return { title: '抽象派搭档', desc: '一半靠画技一半靠默契，猜不出的那些都是快乐的谜。', badge: '✨' };
  if (ratio >= 0.2) return { title: '意识流组合', desc: '虽然只拿到一部分默契分，但画出来的每一张都值得收藏呀。', badge: '🖼️' };
  return { title: '抽象艺术展', desc: '画展办得很成功！下一局先从简单的词画起，默契分会涨得很快。', badge: '🎭' };
}

const LEVEL_CLASS = ['easy', 'mid', 'hard'];

/* ───────────────────────── main view ───────────────────────── */

export function DrawGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () =>
      new DrawEngine(session.round, session.seed, me.id, isHost, client, {
        hud: () => refreshRef.current(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, me.id, isHost],
  );
  const [hud, setHud] = useState<DrawHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [color, setColor] = useState('c1');
  const [size, setSize] = useState(1);
  const [guessText, setGuessText] = useState('');
  const [customText, setCustomText] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [customErr, setCustomErr] = useState(false);
  const [shake, setShake] = useState(false);
  const [clearArmed, setClearArmed] = useState(false);
  const [cheerKey, setCheerKey] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const activeRef = useRef<'me' | 'opp' | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);
  const shakeTimer = useRef(0);

  useEffect(() => {
    refreshRef.current = () => {
      if (queued.current) return;
      queued.current = true;
      requestAnimationFrame(() => {
        queued.current = false;
        setHud(engine.hudState());
      });
    };
    const timer = window.setInterval(() => engine.step(0.05), 50);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(shakeTimer.current);
      engine.dispose();
    };
  }, [engine]);

  // keep the 3D mascots' "drawing" animation flag in sync
  useEffect(() => {
    if (hud.phase !== 'draw') activeRef.current = null;
    else if (hud.drawerIsMe) activeRef.current = drawing ? 'me' : null;
    else activeRef.current = 'opp';
  }, [hud.phase, hud.drawerIsMe, drawing]);

  // clear-arm timeout
  useEffect(() => {
    if (!clearArmed) return;
    const t = window.setTimeout(() => setClearArmed(false), 2800);
    return () => window.clearTimeout(t);
  }, [clearArmed]);

  // reset transient UI when the round changes
  useEffect(() => {
    setGuessText('');
    setClearArmed(false);
    setCustomOpen(false);
    setCustomText('');
    setCustomErr(false);
  }, [hud.q, hud.phase === 'pick' ? 'p' : '']);

  // confetti each time a word is guessed
  const lastRevealQ = useRef(-1);
  useEffect(() => {
    if (hud.phase !== 'reveal' || !hud.reveal) return;
    if (hud.reveal.q === lastRevealQ.current) return;
    lastRevealQ.current = hud.reveal.q;
    if (hud.reveal.guessed) {
      setCheerKey((k) => k + 1);
      burstConfetti({ y: window.innerHeight * 0.36, count: 36, power: 520, spread: Math.PI * 1.5 });
    }
  }, [hud.phase, hud.reveal]);

  const overShown = useRef(false);
  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    if (hud.maxScore > 0 && hud.totalScore >= hud.maxScore * 0.6) {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
      audio.sfx('win');
    } else if (hud.guessedCount >= 2) {
      audio.sfx('match');
    } else {
      audio.sfx('lose');
    }
  }, [hud.overVisible, hud.totalScore, hud.maxScore, hud.guessedCount]);

  const submitGuess = (e: FormEvent) => {
    e.preventDefault();
    if (hud.phase !== 'draw' || hud.drawerIsMe) return;
    const text = guessText.trim();
    if (!text) return;
    const res = engine.submitGuess(text);
    if (res === 'wrong' || res === 'near') {
      setGuessText('');
      setShake(true);
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShake(false), 380);
      inputRef.current?.focus();
    } else if (res === 'correct') {
      setGuessText('');
    }
  };

  const submitCustom = (e: FormEvent) => {
    e.preventDefault();
    if (!engine.pickCustom(customText)) {
      setCustomErr(true);
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setCustomErr(false), 420);
    }
  };

  const onClear = () => {
    if (hud.strokeCount === 0) return;
    if (!clearArmed) {
      setClearArmed(true);
      audio.sfx('tap');
      return;
    }
    engine.clear();
    setClearArmed(false);
  };

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const drawerIsMe = hud.drawerIsMe;
  const revealing = hud.phase === 'reveal' || hud.phase === 'over';
  const reveal = hud.phase === 'reveal' ? hud.reveal : null;
  const showOverlay = hud.phase === 'over';
  const guessEnabled = hud.phase === 'draw' && !drawerIsMe;

  // keep polling once all rounds are done so `overVisible` flips after the last reveal
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 120);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);
  const drawTimeLeftSec = Math.ceil(hud.timeLeftMs / 1000);
  const frac = hud.phase === 'draw' ? hud.timeLeftMs / DRAW_DRAW_MS : 0;
  const maskLen = hud.mask.length;
  const copy = resultCopy(hud.totalScore, hud.maxScore);
  const wordDisplay = reveal?.word ?? hud.word ?? '';
  const roundRole = drawerIsMe ? '你画 · TA 猜' : 'TA 画 · 你猜';
  const hintCountdown = Math.max(1, Math.ceil(hud.nextHintMs / 1000));

  return (
    <div className="draw">
      <div className="draw__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 34, near: 0.2, far: 180, position: [0, 1.9, 11.2] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <DrawStage
            myVariant={myVariant}
            oppVariant={oppVariant}
            myName={me.name}
            oppName={opp?.name ?? 'TA'}
            activeRef={activeRef}
            cheerKey={cheerKey}
          />
        </Canvas>
      </div>

      <div className="draw__ui">
        <div className="draw__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="draw__round glass">
            <strong>{hud.phase === 'countdown' ? COUNTDOWN_BUFFER : `第 ${hud.q + 1} / ${hud.total} 轮`}</strong>
            <small>{hud.phase === 'countdown' ? '轮流当小画家' : roundRole}</small>
          </div>
          <div className="draw__score glass" aria-label={`默契分 ${hud.totalScore} / ${hud.maxScore}，已猜中 ${hud.guessedCount} 个词`}>
            <span>默契分</span>
            <strong key={hud.totalScore}>{hud.totalScore}</strong>
            <small>/ {hud.maxScore}</small>
          </div>
        </div>

        <div className="draw__space" aria-hidden="true" />

        {hud.phase === 'pick' && (
          <div className="draw__pick glass">
            <div className="draw__pick-head">
              <span className="draw__cat">
                {hud.categoryEmoji} 本轮主题 · {hud.categoryName}
              </span>
              <span className="draw__pick-time">
                <strong>{Math.ceil(hud.pickTimeLeftMs / 1000)}</strong>s
              </span>
            </div>
            <div className="draw__pick-role">
              <span className={`draw__role ${drawerIsMe ? 'is-drawer' : 'is-guesser'}`}>
                {drawerIsMe ? '🎨 轮到你画' : `🔍 等 ${opp?.name ?? 'TA'} 选词`}
              </span>
            </div>
            <h3 className="draw__pick-title">{drawerIsMe ? '从同一主题里选一个词，或者自己出题' : `${opp?.name ?? 'TA'} 正在挑一个词…`}</h3>
            {drawerIsMe ? (
              <>
                <div className="draw__choices">
                  {hud.options.map((opt, i) => (
                    <button key={opt.word} type="button" className={`draw__choice draw__choice--${LEVEL_CLASS[opt.level]}`} onClick={() => engine.pick(i)}>
                      <span className="draw__choice-lv">{DRAW_LEVELS[opt.level].name}</span>
                      <strong>{opt.word}</strong>
                      <small>{DRAW_LEVELS[opt.level].hint}</small>
                    </button>
                  ))}
                </div>
                {customOpen ? (
                  <form className={`draw__custom ${customErr ? 'is-shake' : ''}`} onSubmit={submitCustom}>
                    <input
                      className="draw__input draw__custom-input"
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value.slice(0, 12))}
                      placeholder="输入你想画的词（2–12 个字）"
                      maxLength={12}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      enterKeyHint="done"
                      aria-label="自定义出词"
                    />
                    <button type="submit" className="btn3d btn3d--sm draw__send" disabled={customText.trim().length < 2}>
                      就画它
                    </button>
                    <button type="button" className="draw__custom-cancel" onClick={() => setCustomOpen(false)}>
                      取消
                    </button>
                  </form>
                ) : (
                  <button type="button" className="draw__custom-toggle" onClick={() => setCustomOpen(true)}>
                    ✍️ 都不满意？自己出一个词
                  </button>
                )}
              </>
            ) : (
              <div className="draw__choices draw__choices--wait" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="draw__choice draw__choice--shimmer" style={{ animationDelay: `${i * 0.16}s` }}>
                    <span className="draw__choice-lv">?</span>
                    <strong>· · ·</strong>
                    <small>等 TA 选词</small>
                  </div>
                ))}
              </div>
            )}
            <p className="draw__pick-note">
              {drawerIsMe ? '别写字哦，只能画出来；20 秒不选会自动选第一个。' : '选好就开始画啦，准备好猜词！'}
            </p>
            <div className="draw__pick-bar" aria-hidden="true">
              <i style={{ width: `${Math.min(100, (hud.pickTimeLeftMs / 20000) * 100)}%` }} />
            </div>
          </div>
        )}

        {hud.phase !== 'countdown' && hud.phase !== 'pick' && (
          <div className="draw__body">
            <div className={`draw__prompt glass ${revealing ? (reveal?.guessed ? 'is-ok' : 'is-miss') : ''}`}>
              <div className="draw__prompt-main">
                {reveal ? (
                  <div className="draw__word-row">
                    <span className={`draw__role ${reveal.guessed ? 'is-win' : 'is-lose'}`}>{reveal.guessed ? '🎉 猜中啦' : reveal.reason === 'skip' ? '⏭ 跳过本题' : '⌛ 时间到'}</span>
                    <span className="draw__word">{wordDisplay}</span>
                    <span className={`draw__stamp ${reveal.guessed ? 'is-ok' : 'is-miss'}`}>
                      {reveal.guessed && reveal.ms !== null ? `+${reveal.pts} 默契分 · ${(reveal.ms / 1000).toFixed(1)}s` : '下次加油'}
                    </span>
                  </div>
                ) : drawerIsMe ? (
                  <>
                    <span className="draw__role is-drawer">🎨 你来画 · 不能让 TA 看到词</span>
                    <div className="draw__word-row">
                      <span className="draw__word">{hud.word}</span>
                      <span className="draw__sub">用画告诉 TA，不能写字哦</span>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="draw__role is-guesser">🔍 你来猜 · {opp?.name ?? 'TA'} 画的</span>
                    <div className="draw__word-row">
                      <span className="draw__mask" aria-label={`${maskLen} 个字`}>
                        {hud.mask.map((ch, i) => (
                          <i key={i} className={ch === '?' ? '' : 'is-open'}>
                            {ch === '?' ? '?' : ch}
                          </i>
                        ))}
                      </span>
                      <span className="draw__sub">
                        {hud.hintStage >= 3
                          ? `三次提示都用完啦 · 已亮出 ${hud.mask.filter((ch) => ch !== '?').length} 个字`
                          : hud.hintOn
                            ? `提示 ${hud.hintStage}/3 · ${hintCountdown} 秒后再多亮一个字`
                            : `${maskLen} 个字 · ${hintCountdown} 秒后透露第一个字`}
                      </span>
                    </div>
                  </>
                )}
              </div>
              {hud.phase === 'draw' && (
                <div className={`draw__timer ${drawTimeLeftSec <= 10 ? 'is-low' : ''}`}>
                  <strong>{String(Math.floor(Math.max(0, drawTimeLeftSec) / 60)).padStart(2, '0')}:{String(Math.max(0, drawTimeLeftSec) % 60).padStart(2, '0')}</strong>
                  <small>剩余</small>
                </div>
              )}
              {hud.phase === 'draw' && (
                <div className="draw__timebar" aria-hidden="true">
                  <i style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%` }} />
                </div>
              )}
            </div>

            <div className="draw__board">
              <DrawBoard engine={engine} hud={hud} isDrawer={drawerIsMe} color={color} size={size} onDrawingChange={setDrawing} />
              <div className="draw__bubbles" aria-live="polite">
                {hud.phase === 'draw' &&
                  hud.guesses.slice(-3).map((g) => (
                    <span key={g.id} className={`draw__bubble ${g.fromMe ? 'is-me' : 'is-opp'} ${g.near ? 'is-near' : ''}`}>
                      {g.fromMe ? '你' : (opp?.name ?? 'TA')}：{g.text}
                      {g.near ? '（很接近！）' : '？'}
                    </span>
                  ))}
              </div>
            </div>

            {hud.phase === 'draw' && drawerIsMe && (
              <div className="draw__tools">
                <div className="draw__palette" role="group" aria-label="画笔颜色">
                  {DRAW_COLORS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      className={`draw__swatch ${color === c.key ? 'is-on' : ''}`}
                      style={{ background: c.value }}
                      onClick={() => setColor(c.key)}
                      aria-label={c.name}
                      aria-pressed={color === c.key}
                    />
                  ))}
                  <button
                    type="button"
                    className={`draw__eraser ${color === 'e' ? 'is-on' : ''}`}
                    onClick={() => setColor('e')}
                    aria-label="橡皮擦"
                    aria-pressed={color === 'e'}
                  >
                    ⌫
                  </button>
                </div>
                <div className="draw__actions">
                  <div className="draw__sizes" role="group" aria-label="笔刷粗细">
                    {DRAW_SIZE_VALUES.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`draw__size ${size === i ? 'is-on' : ''}`}
                        onClick={() => setSize(i)}
                        aria-label={`${['细', '中', '粗'][i]}笔`}
                        aria-pressed={size === i}
                      >
                        <i style={{ width: 5 + i * 4, height: 5 + i * 4 }} />
                      </button>
                    ))}
                  </div>
                  <button type="button" className="draw__tool" onClick={() => engine.undo()} disabled={hud.strokeCount === 0}>
                    撤销
                  </button>
                  <button type="button" className={`draw__tool ${clearArmed ? 'is-armed' : ''}`} onClick={onClear} disabled={hud.strokeCount === 0}>
                    {clearArmed ? '确认清空' : '清空'}
                  </button>
                  <button type="button" className="draw__tool draw__tool--skip" onClick={() => engine.skip()}>
                    跳过
                  </button>
                </div>
              </div>
            )}

            {hud.phase === 'draw' && !drawerIsMe && (
              <div className="draw__guess-wrap">
                <form className={`draw__guess ${shake ? 'is-shake' : ''}`} onSubmit={submitGuess}>
                  <input
                    ref={inputRef}
                    className="draw__input"
                    value={guessText}
                    onChange={(e) => setGuessText(e.target.value.slice(0, 12))}
                    placeholder="输入你猜到的词…"
                    maxLength={12}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    disabled={!guessEnabled}
                    aria-label="输入你猜到的词"
                  />
                  <button type="submit" className="btn3d btn3d--sm draw__send" disabled={!guessEnabled || !guessText.trim()}>
                    猜！
                  </button>
                </form>
                <button type="button" className="draw__skip-inline" onClick={() => engine.skip()}>
                  猜不出来？跳过这题
                </button>
              </div>
            )}

            {revealing && (
              <div className="draw__next glass">
                <span className="spinner" aria-hidden="true" />
                {hud.q + 1 >= hud.total ? '六轮画完啦，马上看画展和结果…' : `第 ${hud.q + 2} 轮马上开始，换 ${drawerIsMe ? 'TA' : '你'} 当小画家…`}
              </div>
            )}

            {!oppOnline && !showOverlay && (
              <div className="game-wait glass draw__wait">
                <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
              </div>
            )}
          </div>
        )}
      </div>

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count draw__count" key={hud.countdownLabel} aria-live="polite">
          <span className={hud.countdownLabel === 'GO!' ? 'is-go' : ''}>{hud.countdownLabel}</span>
        </div>
      )}

      {confirmExit && !showOverlay && (
        <div className="game-confirm">
          <div className="game-confirm__card glass">
            <strong>要退出这一局吗？</strong>
            <p>退出后你们都会回到游戏房间，可以重新开始。</p>
            <div className="game-confirm__btns">
              <button type="button" className="btn3d btn3d--ghost btn3d--sm" onClick={() => setConfirmExit(false)}>
                继续玩
              </button>
              <button type="button" className="btn3d btn3d--red btn3d--sm" onClick={onExit}>
                退出本局
              </button>
            </div>
          </div>
        </div>
      )}

      {showOverlay && (
        <div className={`gameover ${hud.overVisible ? 'is-show' : ''}`} aria-hidden={!hud.overVisible}>
          <div className={`gameover__card gameover__card--draw glass ${hud.maxScore > 0 && hud.totalScore >= hud.maxScore * 0.6 ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {copy.badge}
            </span>
            <p className="gameover__en">DRAW &amp; GUESS · {hud.total} ROUNDS · {hud.guessedCount} HITS</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="quiz__total draw__total">
              <strong>{hud.totalScore}</strong>
              <span>/ {hud.maxScore} 默契分</span>
            </div>
            <p className="gameover__sub">{copy.desc}</p>
            <div className="draw__recap">
              {hud.results.map((r) => (
                <div key={r.q} className={`draw__recap-row ${r.guessed ? 'is-ok' : 'is-miss'}`}>
                  <span className="draw__recap-avatar">
                    <Avatar
                      value={r.drawerIsMe ? me.avatar : opp?.avatar}
                      alt={r.drawerIsMe ? `${me.name} 画的` : opp ? `${opp.name} 画的` : '小画家头像'}
                      fill
                    />
                  </span>
                  <strong>{r.word}</strong>
                  <small>
                    {r.drawerIsMe ? '你画' : 'TA 画'} · {r.categoryName}
                  </small>
                  <em>{r.guessed && r.ms !== null ? `+${r.pts} 分 · ${(r.ms / 1000).toFixed(1)}s` : r.reason === 'skip' ? '跳过' : '没猜出'}</em>
                </div>
              ))}
              {Array.from({ length: Math.max(0, hud.total - hud.results.length) }, (_, i) => (
                <div key={`ph-${i}`} className="draw__recap-row is-miss">
                  <span className="draw__recap-avatar">…</span>
                  <strong>下一轮</strong>
                  <small>待完成</small>
                  <em>—</em>
                </div>
              ))}
            </div>
            {hud.gallery.length > 0 && (
              <div className="draw__gallery" aria-label="本局画展">
                <p className="draw__gallery-title">🖼️ 本局画展 · {hud.gallery.length} 幅作品</p>
                <div className="draw__gallery-grid">
                  {hud.gallery.map((g) => (
                    <figure key={g.q} className={`draw__art ${g.guessed ? 'is-ok' : 'is-miss'}`}>
                      <DrawThumb strokes={g.strokes} />
                      <figcaption>
                        <strong>{g.word}</strong>
                        <span>
                          {g.drawerIsMe ? '你画' : 'TA 画'} · {g.guessed ? `+${g.pts}` : '未猜中'}
                        </span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}
            {hud.bestMs !== null && (
              <p className="gameover__fun">
                最快猜中 {(hud.bestMs / 1000).toFixed(1)} 秒{hud.avgMs !== null ? ` · 平均 ${(hud.avgMs / 1000).toFixed(1)} 秒` : ''}
              </p>
            )}
            {!oppOnline && <p className="gameover__note">TA 现在掉线了，重连后才能再来一局</p>}
            <div className="gameover__btns">
              <button type="button" className="btn3d btn3d--lg btn3d--block" onClick={onRematch} disabled={rematchPending || !oppOnline}>
                {rematchPending ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> 已告诉 TA，等房主开始…
                  </>
                ) : (
                  <>
                    <RefreshIcon size={20} /> 再来一局
                  </>
                )}
              </button>
              <button type="button" className="btn3d btn3d--ghost btn3d--block" onClick={onExit}>
                返回房间
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

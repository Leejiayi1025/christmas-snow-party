import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TRUTH_CATS, TRUTH_HEAT_EMOJI, TRUTH_HEAT_HINTS, TRUTH_HEAT_LABELS, type TruthHeat } from '../../data/truth';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { NightSky, PineTree, Snowfall } from '../../three/props';
import { SnowPodium, StageCamera } from '../../three/stage';
import { badgeTexture, glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import {
  TRUTH_FOLLOW_OPTIONS,
  TRUTH_RATING_OPTIONS,
  TRUTH_REACTIONS,
  TRUTH_SKIP_PENALTY,
  TruthEngine,
  type TruthHudState,
  type TruthReaction,
} from './engine';

/* ───────────────────────── CSS 3D dice (no WebGL needed) ───────────────────────── */

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Faces: front=1, back=6, right=3, left=4, top=2, bottom=5. */
const DICE_FACES: Array<{ v: number; cls: string }> = [
  { v: 1, cls: 'front' },
  { v: 6, cls: 'back' },
  { v: 3, cls: 'right' },
  { v: 4, cls: 'left' },
  { v: 2, cls: 'top' },
  { v: 5, cls: 'bottom' },
];

/** Cube rotations that bring each face to the front. */
const DICE_ORIENT: Record<number, string> = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(-90deg) rotateY(0deg)',
  3: 'rotateX(0deg) rotateY(-90deg)',
  4: 'rotateX(0deg) rotateY(90deg)',
  5: 'rotateX(90deg) rotateY(0deg)',
  6: 'rotateX(0deg) rotateY(180deg)',
};

function Dice3D({ value, size = 64, rolling = false, idle = false, className = '' }: { value: number; size?: number; rolling?: boolean; idle?: boolean; className?: string }) {
  const face = Math.min(6, Math.max(1, Math.round(value)));
  return (
    <span
      className={`truth-dice ${rolling ? 'is-rolling' : ''} ${idle ? 'is-idle' : ''} ${className}`.trim()}
      style={{ '--dice-size': `${size}px` } as CSSProperties}
      role="img"
      aria-label={`骰子 ${face} 点`}
    >
      <span className="truth-dice__cube" style={rolling ? undefined : { transform: DICE_ORIENT[face] }}>
        {DICE_FACES.map((f) => (
          <span key={f.v} className={`truth-dice__face is-${f.cls}`}>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} className={PIPS[f.v].includes(i) ? 'is-pip' : ''} />
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

function heatText(h: TruthHeat) {
  return `${TRUTH_HEAT_EMOJI[h]} ${TRUTH_HEAT_LABELS[h]}`;
}

const HEAT_DICE: Array<{ h: TruthHeat; n: string }> = [
  { h: 0, n: '1–2' },
  { h: 1, n: '3–4' },
  { h: 2, n: '5' },
  { h: 3, n: '6' },
];

function HeatLegend() {
  return (
    <div className="truth__dice-legend" aria-label="点数对应的尺度">
      {HEAT_DICE.map((d) => (
        <span key={d.h} className={`is-heat-${d.h}`}>
          <b>{d.n}</b>
          {heatText(d.h)}
        </span>
      ))}
    </div>
  );
}

function HeatGrid() {
  return (
    <div className="truth__heat-grid" aria-label="点数对应的尺度">
      {HEAT_DICE.map((d) => (
        <span key={d.h} className={`truth__heat-chip is-heat-${d.h}`}>
          <b>{d.n}</b>
          <em>{heatText(d.h)}</em>
        </span>
      ))}
    </div>
  );
}

function Waiting({ avatar, name, text }: { avatar?: string; name: string; text: string }) {
  return (
    <div className="truth__waiting glass">
      <Avatar value={avatar} alt={name} />
      <span className="truth__waiting-text">
        <b>{name}</b> {text}
        <span className="truth__dots-anim" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </span>
    </div>
  );
}

/* ───────────────────────── 3D stage ───────────────────────── */

function Stage({
  myVariant,
  oppVariant,
  myName,
  oppName,
  mood,
  cheerKey,
  moodAt,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  mood: 'idle' | 'hot';
  cheerKey: number;
  moodAt: number;
}) {
  const glowTex = useMemo(() => glowTexture(), []);
  const qTex = useMemo(() => badgeTexture('?', '#ffe4ea', '#fb7185', '#ffffff', '#7f1d1d'), []);
  const hotTex = useMemo(() => badgeTexture('♥', '#ffe9b8', '#f43f5e', '#ffffff', '#7f1d1d'), []);
  const tex = mood === 'hot' ? hotTex : qTex;
  const badgeRef = useRef<THREE.Sprite>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const myAnim = useRef<MascotAnim>({});
  const oppAnim = useRef<MascotAnim>({});

  useEffect(() => {
    if (cheerKey > 0) {
      const now = performance.now();
      myAnim.current.cheerAt = now;
      oppAnim.current.cheerAt = now;
    }
  }, [cheerKey]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const now = performance.now();
    const age = moodAt ? (now - moodAt) / 1000 : 99;
    const pop = age >= 0 && age < 0.6 ? 1 + Math.sin((age / 0.6) * Math.PI) * 0.3 : 1;
    if (badgeRef.current) {
      badgeRef.current.position.y = 2.34 + Math.sin(t * 2.2) * 0.09;
      badgeRef.current.position.z = 0.3;
      badgeRef.current.scale.setScalar(1.46 * pop);
      badgeRef.current.material.rotation = Math.sin(t * 1.1) * 0.12;
    }
    if (glowRef.current) {
      const gm = glowRef.current.material as THREE.SpriteMaterial;
      gm.opacity = 0.36 + Math.sin(t * 2.6) * 0.08 + (age >= 0 && age < 1.1 ? 0.3 * (1 - age / 1.1) : 0);
      glowRef.current.position.y = 2.34 + Math.sin(t * 2.2) * 0.09;
    }
  });

  return (
    <>
      <StageCamera halfH={3.0} fov={34} tilt={4} back={1.2} />
      <NightSky radius={70} moonPosition={[5.6, 4.6, -28]} />
      <hemisphereLight args={['#ffd3dc', '#3a1830', 1.0]} />
      <ambientLight intensity={0.24} color="#ffb9c8" />
      <directionalLight
        position={[-5, 11, 8]}
        intensity={2.1}
        color="#ffe4d6"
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
      <directionalLight position={[6, 5, -8]} intensity={1.0} color="#ff8fa8" />
      <pointLight position={[0, 3.2, 1.4]} intensity={28} distance={10} decay={2} color="#ff7a8a" />

      <SnowPodium radius={3.25} rimRadius={3.15} />

      <PineTree position={[-2.45, 0, -1.35]} height={2.5} radius={0.72} star lights={14} />
      <PineTree position={[2.45, 0, -1.35]} height={2.3} radius={0.68} lights={12} />
      <PineTree position={[0.72, 0, -1.95]} height={1.9} radius={0.58} />

      <group position={[-1.34, 0, 0.25]} rotation={[0, 0.26, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.95} />
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#ff9db0'} position={[0, 2.55, 0]} width={1.5} />
      </group>
      <group position={[1.34, 0, 0.25]} rotation={[0, -0.26, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.95} />
        <NameTag name={oppName} color={oppVariant === 'host' ? '#ffd36b' : '#ff9db0'} position={[0, 2.55, 0]} width={1.5} />
      </group>

      <sprite ref={glowRef} position={[0, 2.62, 0.1]} scale={[4.8, 4.8, 1]} renderOrder={4}>
        <spriteMaterial map={glowTex} color={mood === 'hot' ? '#ff5a7a' : '#ffd36b'} transparent opacity={0.36} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite ref={badgeRef} position={[0, 2.62, 0.3]} scale={[1.52, 1.52, 1]} renderOrder={6}>
        <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </sprite>

      <Snowfall count={quality.coarse ? 70 : 120} area={[13, 7, 8]} center={[0, 2.6, 0]} speed={1.2} size={0.075} />
      <fog attach="fog" args={['#1c0a18', 16, 40]} />
    </>
  );
}

interface FloatItem {
  key: number;
  e: number;
  from: 'me' | 'opp';
  side: number;
}

const HOT_PHASES = new Set(['question', 'rating', 'followup', 'followRating', 'reveal']);

export function TruthGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new TruthEngine(session.round, session.seed, isHost, client, { hud: () => refreshRef.current() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, isHost],
  );
  const [hud, setHud] = useState<TruthHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [cheerKey, setCheerKey] = useState(0);
  const [moodAt, setMoodAt] = useState(0);
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);

  useEffect(() => {
    engine.setOppOnline(oppOnline);
  }, [engine, oppOnline]);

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
      engine.dispose();
    };
  }, [engine]);

  // confetti + mascot cheer when a hot round is revealed
  const lastRevealAt = useRef(0);
  useEffect(() => {
    const r = hud.reveal;
    if (!r || r.at === lastRevealAt.current) return;
    lastRevealAt.current = r.at;
    if (r.skipped || hud.overVisible) return;
    if (r.heat >= 2 || r.rating === 2) {
      setMoodAt(performance.now());
      setCheerKey((k) => k + 1);
      burstConfetti({ y: window.innerHeight * 0.24, count: 26, power: 460, spread: Math.PI * 1.3 });
    }
  }, [hud.reveal, hud.overVisible]);

  const overShown = useRef(false);
  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    if (hud.result === 'win') {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
    }
  }, [hud.overVisible, hud.result]);

  // reaction bubbles
  const lastReactKey = useRef(0);
  useEffect(() => {
    const r: TruthReaction | null = hud.lastReact;
    if (!r || r.key === lastReactKey.current) return;
    lastReactKey.current = r.key;
    setFloats((prev) => {
      const item: FloatItem = { key: r.key, e: r.e, from: r.from, side: prev.length % 2 };
      return [...prev.slice(-4), item];
    });
    window.setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.key !== r.key));
    }, 1700);
  }, [hud.lastReact]);

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const oppName = opp?.name ?? 'TA';
  const p = hud.question;
  const cat = hud.category;
  const reveal = hud.reveal;
  const heat = hud.heat;
  const isRoller = hud.rollerIsMe;
  const rollerName = isRoller ? '你' : oppName;
  const raterName = isRoller ? oppName : '你';
  const showOverlay = hud.phase === 'over';
  const hot = !showOverlay && heat >= 2 && HOT_PHASES.has(hud.phase);
  const timeSec = Math.ceil(hud.timeLeftMs / 1000);
  const qBase = hud.dice + 2;
  const catChip = (c: { emoji: string; name: string; color: string }) => (
    <span className="truth__cat" style={{ color: c.color, borderColor: `${c.color}88`, background: `${c.color}1f` }}>
      {c.emoji} {c.name}
    </span>
  );
  const heatChip = (h: TruthHeat) => (
    <span className={`truth__heat-tag is-heat-${h}`}>
      {TRUTH_HEAT_EMOJI[h]} {TRUTH_HEAT_LABELS[h]}
    </span>
  );
  const ruleBar = (frac: number, revealMode = false) => (
    <div className="truth__timebar" aria-hidden="true">
      <i className={revealMode ? 'is-reveal' : ''} style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%` }} />
    </div>
  );
  const ratingLabel = (rating: number | null, followRating: number | null) =>
    rating === 2 ? '太坦诚了' : rating === 1 ? '勉强过关' : followRating === 1 ? '追问过关' : '追问仍敷衍';

  return (
    <div className="truth">
      <div className="truth__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 34, near: 0.2, far: 180, position: [0, 1.9, 11.2] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#1c0a18']} />
          <Stage
            myVariant={myVariant}
            oppVariant={oppVariant}
            myName={me.name}
            oppName={oppName}
            mood={hot ? 'hot' : 'idle'}
            cheerKey={cheerKey}
            moodAt={moodAt}
          />
        </Canvas>
      </div>

      <div className="truth__ui">
        <header className="truth__top">
          <button type="button" className="icon-btn truth__back" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="truth__round-pill glass">
            <span className="truth__round-pill-icon" aria-hidden="true">
              🎲
            </span>
            <span className="truth__round-pill-text">{hud.phase === 'countdown' ? '准备开始' : `第 ${hud.roundIdx + 1} / ${hud.total} 轮`}</span>
          </div>
          <div className="truth__hearts glass" aria-label={`心跳值 你 ${hud.myScore}，TA ${hud.oppScore}`}>
            <span className="truth__heart-side is-me">
              <Avatar value={me.avatar} alt={me.name} />
              <strong key={`m-${hud.myScore}`}>{hud.myScore}</strong>
            </span>
            <em aria-hidden="true">♥</em>
            <span className="truth__heart-side is-opp">
              <strong key={`o-${hud.oppScore}`}>{hud.oppScore}</strong>
              <Avatar value={opp?.avatar} alt={oppName} />
            </span>
          </div>
        </header>

        <div className="truth__rounds" aria-hidden="true">
          {Array.from({ length: hud.total }, (_, i) => {
            const h = hud.history[i];
            const state = h ? (h.skipped ? 'is-skip' : `is-heat-${h.heat}`) : '';
            const side = h ? (h.byMe ? 'is-mine' : 'is-opp') : '';
            const cur = hud.phase !== 'countdown' && hud.phase !== 'over' && i === hud.roundIdx ? 'is-current' : '';
            return <span key={i} className={`truth__round-seg ${state} ${side} ${cur}`.trim()} />;
          })}
        </div>

        <div className="truth__space" aria-hidden="true" />

        <div className="truth__body">
          <div className="truth__center" key={`${hud.phase}-${hud.roundIdx}`}>
            {/* ── countdown / intro ── */}
            {hud.phase === 'countdown' && (
              <div className="truth__card truth__intro glass">
                <p className="truth__eyebrow">TRUTH NIGHT · DICE EDITION</p>
                <h2 className="truth__intro-title">真心话 · 骰子之夜</h2>
                <div className="truth__intro-dice" aria-hidden="true">
                  <span className="truth__intro-die is-tilt-l">
                    <Dice3D value={1} size={48} idle />
                  </span>
                  <span className="truth__intro-die is-main">
                    <Dice3D value={6} size={92} idle />
                  </span>
                  <span className="truth__intro-die is-tilt-r">
                    <Dice3D value={5} size={48} idle />
                  </span>
                </div>
                <p className="truth__intro-sub">12 轮轮流掷骰子 · 点数决定今晚的尺度</p>
                <HeatGrid />
                <p className="truth__intro-tip">答得越坦诚，心跳值越高；被说「敷衍」还要接追问哦～</p>
              </div>
            )}

            {/* ── roll ── */}
            {hud.phase === 'roll' && (
              <>
                <div className={`truth__card truth__card--roll glass ${isRoller ? 'is-me' : 'is-opp'}`}>
                  <div className="truth__meta">
                    <span className="truth__round-chip">第 {hud.roundIdx + 1} 轮</span>
                    <span className={`truth__role ${isRoller ? 'is-me' : 'is-opp'}`}>
                      <Avatar value={isRoller ? me.avatar : opp?.avatar} alt={rollerName} />
                      {isRoller ? '你的回合' : `${oppName} 的回合`}
                    </span>
                    <span className={`truth__timer ${timeSec <= 5 ? 'is-low' : ''}`}>{timeSec}s</span>
                  </div>
                  <div className="truth__turn">
                    <h2 className="truth__turn-title">{isRoller ? '轮到你掷骰子' : `轮到 ${oppName} 掷骰子`}</h2>
                    <p className="truth__turn-sub">{isRoller ? '点数决定这一轮的尺度，敢不敢掷？' : 'TA 正在纠结掷骰子，等一下下～'}</p>
                  </div>
                  <div className="truth__roll-hero">
                    <span className="truth__roll-glow" aria-hidden="true" />
                    <Dice3D value={6} size={104} idle />
                  </div>
                  <HeatLegend />
                  {ruleBar(hud.timeFrac)}
                </div>
                {isRoller ? (
                  <div className="truth__actions">
                    <button type="button" className="btn3d btn3d--lg btn3d--block truth__roll-btn" onClick={() => engine.roll()}>
                      <span aria-hidden="true">🎲</span> 掷骰子
                    </button>
                    <p className="truth__actions-note">15 秒不掷会自动帮你掷出</p>
                  </div>
                ) : (
                  <Waiting avatar={opp?.avatar} name={oppName} text="正在掷骰子" />
                )}
              </>
            )}

            {/* ── rolling ── */}
            {hud.phase === 'rolling' && (
              <div className="truth__card truth__rolling glass">
                <div className="truth__rolling-hero">
                  <span className="truth__rolling-ring" aria-hidden="true" />
                  <span className="truth__rolling-glow" aria-hidden="true" />
                  <Dice3D value={hud.dice} size={124} rolling />
                </div>
                <h2 className="truth__rolling-title">{isRoller ? '你掷出了骰子' : `${oppName} 掷出了骰子`}</h2>
                <p className="truth__rolling-sub">
                  骰子滚动中，看看今晚会抽到什么尺度
                  <span className="truth__dots-anim" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </p>
                <HeatLegend />
              </div>
            )}

            {/* ── question ── */}
            {hud.phase === 'question' && (
              <>
                <div className={`truth__card truth__question-card glass is-heat-${heat} ${isRoller ? 'is-me' : 'is-opp'}`}>
                  <div className="truth__meta">
                    {catChip(cat)}
                    <span className={`truth__role ${isRoller ? 'is-me' : 'is-opp'}`}>
                      <Avatar value={isRoller ? me.avatar : opp?.avatar} alt={rollerName} />
                      {isRoller ? '轮到你回答' : `${oppName} 回答中`}
                    </span>
                    <span className={`truth__timer ${timeSec <= 10 ? 'is-low' : ''}`}>{timeSec}s</span>
                  </div>
                  <div className="truth__dice-strip">
                    <Dice3D value={hud.dice} size={44} />
                    <div className="truth__dice-strip-main">
                      <strong>
                        骰子 {hud.dice} 点 · {heatChip(heat)}
                      </strong>
                      <small>{TRUTH_HEAT_HINTS[heat]}</small>
                    </div>
                    <span className="truth__pot">+{qBase}♥</span>
                  </div>
                  <div className="truth__q-block">
                    <h2 className="truth__question">{p.q}</h2>
                  </div>
                  <p className="truth__cue">
                    {isRoller ? '看着 TA 的眼睛，把真实答案大声说出来，答完点下面的按钮' : `听 ${oppName} 回答，答完后由你来评价够不够坦诚`}
                  </p>
                  {ruleBar(hud.timeFrac)}
                </div>
                {isRoller ? (
                  <div className="truth__actions">
                    <button type="button" className="btn3d btn3d--lg btn3d--block truth__done-btn" onClick={() => engine.done()}>
                      ✓ 答完啦
                    </button>
                    <button type="button" className="btn3d btn3d--ghost btn3d--block truth__skip-btn" onClick={() => engine.skip()} disabled={hud.mySkips <= 0}>
                      {hud.mySkips > 0 ? (
                        <>
                          <span>跳过本题</span>
                          <span className="truth__skip-penalty">-{TRUTH_SKIP_PENALTY} ♥</span>
                          <span className="truth__skip-left">剩 {hud.mySkips} 次</span>
                        </>
                      ) : (
                        '跳过次数已用完'
                      )}
                    </button>
                  </div>
                ) : (
                  <Waiting avatar={opp?.avatar} name={oppName} text="正在组织答案" />
                )}
              </>
            )}

            {/* ── rating ── */}
            {hud.phase === 'rating' && (
              <>
                <div className={`truth__card truth__question-card glass is-heat-${heat} ${!isRoller ? 'is-me' : 'is-opp'}`}>
                  <div className="truth__meta">
                    {catChip(cat)}
                    <span className={`truth__role ${!isRoller ? 'is-me' : 'is-opp'}`}>
                      <Avatar value={!isRoller ? me.avatar : opp?.avatar} alt={raterName} />
                      {!isRoller ? '轮到你评价' : `等 ${oppName} 评价`}
                    </span>
                    <span className={`truth__timer ${timeSec <= 5 ? 'is-low' : ''}`}>{timeSec}s</span>
                  </div>
                  <div className="truth__dice-strip">
                    <Dice3D value={hud.dice} size={40} />
                    <div className="truth__dice-strip-main">
                      <strong>
                        骰子 {hud.dice} 点 · {heatChip(heat)}
                      </strong>
                      <small>基础 +{qBase} 心跳 · 评价还能加成</small>
                    </div>
                    <span className="truth__pot">+{qBase}♥</span>
                  </div>
                  <div className="truth__q-block truth__q-block--compact">
                    <h2 className="truth__question truth__question--small">{p.q}</h2>
                  </div>
                  <p className="truth__cue">
                    {!isRoller ? `${oppName} 答完啦，你觉得这个回答够不够坦诚？` : `${oppName} 正在评价你的回答，紧张一下～`}
                  </p>
                  {ruleBar(hud.timeFrac)}
                </div>
                {!isRoller ? (
                  <div className="truth__choices" role="group" aria-label="评价对方的回答">
                    {TRUTH_RATING_OPTIONS.map((o) => (
                      <button key={o.v} type="button" className={`truth__choice glass is-rate-${o.v}`} onClick={() => engine.rate(o.v)}>
                        <span className="truth__choice-emoji">{o.emoji}</span>
                        <span className="truth__choice-main">
                          <strong>{o.label}</strong>
                          <small>{o.hint}</small>
                        </span>
                        <span className="truth__choice-pts">{o.bonus > 0 ? `+${o.bonus}♥` : '追问'}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <Waiting avatar={opp?.avatar} name={oppName} text="正在评价你的回答" />
                )}
              </>
            )}

            {/* ── follow-up ── */}
            {(hud.phase === 'followup' || hud.phase === 'followRating') && (
              <>
                <div className="truth__card truth__followup-card glass">
                  <div className="truth__meta">
                    <span className="truth__cat truth__cat--follow">🤨 追问时间</span>
                    <span className={`truth__role ${isRoller ? 'is-me' : 'is-opp'}`}>
                      <Avatar value={isRoller ? me.avatar : opp?.avatar} alt={rollerName} />
                      {hud.phase === 'followup'
                        ? isRoller
                          ? '轮到你回答追问'
                          : `${oppName} 正在回答追问`
                        : !isRoller
                          ? '轮到你评价追问'
                          : `等 ${oppName} 评价你的追问`}
                    </span>
                    <span className={`truth__timer ${timeSec <= 5 ? 'is-low' : ''}`}>{timeSec}s</span>
                  </div>
                  <p className="truth__followup-origin">
                    <span>上一题</span>「{p.q}」被判定为 <b>在敷衍</b>
                  </p>
                  <div className="truth__follow">
                    <span className="truth__follow-tag">💬 追问</span>
                    <p>{p.follow}</p>
                  </div>
                  <p className="truth__cue">
                    {hud.phase === 'followup'
                      ? isRoller
                        ? '这次认真回答，答完由 TA 重新评价'
                        : '这次要好好回答哦～'
                      : !isRoller
                        ? '回答完追问了，这次你满意吗？'
                        : `${oppName} 正在评价你的追问回答…`}
                  </p>
                  {ruleBar(hud.timeFrac, true)}
                </div>
                {hud.phase === 'followup' ? (
                  isRoller ? (
                    <div className="truth__actions">
                      <button type="button" className="btn3d btn3d--lg btn3d--block truth__follow-done-btn" onClick={() => engine.followDone()}>
                        ✓ 认真答完啦
                      </button>
                    </div>
                  ) : (
                    <Waiting avatar={opp?.avatar} name={oppName} text="正在回答追问" />
                  )
                ) : !isRoller ? (
                  <div className="truth__choices truth__choices--two" role="group" aria-label="评价追问回答">
                    {TRUTH_FOLLOW_OPTIONS.map((o) => (
                      <button key={o.v} type="button" className={`truth__choice glass is-rate-${o.v === 1 ? 2 : 0}`} onClick={() => engine.followRate(o.v)}>
                        <span className="truth__choice-emoji">{o.emoji}</span>
                        <span className="truth__choice-main">
                          <strong>{o.label}</strong>
                          <small>{o.hint}</small>
                        </span>
                        <span className="truth__choice-pts">{o.bonus > 0 ? `+${o.bonus}♥` : '+0♥'}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <Waiting avatar={opp?.avatar} name={oppName} text="正在评价你的追问回答" />
                )}
              </>
            )}

            {/* ── reveal ── */}
            {(hud.phase === 'reveal' || hud.phase === 'over') && reveal && (
              <div className={`truth__card truth__reveal glass is-heat-${reveal.heat} ${reveal.skipped ? 'is-skip' : ''}`}>
                <div className="truth__meta">
                  {catChip(TRUTH_CATS[reveal.cat])}
                  <span className={`truth__role ${reveal.byMe ? 'is-me' : 'is-opp'}`}>
                    <Avatar value={reveal.byMe ? me.avatar : opp?.avatar} alt={reveal.byMe ? me.name : oppName} />
                    {reveal.byMe ? '你的回答' : `${oppName} 的回答`}
                  </span>
                  <span className="truth__timer">心跳揭晓</span>
                </div>
                <div className="truth__reveal-head">
                  <div className="truth__reveal-die">
                    <Dice3D value={reveal.dice} size={62} />
                  </div>
                  <div className="truth__reveal-score">
                    <span>
                      {reveal.byMe ? '你' : oppName} {reveal.skipped ? '跳过本题' : '这轮拿到'}
                    </span>
                    <strong className={reveal.delta >= 0 ? 'is-plus' : 'is-minus'}>
                      {reveal.delta > 0 ? '+' : ''}
                      {reveal.delta}
                      <small>♥</small>
                    </strong>
                  </div>
                  <span className={`truth__reveal-chip is-heat-${reveal.heat}`}>
                    {TRUTH_HEAT_EMOJI[reveal.heat]} {TRUTH_HEAT_LABELS[reveal.heat]}
                  </span>
                </div>
                <div className="truth__breakdown">
                  {reveal.skipped ? (
                    <>
                      <span className="is-minus">
                        跳过 -{TRUTH_SKIP_PENALTY} ♥
                      </span>
                      <span>最低扣到 0</span>
                      <span>还剩 {Math.max(0, reveal.byMe ? hud.mySkips : hud.oppSkips)} 次机会</span>
                    </>
                  ) : (
                    <>
                      <span>
                        🎲 {reveal.dice} + 2 = {reveal.base} 基础
                      </span>
                      <span className={reveal.bonus > 0 ? 'is-plus' : ''}>
                        {reveal.rating === 2 ? '💯' : reveal.rating === 1 ? '😌' : reveal.followRating === 1 ? '🥰' : '😤'} {ratingLabel(reveal.rating, reveal.followRating)}{' '}
                        {reveal.bonus > 0 ? `+${reveal.bonus}` : '+0'}
                      </span>
                    </>
                  )}
                </div>
                <div className="truth__q-block truth__q-block--reveal">
                  <h2 className="truth__question truth__question--reveal">{reveal.q}</h2>
                </div>
                {!reveal.skipped && reveal.rating === 0 && (
                  <div className="truth__follow">
                    <span className="truth__follow-tag">💬 继续聊</span>
                    <p>{p.follow}</p>
                  </div>
                )}
                {ruleBar(hud.timeFrac, true)}
                <p className="truth__cue truth__cue--center">
                  {hud.roundIdx + 1 >= hud.total ? '12 轮全部结束，马上结算今晚的真心话大王…' : reveal.skipped ? '没关系，下一轮马上开始…' : '继续聊两句，下一轮马上开始…'}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="truth__bottom">
          <div className="truth__reacts" role="group" aria-label="实时反应表情">
            <span className="truth__reacts-label">丢个反应</span>
            {TRUTH_REACTIONS.map((e, i) => (
              <button key={e} type="button" className="truth__react-btn" onClick={() => engine.react(i)} disabled={showOverlay} aria-label={`发送反应 ${e}`}>
                {e}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* floating reactions */}
      <div className="truth__floats" aria-hidden="true">
        {floats.map((f) => (
          <span key={f.key} className={`truth__float is-${f.from} is-side-${f.side}`}>
            {f.e}
            <small>{f.from === 'me' ? '你' : oppName}</small>
          </span>
        ))}
      </div>

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count truth__count" key={hud.countdownLabel} aria-live="polite">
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
        <div className={`gameover truth__over ${hud.overVisible ? 'is-show' : ''}`} aria-hidden={!hud.overVisible}>
          <div className={`gameover__card gameover__card--truth glass ${hud.result === 'win' ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {hud.result === 'win' ? '👑' : hud.result === 'draw' ? '💞' : '💌'}
            </span>
            <p className="gameover__en">TRUTH NIGHT · DICE EDITION</p>
            <h2 className="gameover__title">
              {hud.result === 'win' ? '真心话大王：你！' : hud.result === 'draw' ? '心跳值打平！' : `真心话大王：${oppName}`}
            </h2>
            <div className="truth__final">
              <div className={hud.result === 'win' ? 'is-best' : ''}>
                <span>
                  <Avatar value={me.avatar} alt={me.name} /> 你
                </span>
                <strong>{hud.myScore}</strong>
                <small>心跳值</small>
              </div>
              <em>VS</em>
              <div className={hud.result === 'lose' ? 'is-best' : ''}>
                <span>
                  <Avatar value={opp?.avatar} alt={oppName} /> {oppName}
                </span>
                <strong>{hud.oppScore}</strong>
                <small>心跳值</small>
              </div>
            </div>
            <div className="truth__dots" aria-label="本局各轮心跳值">
              {hud.history.map((h, i) => (
                <span
                  key={i}
                  className={`truth__dot ${h.byMe ? 'is-me' : 'is-opp'} is-heat-${h.skipped ? 0 : h.heat}`}
                  title={`第 ${i + 1} 轮 骰子${h.dice} ${h.delta > 0 ? '+' : ''}${h.delta} 心跳`}
                >
                  {h.skipped ? '·' : '♥'}
                </span>
              ))}
            </div>
            <p className="gameover__sub">
              {hud.result === 'win'
                ? `12 轮骰子真心话，你的坦诚把心跳值拉到了 ${hud.myScore}，今晚的真心话大王就是你！`
                : hud.result === 'draw'
                  ? `两个人都拿到 ${hud.myScore} 心跳值，坦诚程度一模一样，这就是天生一对吧。`
                  : `${oppName} 拿到 ${hud.oppScore} 心跳值，下一局答得更坦诚、多给 TA 一点「太坦诚了」就能翻盘～`}
            </p>
            <div className="truth__recap-head">
              <span>📜 12 轮回顾</span>
              <small>上下滑动查看</small>
            </div>
            <div className="truth__recap" aria-label="12 轮回顾">
              {hud.history.map((h, i) => (
                <div key={i} className={`truth__recap-row ${h.byMe ? 'is-me' : 'is-opp'} ${h.skipped ? 'is-skip' : ''}`}>
                  <span className="truth__recap-no">{i + 1}</span>
                  <span className="truth__recap-dice">🎲{h.dice}</span>
                  <span className="truth__recap-q" title={h.q}>
                    {h.byMe ? '你' : oppName}：{h.q}
                  </span>
                  <strong>
                    {h.delta > 0 ? '+' : ''}
                    {h.delta}♥
                  </strong>
                </div>
              ))}
            </div>
            <p className="gameover__fun">小提示：骰子 1–2 微甜 / 3–4 心动 / 5 火辣 / 6 上头；基础心跳 = 点数 + 2，评价与追问还能加成，答案没有对错，舒服最重要。</p>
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


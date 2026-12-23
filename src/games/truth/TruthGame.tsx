import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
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
  HEAT_LABELS,
  HEAT_POINTS,
  TRUTH_ANSWER_MS,
  TRUTH_REACTIONS,
  TRUTH_REVEAL_MS,
  TruthEngine,
  type TruthHudState,
  type TruthReaction,
} from './engine';

const LETTERS = ['A', 'B', 'C', 'D'];
const HEAT_EMOJI = ['🌱', '💗', '🔥', '🌶️'];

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

  // keep polling once all questions are done so `overVisible` flips after the last reveal
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 120);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

  // confetti + mascot cheer when a spicy answer is revealed
  const lastRevealAt = useRef(0);
  useEffect(() => {
    const r = hud.reveal;
    if (!r || r.at === lastRevealAt.current) return;
    lastRevealAt.current = r.at;
    if (r.pick === null || hud.overVisible) return;
    if (r.heat >= 2) {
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

  // keyboard 1–4 / A–D when it is my turn
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const map: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3 };
      const idx = map[e.code];
      if (idx === undefined) return;
      if (hud.phase === 'question' && hud.answererIsMe && hud.myPick === null) {
        e.preventDefault();
        engine.pick(idx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, hud.phase, hud.answererIsMe, hud.myPick]);

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const q = hud.question;
  const cat = hud.category;
  const reveal = hud.reveal;
  const revealing = hud.phase === 'reveal' || hud.phase === 'over';
  const showOverlay = hud.phase === 'over';
  const timeSec = Math.ceil(hud.timeLeftMs / 1000);
  const timeFrac = hud.phase === 'question' ? hud.timeLeftMs / TRUTH_ANSWER_MS : hud.phase === 'reveal' ? hud.timeLeftMs / TRUTH_REVEAL_MS : 0;
  const canPick = hud.phase === 'question' && hud.answererIsMe && hud.myPick === null;
  const oppName = opp?.name ?? 'TA';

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
            mood={reveal && reveal.heat >= 2 ? 'hot' : 'idle'}
            cheerKey={cheerKey}
            moodAt={moodAt}
          />
        </Canvas>
      </div>

      <div className="truth__ui">
        <div className="truth__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="truth__progress glass">{hud.phase === 'countdown' ? '准备开始' : `真心话 · 第 ${hud.qIndex + 1} / ${hud.total} 题`}</div>
          <div className="truth__hearts glass" aria-label={`心跳值 你 ${hud.myScore}，TA ${hud.oppScore}`}>
            <span>
              <Avatar value={me.avatar} alt={me.name} />
              <strong key={`m-${hud.myScore}`}>{hud.myScore}</strong>
            </span>
            <em>♥</em>
            <span>
              <strong key={`o-${hud.oppScore}`}>{hud.oppScore}</strong>
              <Avatar value={opp?.avatar} alt={oppName} />
            </span>
          </div>
        </div>

        <div className="truth__space" aria-hidden="true" />

        <div className="truth__body">
          <div className={`truth__card glass ${hud.answererIsMe ? 'is-me' : 'is-opp'}`}>
            <div className="truth__meta">
              <span className="truth__cat" style={{ color: cat.color, borderColor: `${cat.color}99`, background: `${cat.color}22` }}>
                {cat.emoji} {cat.name}
              </span>
              <span className={`truth__role ${hud.answererIsMe ? 'is-me' : 'is-opp'}`}>
                {hud.phase === 'reveal' || hud.phase === 'over' ? (
                  reveal?.byMe ? (
                    <>
                      <Avatar value={me.avatar} alt={me.name} /> 你的回答
                    </>
                  ) : (
                    <>
                      <Avatar value={opp?.avatar} alt={oppName} /> {oppName} 的回答
                    </>
                  )
                ) : hud.answererIsMe ? (
                  <>
                    <Avatar value={me.avatar} alt={me.name} /> 轮到你回答
                  </>
                ) : (
                  <>
                    <Avatar value={opp?.avatar} alt={oppName} /> {oppName} 回答中
                  </>
                )}
              </span>
              <span className={`truth__timer ${hud.phase === 'question' && timeSec <= 5 ? 'is-low' : ''}`}>
                {hud.phase === 'question' ? `${timeSec}s` : hud.phase === 'reveal' ? '心跳揭晓' : hud.phase === 'over' ? '完成' : '准备'}
              </span>
            </div>

            <h2 className="truth__question">{q.q}</h2>
            <p className="truth__cue">
              {revealing && reveal
                ? reveal.pick === null
                  ? '时间到，没来得及回答，这题错过了～'
                  : `${reveal.byMe ? '你' : oppName} 选了「${q.opts[reveal.pick]}」· ${HEAT_LABELS[reveal.heat]}回答 +${reveal.pts} 心跳值`
                : hud.answererIsMe
                  ? '选最接近你真实想法的答案，越坦诚心跳值越高'
                  : `${oppName} 正在选答案，你可以丢个表情催一催`}
            </p>
            <div className="truth__timebar" aria-hidden="true">
              <i className={revealing ? 'is-reveal' : ''} style={{ width: `${Math.max(0, Math.min(1, timeFrac)) * 100}%` }} />
            </div>
          </div>

          <div className="truth__opts" role="group" aria-label="真心话选项">
            {q.opts.map((label, i) => {
              const heat = q.heat[i];
              const chosen = revealing ? reveal?.pick === i : hud.myPick === i;
              const dim = revealing && reveal?.pick !== null && reveal?.pick !== i;
              const missed = revealing && reveal?.pick === null;
              const cls = ['truth__opt', 'glass', chosen ? 'is-chosen' : '', dim || missed ? 'is-dim' : '', `is-heat-${heat}`].filter(Boolean).join(' ');
              return (
                <button key={i} type="button" className={cls} disabled={!canPick} onClick={() => engine.pick(i)}>
                  <span className="truth__letter">{LETTERS[i]}</span>
                  <span className="truth__opt-main">
                    <span className="truth__opt-text">{label}</span>
                    <span className={`truth__heat is-heat-${heat}`}>
                      {HEAT_EMOJI[heat]} {HEAT_LABELS[heat]} · +{HEAT_POINTS[heat]} 心跳
                    </span>
                  </span>
                  {chosen && <span className="truth__chosen">♥</span>}
                </button>
              );
            })}
          </div>

          {revealing && reveal && reveal.pick !== null && (
            <div className="truth__follow glass" key={reveal.at}>
              <span className="truth__follow-tag">💬 追问</span>
              <p>{q.follow}</p>
            </div>
          )}

          <div className="truth__foot">
            <div className="truth__reacts" role="group" aria-label="实时反应表情">
              <span className="truth__reacts-label">丢个反应</span>
              {TRUTH_REACTIONS.map((e, i) => (
                <button key={e} type="button" className="truth__react-btn" onClick={() => engine.react(i)} disabled={showOverlay} aria-label={`发送反应 ${e}`}>
                  {e}
                </button>
              ))}
            </div>
          </div>

          {!oppOnline && !showOverlay && (
            <div className="game-wait glass truth__wait">
              <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
            </div>
          )}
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
        <div className={`gameover ${hud.overVisible ? 'is-show' : ''}`} aria-hidden={!hud.overVisible}>
          <div className={`gameover__card gameover__card--truth glass ${hud.result === 'win' ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {hud.result === 'win' ? '👑' : hud.result === 'draw' ? '💞' : '💌'}
            </span>
            <p className="gameover__en">TRUTH NIGHT · HEARTBEAT</p>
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
            <div className="truth__dots" aria-label="本局各题心跳值">
              {hud.history.map((h, i) => (
                <span key={i} className={`truth__dot ${h.byMe ? 'is-me' : 'is-opp'} is-heat-${h.pick === null ? 0 : h.heat}`} title={`第 ${i + 1} 题 +${h.pts}`}>
                  {h.pick === null ? '·' : '♥'}
                </span>
              ))}
            </div>
            <p className="gameover__sub">
              {hud.result === 'win'
                ? `你的坦诚把心跳值拉到了 ${hud.myScore}，这局真心话大王就是你！`
                : hud.result === 'draw'
                  ? `两个人都拿到 ${hud.myScore} 心跳值，坦诚程度一模一样。`
                  : `${oppName} 拿到 ${hud.oppScore} 心跳值，下一局选更坦诚的答案就能翻盘～`}
            </p>
            <p className="gameover__fun">小提示：越坦诚的选项心跳值越高（含蓄 2 → 火辣 12），但答案没有对错，舒服最重要。</p>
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

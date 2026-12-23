import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { damp } from '../../lib/prng';
import { Mascot, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { GiftBox, NightSky, PineTree, Snowfall } from '../../three/props';
import { FrontCamera, SnowPodium } from '../../three/stage';
import { cardBackTexture, cardFaceTexture, glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import {
  MEMORY_LEVELS,
  MemoryEngine,
  type MemoryCard,
  type MemoryCardState,
  type MemoryColor,
  type MemoryHudState,
} from './engine';

const CARD = 1.06;
const STEP = 1.14;

function Card3D({
  index,
  x,
  y,
  face,
  state,
  owner,
  at,
  matchedAt,
}: {
  index: number;
  x: number;
  y: number;
  face: MemoryCard;
  state: MemoryCardState;
  owner: MemoryColor | null;
  at: number;
  matchedAt: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const faceTex = useMemo(() => cardFaceTexture(face.emoji, face.accent), [face.emoji, face.accent]);
  const backTex = useMemo(() => cardBackTexture(), []);
  const glowTex = useMemo(() => glowTexture(), []);

  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const step = Math.min(0.05, dt);
    const targetRot = state === 'down' ? Math.PI : 0;
    g.rotation.y = damp(g.rotation.y, targetRot, 14, step);
    const now = performance.now();
    let s = 1;
    if (state === 'up' && at > 0) {
      const age = (now - at) / 1000;
      if (age >= 0 && age < 0.32) s += Math.sin((age / 0.32) * Math.PI) * 0.1;
    }
    if (state === 'matched' && matchedAt > 0) {
      const mAge = (now - matchedAt) / 1000;
      if (mAge >= 0 && mAge < 0.5) s += Math.sin((mAge / 0.5) * Math.PI) * 0.16;
      else s += Math.sin(clock.elapsedTime * 2.2 + index) * 0.012;
    }
    const lift = state === 'down' ? 0 : 0.1;
    g.position.set(x, y, 0.06 + lift);
    g.scale.setScalar(s);
  });

  const glowColor = state === 'matched' ? (owner === 'r' ? '#ff9a8f' : '#7df5c8') : '#ffd36b';

  return (
    <group ref={ref} position={[x, y, 0.06]} rotation={[0, Math.PI, 0]}>
      <RoundedBox args={[CARD, CARD, 0.09]} radius={0.12} smoothness={3} castShadow>
        <meshStandardMaterial color="#234a8c" roughness={0.62} />
      </RoundedBox>
      <mesh position={[0, 0, 0.048]}>
        <planeGeometry args={[CARD - 0.02, CARD - 0.02]} />
        <meshStandardMaterial map={faceTex} transparent alphaTest={0.06} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0, -0.048]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[CARD - 0.02, CARD - 0.02]} />
        <meshStandardMaterial map={backTex} transparent alphaTest={0.06} roughness={0.72} />
      </mesh>
      {state !== 'down' && (
        <sprite position={[0, 0, -0.08]} scale={[1.55, 1.55, 1]} renderOrder={4}>
          <spriteMaterial
            map={glowTex}
            color={glowColor}
            transparent
            opacity={state === 'matched' ? 0.5 : 0.26}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </sprite>
      )}
      {state === 'matched' && owner && (
        <mesh position={[CARD / 2 - 0.14, CARD / 2 - 0.14, 0.1]}>
          <sphereGeometry args={[0.08, 12, 10]} />
          <meshStandardMaterial
            color={owner === 'r' ? '#ff5a52' : '#2fd08f'}
            emissive={owner === 'r' ? '#c21f1f' : '#0d8a58'}
            emissiveIntensity={0.45}
            roughness={0.35}
          />
        </mesh>
      )}
    </group>
  );
}

function MemoryStage({
  myVariant,
  oppVariant,
  halfH,
  camCenterY,
  level,
  cols,
  rows,
  cards,
  state,
  owner,
  flipAt,
  matchedAt,
  cheerKey,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  halfH: number;
  camCenterY: number;
  level: number;
  cols: number;
  rows: number;
  cards: MemoryCard[];
  state: MemoryCardState[];
  owner: Array<MemoryColor | null>;
  flipAt: number[];
  matchedAt: number[];
  cheerKey: number;
}) {
  const myAnim = useRef<MascotAnim>({});
  const oppAnim = useRef<MascotAnim>({});

  useEffect(() => {
    if (cheerKey > 0) {
      const now = performance.now();
      myAnim.current.cheerAt = now;
      oppAnim.current.cheerAt = now;
    }
  }, [cheerKey]);

  return (
    <>
      <FrontCamera halfH={halfH} fov={32} center={[0, camCenterY]} />
      <NightSky radius={78} moonPosition={[6.2, 5.4, -30]} />
      <hemisphereLight args={['#c4dcff', '#23335a', 1.0]} />
      <ambientLight intensity={0.24} color="#ffd9b5" />
      <directionalLight
        position={[-5, 11, 9]}
        intensity={2.1}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={1}
        shadow-camera-far={46}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[6, 5, -8]} intensity={0.9} color="#74adff" />
      <pointLight position={[0, 2.2, 7]} intensity={60} distance={20} decay={2} color="#ffcf8a" />

      <SnowPodium radius={3.55} rimRadius={3.36} y={-4.32} base="#33599a" />

      <PineTree position={[-3.05, -4.02, -2.8]} height={3.9} radius={1.05} star lights={16} />
      <PineTree position={[3.05, -4.02, -2.8]} height={3.5} radius={0.95} lights={12} />

      <GiftBox position={[-2.4, -4.02, 0.6]} size={0.45} color="#e8453c" ribbon="#ffd36b" rotation={0.3} />
      <GiftBox position={[2.4, -4.02, 0.6]} size={0.42} color="#27d18b" ribbon="#fff6ea" rotation={-0.35} />

      {cards.map((face, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return (
          <Card3D
            key={`${level}-${i}`}
            index={i}
            x={(col - (cols - 1) / 2) * STEP}
            y={((rows - 1) / 2 - row) * STEP}
            face={face}
            state={state[i]}
            owner={owner[i]}
            at={flipAt[i] ?? 0}
            matchedAt={matchedAt[i] ?? 0}
          />
        );
      })}

      <group position={[-1.55, -4.02, 0.35]} rotation={[0, 0.22, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.6} />
      </group>
      <group position={[1.55, -4.02, 0.35]} rotation={[0, -0.22, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.6} />
      </group>

      <Snowfall count={quality.coarse ? 70 : 120} area={[16, 9, 10]} center={[0, 0, 0]} speed={1.3} size={0.08} />
      <fog attach="fog" args={['#0c2042', 26, 64]} />
    </>
  );
}

interface FloatItem {
  id: number;
  index: number;
  text: string;
  kind: 'me' | 'opp';
}

function resultCopy(hud: MemoryHudState, oppName: string): { badge: string; title: string; desc: string; fun: string } {
  const mine = hud.totalScores[hud.myColor];
  const theirs = hud.totalScores[hud.oppColor];
  const levels = hud.totalLevels;
  const best = (() => {
    let bestLv = 0;
    let bestDiff = -99;
    hud.levelResults.forEach((r, i) => {
      const diff = r[hud.myColor] - r[hud.oppColor];
      if (Math.abs(diff) > Math.abs(bestDiff)) {
        bestDiff = diff;
        bestLv = i;
      }
    });
    return { lv: bestLv + 1, diff: bestDiff };
  })();
  if (hud.result === 'draw') {
    return {
      badge: '🤝',
      title: '平局！记忆力不相上下',
      desc: `三关总比分 ${mine} 比 ${theirs}，${levels} 关卡牌一对一半，连记性都这么同步。`,
      fun: '三关一共 30 对卡牌，能从 4×4 一路记到 4×6 已经很厉害了！',
    };
  }
  if (hud.result === 'win') {
    return {
      badge: '🏆',
      title: '三关记忆王者！',
      desc: `你三关总共配对 ${mine} 对，${oppName} 配对 ${theirs} 对，从 4×4 记到 4×6 全程在线。`,
      fun: best.diff > 0 ? `第 ${best.lv} 关你打出 +${best.diff} 的优势，是整场的关键！` : '稳扎稳打，越到后面记得越牢！',
    };
  }
  return {
    badge: '❄️',
    title: '差一点点就翻盘',
    desc: `${oppName} 三关总共配对 ${theirs} 对，你配对 ${mine} 对，下一局多用「位置故事法」记牌！`,
    fun: best.diff < 0 && Math.abs(best.diff) >= 3 ? `第 ${best.lv} 关被拉开了 ${Math.abs(best.diff)} 对，下一局先把那一关守好。` : '小提示：先翻还没出现过的卡，更容易记住位置。',
  };
}

export function MemoryGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new MemoryEngine(session.round, session.seed, isHost, client, { hud: () => refreshRef.current(), fx: (kind, i) => fxRef.current(kind, i) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, isHost],
  );
  const [hud, setHud] = useState<MemoryHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const refreshRef = useRef<() => void>(() => {});
  const fxRef = useRef<(kind: 'flip' | 'match' | 'mismatch' | 'turn' | 'over', index: number) => void>(() => {});
  const queued = useRef(false);
  const floatSeq = useRef(0);
  const floatTimers = useRef<number[]>([]);
  const overShown = useRef(false);
  const layoutRef = useRef({ left: 0, top: 0, step: 0 });

  useEffect(() => {
    engine.setOppOnline(oppOnline);
  }, [engine, oppOnline]);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    refreshRef.current = () => {
      if (queued.current) return;
      queued.current = true;
      requestAnimationFrame(() => {
        queued.current = false;
        setHud(engine.hudState());
      });
    };
    const timer = window.setInterval(() => engine.step(0.05), 60);
    return () => {
      window.clearInterval(timer);
      floatTimers.current.forEach((id) => window.clearTimeout(id));
      floatTimers.current = [];
      engine.dispose();
    };
  }, [engine]);

  fxRef.current = (kind, index) => {
    if (kind !== 'match' || index < 0) return;
    const mine = engine.turnColor === engine.myColor;
    floatSeq.current += 1;
    const id = floatSeq.current;
    setFloats((list) => [...list.slice(-5), { id, index, text: '+1', kind: mine ? 'me' : 'opp' }]);
    const timer = window.setTimeout(() => {
      setFloats((list) => list.filter((f) => f.id !== id));
    }, 720);
    floatTimers.current.push(timer);
    const L = layoutRef.current;
    if (L.step > 0) {
      const col = index % engine.cols;
      const row = Math.floor(index / engine.cols);
      burstConfetti({ x: L.left + (col + 0.5) * L.step, y: L.top + (row + 0.5) * L.step, count: 16, power: 320, spread: Math.PI * 1.6 });
    }
  };

  const showOverlay = hud.phase === 'over';

  // keep polling once the round is over so `overVisible` flips after the last match animation
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 120);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    if (hud.result === 'win') {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
    }
  }, [hud.overVisible, hud.result]);

  const aspect = vp.w / Math.max(1, vp.h);
  const halfW = (hud.cols * STEP) / 2;
  const halfHgt = (hud.rows * STEP) / 2;
  const halfH = Math.max(4.3, (halfW + 0.8) / Math.max(0.4, aspect), halfHgt + 2.1);
  const centerFrac = aspect < 0.8 ? 0.43 : 0.42;
  const camCenterY = (centerFrac - 0.5) * 2 * halfH;
  const stepPx = (vp.h * STEP) / (2 * halfH);
  const gridW = hud.cols * stepPx;
  const gridH = hud.rows * stepPx;
  const gridLeft = vp.w / 2 - gridW / 2;
  const gridTop = centerFrac * vp.h - gridH / 2;
  layoutRef.current = { left: gridLeft, top: gridTop, step: stepPx };
  const revealResult = hud.phase === 'reveal' ? hud.levelResults[hud.levelResults.length - 1] : null;
  const nextMeta = MEMORY_LEVELS[Math.min(MEMORY_LEVELS.length - 1, hud.level + 1)];

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const copy = resultCopy(hud, opp?.name ?? 'TA');
  const cheerKey = hud.matched + hud.level * 100 + (showOverlay && hud.result === 'win' ? 1000 : 0);

  return (
    <div className="memory">
      <div className="memory__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 32, near: 0.2, far: 140, position: [0, 1, 20] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <MemoryStage
            myVariant={myVariant}
            oppVariant={oppVariant}
            halfH={halfH}
            camCenterY={camCenterY}
            level={hud.level}
            cols={hud.cols}
            rows={hud.rows}
            cards={hud.cards}
            state={hud.state}
            owner={hud.owner}
            flipAt={hud.flipAt}
            matchedAt={hud.matchedAt}
            cheerKey={cheerKey}
          />
        </Canvas>
      </div>

      <div
        className="memory__cards"
        style={{ left: gridLeft, top: gridTop, width: gridW, height: gridH, gridTemplateColumns: `repeat(${hud.cols}, 1fr)`, gridTemplateRows: `repeat(${hud.rows}, 1fr)` }}
        role="group"
        aria-label={`${hud.cols} × ${hud.rows} 圣诞卡牌`}
      >
        {hud.state.map((st, i) => {
          const row = Math.floor(i / hud.cols);
          const col = i % hud.cols;
          const label = st === 'matched' ? '已配对' : st === 'up' ? '已翻开' : `第 ${row + 1} 行第 ${col + 1} 张`;
          return (
            <button
              key={i}
              type="button"
              className={`memory__cell is-${st} ${hud.pending.includes(i) ? 'is-pending' : ''}`}
              onClick={() => engine.flip(i)}
              disabled={!hud.canFlip || st !== 'down'}
              aria-label={label}
              data-emoji={st === 'down' ? undefined : hud.cards[i].emoji}
            >
              {floats
                .filter((f) => f.index === i)
                .map((f) => (
                  <span key={f.id} className={`memory__float is-${f.kind}`}>
                    {f.text}
                  </span>
                ))}
            </button>
          );
        })}
      </div>

      <div className="memory__ui">
        <div className="memory__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="memory__pill glass" aria-label={`第 ${hud.level + 1} 关，共 ${hud.totalLevels} 关，本关已配对 ${hud.matched} / ${hud.totalPairs} 对`}>
            <span>
              第 {hud.level + 1}/{hud.totalLevels} 关
            </span>
            <strong key={`${hud.level}-${hud.matched}`}>
              {hud.matched}
              <small> / {hud.totalPairs}</small>
            </strong>
          </div>
          <div className="memory__scores glass" aria-label="三关累计得分">
            <span className="memory__score">
              <i className={`connect__disc connect__disc--${hud.myColor}`} aria-hidden="true" />
              {hud.totalScores[hud.myColor]}
            </span>
            <em>:</em>
            <span className="memory__score">
              <i className={`connect__disc connect__disc--${hud.oppColor}`} aria-hidden="true" />
              {hud.totalScores[hud.oppColor]}
            </span>
          </div>
        </div>

        <div className="memory__pips" aria-hidden="true">
          {Array.from({ length: hud.totalLevels }, (_, i) => {
            const r = hud.levelResults[i];
            const cls = r ? `is-${r[hud.myColor] > r[hud.oppColor] ? 'win' : r[hud.myColor] < r[hud.oppColor] ? 'lose' : 'draw'}` : i === hud.level && hud.phase !== 'over' ? 'is-now' : '';
            return <i key={i} className={cls} />;
          })}
        </div>

        <div className="memory__bottom">
          {hud.phase === 'play' && !oppOnline && !showOverlay && (
            <div className="memory__wait glass" role="status">
              <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
            </div>
          )}
          <div className={`memory__turn glass ${hud.myTurn ? 'is-me' : 'is-opp'}`}>
            {hud.phase === 'countdown' ? (
              <>
                <span className="connect__disc connect__disc--r" aria-hidden="true" />
                <span>
                  准备第 {hud.level + 1} 关 · {hud.levelTitle.replace(/^第 \d+ 关 · /, '')} · 红方先翻
                </span>
              </>
            ) : hud.phase === 'reveal' ? (
              <>
                <span className="connect__disc connect__disc--r" aria-hidden="true" />
                <span>本关结束，下一关马上开始…</span>
              </>
            ) : showOverlay ? (
              <span>{hud.result === 'draw' ? `三关打完，${hud.totalScores[hud.myColor]} : ${hud.totalScores[hud.oppColor]} 平局！` : hud.result === 'win' ? '你赢啦！🎉' : '这局结束啦'}</span>
            ) : hud.myTurn ? (
              <>
                <span className={`connect__disc connect__disc--${hud.myColor}`} aria-hidden="true" />
                <strong>{hud.pending.length === 1 ? '再翻一张，找找它的另一半～' : '轮到你啦！翻开两张一样的卡'}</strong>
              </>
            ) : (
              <>
                <span className={`connect__disc connect__disc--${hud.oppColor}`} aria-hidden="true" />
                {hud.locked ? (
                  <span>不一样～马上翻回去换人</span>
                ) : (
                  <span className="connect__waiting">
                    <span className="spinner" aria-hidden="true" /> 等 {opp?.name ?? 'TA'} 翻牌…
                  </span>
                )}
              </>
            )}
          </div>
          <p className="memory__hint">共 3 关：4×4 → 4×5 → 4×6 · 配对了 +1 还能继续翻 · 三关总配对数多者获胜</p>
        </div>
      </div>

      {hud.phase === 'reveal' && revealResult && (
        <div className="memory__level glass" aria-live="polite">
          <strong>🎉 第 {hud.level + 1} 关结束！</strong>
          <div className="memory__level-rows">
            <span>
              你 <b>{revealResult[hud.myColor]}</b> 对
            </span>
            <em>VS</em>
            <span>
              {opp?.name ?? 'TA'} <b>{revealResult[hud.oppColor]}</b> 对
            </span>
          </div>
          <small>
            三关总分 {hud.totalScores[hud.myColor]} : {hud.totalScores[hud.oppColor]} · 下一关 {nextMeta.cols}×{nextMeta.rows} 马上开始…
          </small>
        </div>
      )}

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count memory__count" key={`${hud.level}-${hud.countdownLabel}`} aria-live="polite">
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
          <div className={`gameover__card gameover__card--memory glass ${hud.result === 'win' ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {copy.badge}
            </span>
            <p className="gameover__en">SNOW MEMORY · 3 LEVELS</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="memory__compare">
              <div className={`memory__compare-card ${hud.result === 'win' ? 'is-best' : ''}`}>
                <span>
                  <i className={`connect__disc connect__disc--${hud.myColor}`} aria-hidden="true" /> <Avatar value={me.avatar} alt={me.name} /> 你
                </span>
                <strong>
                  {hud.totalScores[hud.myColor]}
                  <small> 对</small>
                </strong>
              </div>
              <div className={`memory__compare-card ${hud.result === 'lose' ? 'is-best' : ''}`}>
                <span>
                  <i className={`connect__disc connect__disc--${hud.oppColor}`} aria-hidden="true" /> <Avatar value={opp?.avatar} alt={opp?.name ?? 'TA'} /> {opp?.name ?? 'TA'}
                </span>
                <strong>
                  {hud.totalScores[hud.oppColor]}
                  <small> 对</small>
                </strong>
              </div>
            </div>
            <div className="memory__recap">
              {hud.levelResults.map((r, i) => (
                <div key={i} className={`memory__recap-row ${r[hud.myColor] > r[hud.oppColor] ? 'is-win' : r[hud.myColor] < r[hud.oppColor] ? 'is-lose' : 'is-draw'}`}>
                  <span>第 {i + 1} 关</span>
                  <b>
                    {r[hud.myColor]} : {r[hud.oppColor]}
                  </b>
                  <i>{r[hud.myColor] > r[hud.oppColor] ? '胜' : r[hud.myColor] < r[hud.oppColor] ? '负' : '平'}</i>
                </div>
              ))}
            </div>
            <p className="gameover__sub">{copy.desc}</p>
            <p className="gameover__fun">{copy.fun}</p>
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

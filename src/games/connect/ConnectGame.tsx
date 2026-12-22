import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Mascot, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { GiftBox, NightSky, PineTree, Snowfall } from '../../three/props';
import { FrontCamera, SnowPodium } from '../../three/stage';
import { connectBoardTexture, glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { CONNECT_COLS, CONNECT_ROWS, ConnectEngine, type ConnectColor, type ConnectHudState } from './engine';

const CELL = 0.86;
const BOARD_CY = -0.35;
const MASCOT_Y = -4.68;

function easeOutBounce(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

function Piece({ index, color, at, highlight }: { index: number; color: ConnectColor; at: number; highlight: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const row = Math.floor(index / CONNECT_COLS);
  const col = index % CONNECT_COLS;
  const x = (col - 3) * CELL;
  const baseY = (row - 2.5) * CELL;
  const startY = baseY + (CONNECT_ROWS - row) * CELL + 1.7;
  const glowTex = useMemo(() => glowTexture(), []);

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const now = performance.now();
    const age = at > 0 ? (now - at) / 1000 : 9;
    let y = baseY;
    let sx = 1;
    let sy = 1;
    if (age >= 0 && age < 0.56) {
      const p = Math.max(0, Math.min(1, age / 0.46));
      y = startY + (baseY - startY) * easeOutBounce(p);
      if (p > 0.8) {
        const s = Math.sin(((p - 0.8) / 0.2) * Math.PI);
        sx = 1 + s * 0.13;
        sy = 1 - s * 0.15;
      }
    }
    const bob = highlight ? Math.sin(clock.elapsedTime * 6 + index * 0.7) * 0.06 : 0;
    g.position.set(x, y + bob, 0.3);
    g.scale.set(sx, sy, 1);
  });

  const isRed = color === 'r';
  return (
    <group ref={ref} position={[x, baseY, 0.3]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.33, 0.33, 0.15, 28]} />
        <meshStandardMaterial
          color={isRed ? '#ff5a52' : '#2fd08f'}
          emissive={isRed ? '#c21f1f' : '#0d8a58'}
          emissiveIntensity={highlight ? 0.85 : 0.22}
          roughness={0.32}
          metalness={0.12}
        />
      </mesh>
      <mesh position={[0, 0, 0.082]}>
        <torusGeometry args={[0.165, 0.045, 8, 22]} />
        <meshStandardMaterial color={highlight ? '#fff2c2' : '#ffd36b'} emissive="#ffb43c" emissiveIntensity={highlight ? 0.9 : 0.28} roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.088]} scale={[1, 1, 0.4]}>
        <sphereGeometry args={[0.08, 12, 10]} />
        <meshStandardMaterial color={highlight ? '#fff2c2' : '#ffe08a'} emissive="#ffb43c" emissiveIntensity={highlight ? 0.8 : 0.22} roughness={0.4} metalness={0.25} />
      </mesh>
      {highlight && (
        <sprite position={[0, 0, -0.03]} scale={[1.6, 1.6, 1]} renderOrder={5}>
          <spriteMaterial map={glowTex} color="#ffd36b" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      )}
    </group>
  );
}

function ConnectStage({
  myVariant,
  oppVariant,
  halfH,
  camCenterY,
  board,
  placedAt,
  winLine,
  cheerKey,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  halfH: number;
  camCenterY: number;
  board: Array<ConnectColor | null>;
  placedAt: number[];
  winLine: number[];
  cheerKey: number;
}) {
  const boardTex = useMemo(() => connectBoardTexture(), []);
  const myAnim = useRef<MascotAnim>({});
  const oppAnim = useRef<MascotAnim>({});
  const winSet = useMemo(() => new Set(winLine), [winLine]);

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
      <NightSky radius={78} moonPosition={[6.4, 5.4, -30]} />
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

      <SnowPodium radius={4.4} rimRadius={4.22} y={-5.05} base="#33599a" />

      <PineTree position={[-3.25, -4.75, -3.2]} height={4.3} radius={1.18} star lights={16} />
      <PineTree position={[3.25, -4.75, -3.2]} height={3.9} radius={1.08} lights={12} />

      <GiftBox position={[-2.45, -4.75, 0.5]} size={0.44} color="#27d18b" ribbon="#fff6ea" rotation={0.35} />
      <GiftBox position={[2.45, -4.75, 0.5]} size={0.4} color="#e8453c" ribbon="#ffd36b" rotation={-0.3} />

      {/* snow cabinet board */}
      <group position={[0, BOARD_CY, 0]}>
        <RoundedBox args={[6.72, 5.86, 0.46]} radius={0.38} smoothness={4} position={[0, 0, -0.1]} castShadow receiveShadow>
          <meshStandardMaterial color="#dbe9fb" roughness={0.82} />
        </RoundedBox>
        <RoundedBox args={[6.44, 5.58, 0.3]} radius={0.3} smoothness={4} position={[0, 0, -0.02]}>
          <meshStandardMaterial color="#9fbdec" roughness={0.7} />
        </RoundedBox>
        <mesh position={[0, 0, 0.145]}>
          <planeGeometry args={[CONNECT_COLS * CELL, CONNECT_ROWS * CELL]} />
          <meshStandardMaterial map={boardTex} roughness={0.78} />
        </mesh>
        <mesh position={[0, 3.0, 0.05]} castShadow>
          <boxGeometry args={[6.3, 0.24, 0.58]} />
          <meshStandardMaterial color="#f6faff" roughness={0.75} />
        </mesh>
      </group>

      {/* pieces live in world space so the drop animation can start above the board */}
      <group position={[0, BOARD_CY, 0]}>
        {board.map((color, i) =>
          color ? <Piece key={i} index={i} color={color} at={placedAt[i] ?? 0} highlight={winSet.has(i)} /> : null,
        )}
      </group>

      <group position={[-1.42, MASCOT_Y, 0.3]} rotation={[0, 0.22, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.66} />
      </group>
      <group position={[1.42, MASCOT_Y, 0.3]} rotation={[0, -0.22, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.66} />
      </group>

      <Snowfall count={quality.coarse ? 70 : 120} area={[18, 10, 10]} center={[0, -1.2, 0]} speed={1.4} size={0.085} />
      <fog attach="fog" args={['#0c2042', 36, 82]} />
    </>
  );
}

function resultCopy(hud: ConnectHudState): { badge: string; title: string; desc: string; fun: string } {
  if (hud.result === 'draw') {
    return {
      badge: '🤝',
      title: '棋盘满啦 · 平局',
      desc: '42 个礼盒把雪柜塞得满满当当，谁也没能连成 4 个。',
      fun: '就差一丢丢！再来一局，说不定下一手就四连啦。',
    };
  }
  if (hud.result === 'win') {
    if (hud.reason === 'resign') {
      return {
        badge: '🏆',
        title: 'TA 认输啦！',
        desc: '不战而胜～记得给 TA 一个抱抱，再来一局让 TA 赢回来。',
        fun: `这一局一共下了 ${hud.moves} 手。`,
      };
    }
    return {
      badge: '🏆',
      title: '四子连珠！',
      desc: `第 ${hud.moves} 手，你的${hud.myColor === 'r' ? '红' : '绿'}礼盒连成一线，布局太漂亮啦。`,
      fun: hud.myColor === 'r' ? '先手也能稳稳拿下，落子很有想法。' : '后手反杀！这波防守反击太精彩了。',
    };
  }
  if (hud.reason === 'resign') {
    return {
      badge: '🎁',
      title: '这局先认输啦',
      desc: '没关系，下一局换个落子顺序再战，把场子找回来！',
      fun: '认输不丢人，敢认输的人下一局更敢赢。',
    };
  }
  return {
    badge: '❄️',
    title: '差一步就四连了',
    desc: `TA 在第 ${hud.moves} 手抢先连成了 4 个，下一局记得堵住那个口！`,
    fun: '小提示：一边连自己的，一边看看 TA 有没有三个已经连成线。',
  };
}

export function ConnectGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new ConnectEngine(session.round, session.seed, isHost, client, { hud: () => refreshRef.current() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, isHost],
  );
  const [hud, setHud] = useState<ConnectHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);
  const overShown = useRef(false);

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
      engine.dispose();
    };
  }, [engine]);

  const showOverlay = hud.phase === 'over';

  // keep polling once the round is over so `overVisible` flips after the drop animation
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

  // keyboard 1–7 on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      let col = -1;
      if (/^Digit[1-7]$/.test(e.code)) col = Number(e.code.slice(5)) - 1;
      else if (/^Numpad[1-7]$/.test(e.code)) col = Number(e.code.slice(6)) - 1;
      if (col < 0) return;
      if (hud.canDrop) {
        e.preventDefault();
        engine.drop(col);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, hud.canDrop]);

  const aspect = vp.w / Math.max(1, vp.h);
  const halfH = Math.max(4.6, 3.36 / Math.max(0.4, aspect));
  const centerFrac = aspect < 0.8 ? 0.355 : 0.42;
  const camCenterY = BOARD_CY - (0.5 - centerFrac) * 2 * halfH;
  const cellPx = (vp.h * CELL) / (2 * halfH);
  const boardCenterPxY = (0.5 - (BOARD_CY - camCenterY) / (2 * halfH)) * vp.h;
  const boardLeft = vp.w / 2 - 3.5 * cellPx;
  const boardTop = boardCenterPxY - 3 * cellPx;

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const copy = resultCopy(hud);
  const cheerKey = hud.moves + (showOverlay && hud.result === 'win' ? 100 : 0);
  const canResign = hud.phase === 'play' && !hud.winner;

  return (
    <div className="connect">
      <div className="connect__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 32, near: 0.2, far: 140, position: [0, 1, 24] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <ConnectStage
            myVariant={myVariant}
            oppVariant={oppVariant}
            halfH={halfH}
            camCenterY={camCenterY}
            board={hud.board}
            placedAt={hud.placedAt}
            winLine={hud.winLine}
            cheerKey={cheerKey}
          />
        </Canvas>
      </div>

      <div
        className="connect__cols"
        style={{
          left: boardLeft,
          top: boardTop,
          width: 7 * cellPx,
          height: 6 * cellPx,
          ['--cell' as string]: `${cellPx}px`,
          ['--my-piece' as string]: hud.myColor === 'r' ? '#ff5a52' : '#2fd08f',
        }}
        role="group"
        aria-label="棋盘列，点一列落子"
      >
        {Array.from({ length: CONNECT_COLS }, (_, col) => {
          const full = hud.heights[col] >= CONNECT_ROWS;
          return (
            <button
              key={col}
              type="button"
              className="connect__col"
              onClick={() => engine.drop(col)}
              disabled={!hud.canDrop || full}
              aria-label={`第 ${col + 1} 列${full ? '（已满）' : ''}`}
            />
          );
        })}
      </div>

      <div className="connect__ui">
        <div className="connect__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="connect__pill glass" aria-label={`已下 ${hud.moves} 手`}>
            <span>雪夜四子棋</span>
            <strong>{hud.moves}</strong>
            <small>手</small>
          </div>
          <button type="button" className="connect__resign glass" onClick={() => setConfirmResign(true)} disabled={!canResign} aria-label="认输">
            认输
          </button>
        </div>

        <div className="connect__bottom">
          <div className={`connect__turn glass ${hud.myTurn ? 'is-me' : 'is-opp'}`}>
            <span className={`connect__disc connect__disc--${hud.phase === 'countdown' ? 'r' : hud.turnColor}`} aria-hidden="true" />
            {hud.phase === 'countdown' ? (
              <span>准备开局 · 红方先手</span>
            ) : showOverlay ? (
              <span>{hud.result === 'draw' ? '棋盘满啦，平局！' : hud.winner === hud.myColor ? '你赢啦！🎉' : '这局结束啦'}</span>
            ) : hud.myTurn ? (
              <strong>轮到你啦！选一列放下礼盒</strong>
            ) : oppOnline ? (
              <span className="connect__waiting">
                <span className="spinner" aria-hidden="true" /> 等 {opp?.name ?? 'TA'} 落子…
              </span>
            ) : (
              <span className="connect__waiting">
                <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
              </span>
            )}
          </div>
          <p className="connect__hint">
            你执{hud.myColor === 'r' ? '红' : '绿'} · {hud.myColor === 'r' ? '先手' : '后手'}
            {aspect >= 0.8 ? ' · 键盘 1–7 也能落子' : ''} · 横、竖、斜连成 4 个礼盒就赢
          </p>
        </div>
      </div>

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count connect__count" key={hud.countdownLabel} aria-live="polite">
          <span className={hud.countdownLabel === 'GO!' ? 'is-go' : ''}>{hud.countdownLabel}</span>
        </div>
      )}

      {confirmResign && !showOverlay && (
        <div className="game-confirm">
          <div className="game-confirm__card glass">
            <strong>确定要认输吗？</strong>
            <p>认输后这一局就算 TA 赢了，回到房间可以再来一局。</p>
            <div className="game-confirm__btns">
              <button type="button" className="btn3d btn3d--ghost btn3d--sm" onClick={() => setConfirmResign(false)}>
                继续下
              </button>
              <button
                type="button"
                className="btn3d btn3d--red btn3d--sm"
                onClick={() => {
                  setConfirmResign(false);
                  engine.resign();
                }}
              >
                认输
              </button>
            </div>
          </div>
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
          <div className={`gameover__card gameover__card--connect glass ${hud.result === 'win' ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {copy.badge}
            </span>
            <p className="gameover__en">SNOW CONNECT · 4 IN A ROW</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="connect__result-chips">
              <span className={`connect__result-chip is-${hud.myColor}`}>
                <i className="connect__disc connect__disc--r" aria-hidden="true" /> <Avatar value={me.avatar} alt={me.name} /> 你
              </span>
              <em>VS</em>
              <span className={`connect__result-chip is-${hud.oppColor}`}>
                <i className="connect__disc connect__disc--g" aria-hidden="true" /> <Avatar value={opp?.avatar} alt={opp?.name ?? 'TA'} /> {opp?.name ?? 'TA'}
              </span>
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

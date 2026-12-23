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
import { ConnectEngine, type ConnectColor, type ConnectHudState } from './engine';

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

function Piece({ index, cols, rows, color, at, highlight }: { index: number; cols: number; rows: number; color: ConnectColor; at: number; highlight: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const row = Math.floor(index / cols);
  const col = index % cols;
  const x = (col - (cols - 1) / 2) * CELL;
  const baseY = (row - (rows - 1) / 2) * CELL;
  const startY = baseY + (rows - row) * CELL + 1.7;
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
  level,
  cols,
  rows,
  board,
  placedAt,
  winLine,
  cheerKey,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  halfH: number;
  camCenterY: number;
  level: number;
  cols: number;
  rows: number;
  board: Array<ConnectColor | null>;
  placedAt: number[];
  winLine: number[];
  cheerKey: number;
}) {
  const boardTex = useMemo(() => connectBoardTexture(cols, rows), [cols, rows]);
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
        <RoundedBox args={[cols * CELL + 0.7, rows * CELL + 0.7, 0.46]} radius={0.38} smoothness={4} position={[0, 0, -0.1]} castShadow receiveShadow>
          <meshStandardMaterial color="#dbe9fb" roughness={0.82} />
        </RoundedBox>
        <RoundedBox args={[cols * CELL + 0.42, rows * CELL + 0.42, 0.3]} radius={0.3} smoothness={4} position={[0, 0, -0.02]}>
          <meshStandardMaterial color="#9fbdec" roughness={0.7} />
        </RoundedBox>
        <mesh position={[0, 0, 0.145]}>
          <planeGeometry args={[cols * CELL, rows * CELL]} />
          <meshStandardMaterial map={boardTex} roughness={0.78} />
        </mesh>
        <mesh position={[0, (rows * CELL) / 2 + 0.26, 0.05]} castShadow>
          <boxGeometry args={[cols * CELL + 0.3, 0.24, 0.58]} />
          <meshStandardMaterial color="#f6faff" roughness={0.75} />
        </mesh>
      </group>

      {/* pieces live in world space so the drop animation can start above the board */}
      <group position={[0, BOARD_CY, 0]}>
        {board.map((color, i) =>
          color ? (
            <Piece key={`${level}-${i}`} index={i} cols={cols} rows={rows} color={color} at={placedAt[i] ?? 0} highlight={winSet.has(i)} />
          ) : null,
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

function resultCopy(hud: ConnectHudState, oppName: string): { badge: string; title: string; desc: string; fun: string } {
  const mine = hud.myWins;
  const theirs = hud.oppWins;
  const winRule = hud.levelResults[hud.levelResults.length - 1];
  if (hud.result === 'draw') {
    return {
      badge: '🤝',
      title: '三局打满 · 平局！',
      desc: `三局两胜打成 ${mine} : ${theirs}，连棋盘都要说你们势均力敌。`,
      fun: '再来一局，决胜局里先连成 5 个的人就是赢家。',
    };
  }
  if (hud.result === 'win') {
    return {
      badge: '🏆',
      title: '雪夜棋王就是你！',
      desc: `三局两胜你以 ${mine} : ${theirs} 拿下比赛！${winRule?.reason === 'resign' ? '最后一局 TA 认输啦～' : '从 7×6 连 4 一路下到 7×7 连 5，布局太稳了。'}`,
      fun: mine >= 2 && theirs === 0 ? '直接 2 : 0 横扫，对手连决胜局都没摸到！' : '先下一城、再下一城，关键局抗压能力满分。',
    };
  }
  return {
    badge: '❄️',
    title: '惜败！下一场赢回来',
    desc: `${oppName} 以 ${theirs} : ${mine} 拿下了三局两胜，下一局记得多堵 TA 的连线。`,
    fun: winRule?.reason === 'resign' ? '认输不丢人，敢认输的人下一局更敢赢。' : '小提示：一边连自己的，一边看看 TA 有没有 3 个（决胜局 4 个）已经连成线。',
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
      if (col < 0 || col >= hud.cols) return;
      if (hud.canDrop) {
        e.preventDefault();
        engine.drop(col);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, hud.canDrop, hud.cols]);

  const aspect = vp.w / Math.max(1, vp.h);
  const halfH = Math.max(4.9, 3.5 / Math.max(0.4, aspect));
  const centerFrac = aspect < 0.8 ? 0.35 : 0.42;
  const camCenterY = BOARD_CY - (0.5 - centerFrac) * 2 * halfH;
  const cellPx = (vp.h * CELL) / (2 * halfH);
  const boardCenterPxY = (0.5 - (BOARD_CY - camCenterY) / (2 * halfH)) * vp.h;
  const boardLeft = vp.w / 2 - (hud.cols * cellPx) / 2;
  const boardTop = boardCenterPxY - (hud.rows * cellPx) / 2;

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const oppName = opp?.name ?? 'TA';
  const copy = resultCopy(hud, oppName);
  const cheerKey = hud.moves + hud.level * 100 + (showOverlay && hud.result === 'win' ? 1000 : 0);
  const canResign = hud.phase === 'play' && !hud.winner;
  const lastLevelResult = hud.levelResults.length ? hud.levelResults[hud.levelResults.length - 1] : null;
  const nextLevel = hud.levelResults.length ? Math.min(hud.totalLevels - 1, hud.level + 1) : hud.level;
  const nextCfg = nextLevel === 2 ? { cols: 7, rows: 7, win: 5 } : nextLevel === 1 ? { cols: 6, rows: 6, win: 4 } : { cols: 7, rows: 6, win: 4 };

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
            level={hud.level}
            cols={hud.cols}
            rows={hud.rows}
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
          width: hud.cols * cellPx,
          height: hud.rows * cellPx,
          gap: 0,
          gridTemplateColumns: `repeat(${hud.cols}, 1fr)`,
          ['--cell' as string]: `${cellPx}px`,
          ['--my-piece' as string]: hud.myColor === 'r' ? '#ff5a52' : '#2fd08f',
        }}
        role="group"
        aria-label="棋盘列，点一列落子"
      >
        {Array.from({ length: hud.cols }, (_, col) => {
          const full = hud.heights[col] >= hud.rows;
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
          <div className="connect__pill glass" aria-label={`第 ${hud.level + 1} 局，共 ${hud.totalLevels} 局，已下 ${hud.moves} 手`}>
            <span>
              第 {hud.level + 1}/{hud.totalLevels} 局 · {hud.cols}×{hud.rows} 连{hud.win}
            </span>
            <strong>
              {hud.myWins}
              <small> : {hud.oppWins}</small>
            </strong>
          </div>
          <button type="button" className="connect__resign glass" onClick={() => setConfirmResign(true)} disabled={!canResign} aria-label="认输">
            认输
          </button>
        </div>

        <div className="connect__pips" aria-hidden="true">
          {Array.from({ length: hud.totalLevels }, (_, i) => {
            const r = hud.levelResults[i];
            const cls = r ? `is-${r.myResult}` : i === hud.level && hud.phase !== 'over' ? 'is-now' : '';
            return <i key={i} className={cls} />;
          })}
        </div>

        <div className="connect__bottom">
          <div className={`connect__turn glass ${hud.myTurn ? 'is-me' : 'is-opp'}`}>
            <span className={`connect__disc connect__disc--${hud.phase === 'countdown' ? 'r' : hud.turnColor}`} aria-hidden="true" />
            {hud.phase === 'countdown' ? (
              <span>
                准备第 {hud.level + 1} 局 · {hud.cols}×{hud.rows} 连{hud.win} · 红方先手
              </span>
            ) : hud.phase === 'reveal' ? (
              <span>本局结束，下一局马上开始…</span>
            ) : showOverlay ? (
              <span>{hud.result === 'draw' ? `三局打满，${hud.myWins} : ${hud.oppWins} 平局！` : hud.result === 'win' ? '你赢下比赛啦！🎉' : '比赛结束啦'}</span>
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
            {aspect >= 0.8 ? ` · 键盘 1–${hud.cols} 也能落子` : ''} · 横、竖、斜连成 {hud.win} 个礼盒赢下本局 · 三局两胜
          </p>
        </div>
      </div>

      {hud.phase === 'reveal' && lastLevelResult && (
        <div className="connect__level glass" aria-live="polite">
          <strong>
            {lastLevelResult.myResult === 'win' ? '🎉 这一局你拿下啦！' : lastLevelResult.myResult === 'lose' ? '这一局被 TA 拿下了' : '这一局平局'}
          </strong>
          <div className="connect__level-rows">
            <span>
              大比分 <b>{hud.myWins}</b> : <b>{hud.oppWins}</b>
            </span>
            <em>·</em>
            <span>
              下一局 {nextCfg.cols}×{nextCfg.rows} 连{nextCfg.win}
            </span>
          </div>
          <small>{lastLevelResult.reason === 'resign' ? '有人认输，本局结束 · ' : ''}下一局马上开始…</small>
        </div>
      )}

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count connect__count" key={`${hud.level}-${hud.countdownLabel}`} aria-live="polite">
          <span className={hud.countdownLabel === 'GO!' ? 'is-go' : ''}>{hud.countdownLabel}</span>
        </div>
      )}

      {confirmResign && !showOverlay && (
        <div className="game-confirm">
          <div className="game-confirm__card glass">
            <strong>确定要认输这一局吗？</strong>
            <p>认输后本局算 TA 赢，比赛继续进行，回到房间可以重新开始。</p>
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
            <p className="gameover__en">SNOW CONNECT · BEST OF 3</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="connect__result-chips">
              <span className={`connect__result-chip is-${hud.myColor}`}>
                <i className="connect__disc connect__disc--r" aria-hidden="true" /> <Avatar value={me.avatar} alt={me.name} /> 你 <b>{hud.myWins}</b>
              </span>
              <em>:</em>
              <span className={`connect__result-chip is-${hud.oppColor}`}>
                <i className="connect__disc connect__disc--g" aria-hidden="true" /> <Avatar value={opp?.avatar} alt={oppName} /> {oppName} <b>{hud.oppWins}</b>
              </span>
            </div>
            <div className="connect__recap">
              {hud.levelResults.map((r) => (
                <div key={r.level} className={`connect__recap-row is-${r.myResult}`}>
                  <span>
                    {r.cols}×{r.rows} 连{r.win}
                  </span>
                  <b>
                    {r.myResult === 'win' ? '你胜' : r.myResult === 'lose' ? `${oppName} 胜` : '平局'}
                  </b>
                  <i>{r.reason === 'resign' ? '认输' : `${r.moves} 手`}</i>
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

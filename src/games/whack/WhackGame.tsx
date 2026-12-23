import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { GiftBox, NightSky, PineTree, Snowfall } from '../../three/props';
import { FrontCamera, SnowPodium } from '../../three/stage';
import { glowTexture, reindeerTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { WhackEngine, type WhackHudState } from './engine';

const BOARD_Y = -0.15;
const HOLE_STEP = 1.0;
const BOARD_SIZE = 3.5;

function WhackBoard({ activeHole, spawnKey }: { activeHole: number | null; spawnKey: number }) {
  const deerTex = useMemo(() => reindeerTexture(), []);
  const glowTex = useMemo(() => glowTexture(), []);
  const deerRef = useRef<THREE.Sprite>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const spawnAt = useRef(0);
  const prevHole = useRef<number | null>(null);

  useEffect(() => {
    if (activeHole !== null && activeHole !== prevHole.current) spawnAt.current = performance.now();
    prevHole.current = activeHole;
  }, [activeHole, spawnKey]);

  useFrame(({ clock }) => {
    const deer = deerRef.current;
    const glow = glowRef.current;
    if (!deer || !glow) return;
    if (activeHole === null) {
      deer.visible = false;
      glow.visible = false;
      return;
    }
    const t = clock.elapsedTime;
    const row = Math.floor(activeHole / 3);
    const col = activeHole % 3;
    const hx = (col - 1) * HOLE_STEP;
    const hy = (1 - row) * HOLE_STEP;
    const age = (performance.now() - spawnAt.current) / 1000;
    const p = Math.max(0, Math.min(1, age / 0.2));
    const back = 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2);
    deer.visible = true;
    glow.visible = true;
    deer.position.set(hx, hy - 0.45 + 0.45 * back + Math.sin(t * 5.4) * 0.028, 0.44);
    deer.scale.setScalar(0.98 * (0.7 + 0.3 * p));
    (deer.material as THREE.SpriteMaterial).rotation = Math.sin(t * 3.2) * 0.07;
    glow.position.set(hx, hy + 0.04, 0.3);
    glow.scale.setScalar(1.55 + Math.sin(t * 4.2) * 0.12);
    (glow.material as THREE.SpriteMaterial).opacity = 0.36 + Math.sin(t * 4.4) * 0.1;
  });

  const holes: Array<[number, number]> = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) holes.push([(col - 1) * HOLE_STEP, (1 - row) * HOLE_STEP]);
  }

  return (
    <group position={[0, BOARD_Y, 0]}>
      <RoundedBox args={[BOARD_SIZE + 0.2, BOARD_SIZE + 0.2, 0.18]} radius={0.28} smoothness={4} position={[0, 0, -0.17]} castShadow receiveShadow>
        <meshStandardMaterial color="#8fb4e6" roughness={0.72} />
      </RoundedBox>
      <RoundedBox args={[BOARD_SIZE, BOARD_SIZE, 0.3]} radius={0.24} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#eef5ff" roughness={0.88} />
      </RoundedBox>
      {holes.map(([x, y], i) => (
        <group key={i} position={[x, y, 0.15]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.37, 0.37, 0.06, 28]} />
            <meshStandardMaterial color="#152a52" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0, 0.015]}>
            <torusGeometry args={[0.395, 0.075, 10, 30]} />
            <meshStandardMaterial color="#ffffff" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <torusGeometry args={[0.325, 0.022, 8, 26]} />
            <meshStandardMaterial color="#33558f" roughness={0.6} />
          </mesh>
        </group>
      ))}

      <sprite ref={glowRef} position={[0, 0, 0.3]} visible={false} scale={[1.5, 1.5, 1]} renderOrder={6}>
        <spriteMaterial map={glowTex} color="#ffd36b" transparent opacity={0.38} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite ref={deerRef} position={[0, 0, 0.44]} visible={false} scale={[0.98, 0.98, 1]} renderOrder={8}>
        <spriteMaterial map={deerTex} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

function WhackStage({
  myVariant,
  oppVariant,
  myName,
  oppName,
  halfH,
  activeHole,
  spawnKey,
  cheerKey,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  halfH: number;
  activeHole: number | null;
  spawnKey: number;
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
      <FrontCamera halfH={halfH} fov={30} center={[0, 0]} />
      <NightSky radius={70} moonPosition={[5.6, 4.4, -28]} />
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
      <pointLight position={[0, 2.6, 3]} intensity={34} distance={11} decay={2} color="#ffcf8a" />

      <SnowPodium radius={2.9} rimRadius={2.78} y={-2.2} />

      <PineTree position={[-2.7, -1.9, -2.6]} height={3.6} radius={1.0} star lights={14} />
      <PineTree position={[2.7, -1.9, -2.6]} height={3.2} radius={0.92} lights={12} />
      <PineTree position={[1.9, -1.9, -3.4]} height={2.6} radius={0.78} />

      <GiftBox position={[-2.05, -1.9, -0.7]} size={0.55} color="#e8453c" ribbon="#ffd36b" rotation={0.3} />
      <GiftBox position={[2.1, -1.9, -0.6]} size={0.48} color="#27d18b" ribbon="#fff6ea" rotation={-0.4} />

      {/* mascots peeking from behind the snowy board */}
      <group position={[-1.08, 0.92, -1.3]} rotation={[0, 0.22, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.7} />
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 1.95, 0]} width={1.35} />
      </group>
      <group position={[1.08, 0.92, -1.3]} rotation={[0, -0.22, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.7} />
        <NameTag name={oppName} color={oppVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 1.95, 0]} width={1.35} />
      </group>

      <WhackBoard activeHole={activeHole} spawnKey={spawnKey} />

      <Snowfall count={quality.coarse ? 70 : 120} area={[13, 8, 8]} center={[0, 1.5, 0]} speed={1.2} size={0.075} />
      <fog attach="fog" args={['#0c2042', 16, 40]} />
    </>
  );
}

interface FloatItem {
  id: number;
  hole: number;
  text: string;
  kind: 'hit' | 'wrong';
}

function resultCopy(result: 'win' | 'lose' | 'tie' | null, myMs: number | null, oppMs: number | null, err: number, total: number): { badge: string; title: string; desc: string } {
  if (result === 'win') {
    return {
      badge: '🏆',
      title: '手速王者！',
      desc: `${total} 只小驯鹿全部归位，你只用了 ${myMs === null ? '—' : (myMs / 1000).toFixed(1) + 's'}，比 TA 快了 ${oppMs === null ? '一大截' : Math.max(0, (oppMs - (myMs ?? oppMs)) / 1000).toFixed(1) + 's'}！`,
    };
  }
  if (result === 'lose') {
    return {
      badge: '❄️',
      title: '只差一点点！',
      desc: err > 2 ? '手速其实不慢，就是敲错了几次被加了时间，下一局看准再敲！' : '小驯鹿们这次先躲进 TA 的雪洞啦，下一局抢先下手！',
    };
  }
  return { badge: '🤝', title: '神同步！', desc: '两个人用时一模一样，连手速都这么有默契，再来一局分出胜负吧。' };
}

export function WhackGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new WhackEngine(session.round, session.seed, client, { hud: () => refreshRef.current(), fx: (kind, hole) => fxRef.current(kind, hole) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed],
  );
  const [hud, setHud] = useState<WhackHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const refreshRef = useRef<() => void>(() => {});
  const fxRef = useRef<(kind: 'hit' | 'wrong' | 'finish' | 'over', hole: number) => void>(() => {});
  const queued = useRef(false);
  const floatSeq = useRef(0);
  const floatTimers = useRef<number[]>([]);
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
    const timer = window.setInterval(() => {
      engine.step(0.05);
      if (engine.phase !== 'over') refreshRef.current();
    }, 60);
    return () => {
      window.clearInterval(timer);
      floatTimers.current.forEach((id) => window.clearTimeout(id));
      floatTimers.current = [];
      engine.dispose();
    };
  }, [engine]);

  fxRef.current = (kind, hole) => {
    if (kind === 'hit' || kind === 'wrong') {
      floatSeq.current += 1;
      const id = floatSeq.current;
      setFloats((list) => [...list.slice(-5), { id, hole, text: kind === 'hit' ? '+1' : '−0.5s', kind }]);
      const timer = window.setTimeout(() => {
        setFloats((list) => list.filter((f) => f.id !== id));
      }, 680);
      floatTimers.current.push(timer);
    }
  };

  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    if (hud.result === 'win') {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
    }
  }, [hud.overVisible, hud.result, engine]);

  // keyboard 1–9 on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      let idx = -1;
      if (/^Digit[1-9]$/.test(e.code)) idx = Number(e.code.slice(5)) - 1;
      else if (/^Numpad[1-9]$/.test(e.code)) idx = Number(e.code.slice(6)) - 1;
      if (idx < 0) return;
      if (hud.phase === 'play' && !hud.myFinished) {
        e.preventDefault();
        engine.hit(idx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, hud.phase, hud.myFinished]);

  const aspect = vp.w / Math.max(1, vp.h);
  const halfH = Math.max(3.5, 1.92 / Math.max(0.4, aspect));
  const cell = vp.h / (2 * halfH);
  const boardPx = cell * 3;
  const boardLeft = vp.w / 2 - boardPx / 2;
  const boardTop = vp.h / 2 + -BOARD_Y * cell - boardPx / 2;

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const showOverlay = hud.phase === 'over';

  // keep polling once the round is over so `overVisible` flips after the reveal delay
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 120);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

  const playing = hud.phase === 'play';
  const copy = resultCopy(hud.result, hud.myMs, hud.oppMs, hud.err, hud.total);
  const timeText = hud.myFinished && hud.myMs === null ? '—' : `${(hud.timeMs / 1000).toFixed(1)}s`;
  const oppFinishedText = hud.oppDnf ? '超时未完成' : `用时 ${((hud.oppMs ?? 0) / 1000).toFixed(1)}s`;

  return (
    <div className="whack">
      <div className="whack__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 30, near: 0.2, far: 120, position: [0, 0, 14] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <WhackStage
            myVariant={myVariant}
            oppVariant={oppVariant}
            myName={me.name}
            oppName={opp?.name ?? 'TA'}
            halfH={halfH}
            activeHole={hud.activeHole}
            spawnKey={hud.spawnKey}
            cheerKey={hud.myDone}
          />
        </Canvas>
      </div>

      <div
        className={`whack__holes ${playing && !hud.myFinished ? 'is-play' : ''}`}
        style={{ left: boardLeft, top: boardTop, width: boardPx, height: boardPx }}
        role="group"
        aria-label="9 个雪洞"
      >
        {Array.from({ length: 9 }, (_, hole) => {
          const live = playing && hud.activeHole === hole;
          return (
            <button
              key={hole}
              type="button"
              className={`whack__hole ${live ? 'is-live' : ''}`}
              onClick={() => engine.hit(hole)}
              disabled={!playing || hud.myFinished}
              aria-label={`雪洞 ${hole + 1}${live ? '，小驯鹿在这里！' : ''}`}
            >
              {floats
                .filter((f) => f.hole === hole)
                .map((f) => (
                  <span key={f.id} className={`whack__float whack__float--${f.kind}`}>
                    {f.text}
                  </span>
                ))}
            </button>
          );
        })}
      </div>

      <div className="whack__ui">
        <div className="whack__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="whack__pill glass" aria-label={`已敲 ${hud.idx} / ${hud.total}`}>
            <span>已敲</span>
            <strong key={hud.idx}>
              {hud.idx}
              <small> / {hud.total}</small>
            </strong>
          </div>
          <div className="whack__time glass" aria-label={`用时 ${timeText}`}>
            <span>用时</span>
            <strong>{timeText}</strong>
            {hud.err > 0 && <em>敲错 {hud.err}</em>}
          </div>
        </div>

        <div className="whack__bottom">
          {hud.waitingOpp && (
            <div className="whack__wait glass" role="status">
              <span className="spinner" aria-hidden="true" /> 你用时 {((hud.myMs ?? 0) / 1000).toFixed(1)}s，等 TA 敲完…
            </div>
          )}
          {playing && !hud.myFinished && !oppOnline && (
            <div className="whack__wait glass" role="status">
              <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
            </div>
          )}
          {!showOverlay && (
            <div className="whack__rival glass">
              <div className="whack__rival-head">
                <span className="whack__rival-ava" aria-hidden="true">
                  <Avatar value={opp?.avatar} fill />
                </span>
                <strong>{opp?.name ?? 'TA'}</strong>
                <span className={`whack__rival-stat ${hud.oppFinished ? 'is-done' : ''}`}>
                  {hud.oppFinished ? oppFinishedText : `已敲 ${hud.oppDone} / ${hud.total}`}
                </span>
              </div>
              <div className="whack__rival-bar" aria-hidden="true">
                <i style={{ width: `${(hud.oppDone / hud.total) * 100}%` }} />
              </div>
              <div className="whack__rival-foot">
                <span>敲错 {hud.oppErr} 次</span>
                <span>{playing ? '看准小驯鹿再敲，敲错 +0.5s' : hud.phase === 'countdown' ? '3、2、1 后一起开敲，先活动下手指' : ''}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count whack__count" key={hud.countdownLabel} aria-live="polite">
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
          <div className={`gameover__card gameover__card--whack glass ${hud.result === 'win' ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {copy.badge}
            </span>
            <p className="gameover__en">SNOW WHACK · {hud.total} REINDEER</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="whack__compare">
              <div className={`whack__compare-card ${hud.result === 'win' ? 'is-best' : ''}`}>
                <span>
                  <Avatar value={me.avatar} alt={`${me.name} 的头像`} /> 你
                </span>
                <strong>{hud.myMs === null ? '未完成' : `${(hud.myMs / 1000).toFixed(1)}s`}</strong>
                <small>敲错 {hud.err} 次</small>
              </div>
              <div className={`whack__compare-card ${hud.result === 'lose' ? 'is-best' : ''}`}>
                <span>
                  <Avatar value={opp?.avatar} alt={opp ? `${opp.name} 的头像` : '对手头像'} /> {opp?.name ?? 'TA'}
                </span>
                <strong>{hud.oppMs === null ? '未完成' : `${(hud.oppMs / 1000).toFixed(1)}s`}</strong>
                <small>敲错 {hud.oppErr} 次</small>
              </div>
            </div>
            <p className="gameover__sub">{copy.desc}</p>
            <p className="gameover__fun">
              {hud.result === 'win' ? '小驯鹿们说：下次想躲得再隐蔽一点。' : '小提示：先盯住冒头的那只再点，比乱敲更快哦。'}
            </p>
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

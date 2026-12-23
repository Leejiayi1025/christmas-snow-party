import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../../lib/audio';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { NightSky, PineTree, Snowfall } from '../../three/props';
import { glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, CheckIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { QUIZ_REVEAL_MS, QuizEngine, type QuizHudState } from './engine';

const KIND_META: Record<string, { label: string; short: string }> = {
  normal: { label: '普通题 · 默契 +1', short: '普通题' },
  lightning: { label: '⚡ 闪电题 · 只有 10 秒！', short: '⚡ 闪电题' },
  double: { label: '💎 双倍默契题 · 答对 +2', short: '💎 双倍题' },
};

const DEG = Math.PI / 180;
const LETTERS = ['A', 'B', 'C', 'D'];

function makeHeartGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42);
  s.bezierCurveTo(-0.62, 0.02, -0.56, 0.52, -0.24, 0.52);
  s.bezierCurveTo(-0.08, 0.52, 0, 0.4, 0, 0.28);
  s.bezierCurveTo(0, 0.4, 0.08, 0.52, 0.24, 0.52);
  s.bezierCurveTo(0.56, 0.52, 0.62, 0.02, 0, -0.42);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.12);
  return geo;
}

function StageCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / size.height;
    const fov = 34;
    const tan = Math.tan((fov / 2) * DEG);
    const dist = Math.max(11.5, 4.7 / (tan * aspect));
    camera.fov = fov;
    camera.near = 0.5;
    camera.far = 120;
    camera.position.set(0, 2.5, dist * 0.985);
    camera.lookAt(0, 1.3, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Stage({
  myVariant,
  oppVariant,
  myName,
  oppName,
  cheerKey,
  matchAt,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  cheerKey: number;
  matchAt: number;
}) {
  const heartGeo = useMemo(() => makeHeartGeometry(), []);
  const glowTex = useMemo(() => glowTexture(), []);
  const heartRef = useRef<THREE.Group>(null);
  const heartMat = useRef<THREE.MeshStandardMaterial>(null);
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
    const matchAge = matchAt ? (now - matchAt) / 1000 : 99;
    const hype = matchAge >= 0 && matchAge < 2.2 ? 1 - matchAge / 2.2 : 0;
    if (heartRef.current) {
      const base = 0.86;
      const pulse = 1 + Math.sin(t * 3.2) * 0.06 + hype * 0.32 * (0.6 + 0.4 * Math.sin(t * 16));
      heartRef.current.scale.setScalar(base * pulse);
      heartRef.current.position.y = 2.42 + Math.sin(t * 2.1) * 0.08 + hype * 0.25;
      heartRef.current.rotation.y = Math.sin(t * 0.9) * 0.32;
      heartRef.current.rotation.z = Math.sin(t * 1.7) * 0.06;
    }
    if (heartMat.current) {
      heartMat.current.emissiveIntensity = 0.55 + hype * 0.7;
    }
  });

  return (
    <>
      <StageCamera />
      <NightSky radius={70} moonPosition={[5.6, 4.6, -28]} />
      <hemisphereLight args={['#c4dcff', '#23335a', 1.0]} />
      <ambientLight intensity={0.2} color="#ffd9b5" />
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
      <pointLight position={[0, 3.2, 1.2]} intensity={26} distance={10} decay={2} color="#ffb45c" />

      {/* snowy podium */}
      <mesh position={[0, -0.32, 0]} receiveShadow>
        <cylinderGeometry args={[3.25, 2.9, 0.64, 36]} />
        <meshStandardMaterial color="#dbe9fb" roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[3.15, 0.2, 9, 44]} />
        <meshStandardMaterial color="#f2f8ff" roughness={0.92} />
      </mesh>
      <mesh position={[0, -0.75, 0]}>
        <cylinderGeometry args={[2.2, 1.3, 0.5, 20]} />
        <meshStandardMaterial color="#3d68a8" roughness={0.7} flatShading />
      </mesh>

      <PineTree position={[-2.45, 0, -1.35]} height={2.5} radius={0.72} star lights={14} />
      <PineTree position={[2.45, 0, -1.35]} height={2.3} radius={0.68} lights={12} />
      <PineTree position={[0.65, 0, -1.95]} height={1.9} radius={0.58} />

      <group position={[-1.3, 0, 0.25]} rotation={[0, 0.26, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.95} />
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 2.55, 0]} width={1.5} />
      </group>
      <group position={[1.3, 0, 0.25]} rotation={[0, -0.26, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.95} />
        <NameTag name={oppName} color={oppVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 2.55, 0]} width={1.5} />
      </group>

      <group ref={heartRef} position={[0, 2.42, 0.25]} scale={0.86}>
        <mesh geometry={heartGeo} castShadow>
          <meshStandardMaterial ref={heartMat} color="#ff5c8a" emissive="#ff2d6a" emissiveIntensity={0.55} roughness={0.28} metalness={0.15} toneMapped={false} />
        </mesh>
        <sprite scale={[4.2, 4.2, 1]} renderOrder={5} position={[0, 0, -0.35]}>
          <spriteMaterial map={glowTex} color="#ff7fa5" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      </group>

      <Snowfall count={quality.coarse ? 70 : 120} area={[13, 7, 8]} center={[0, 2.6, 0]} speed={1.2} size={0.075} />
      <fog attach="fog" args={['#0c2042', 16, 40]} />
    </>
  );
}

function funLine(score: number, total: number): string {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.95) return '几乎全中！这份默契值得立刻击个掌（再抱一下也行）。';
  if (ratio >= 0.75) return '几乎每个答案都一样，你们是真的懂彼此。';
  if (ratio >= 0.55) return '大部分想法都一样，剩下的留着慢慢聊。';
  if (ratio >= 0.35) return '一个爱吃甜一个爱吃咸，凑在一起才刚好。';
  return '答案几乎全不一样，但越不一样越有聊不完的话题。';
}

export function QuizGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new QuizEngine(session.round, session.seed, client, { hud: () => refreshRef.current() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed],
  );
  const [hud, setHud] = useState<QuizHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [cheerKey, setCheerKey] = useState(0);
  const [matchAt, setMatchAt] = useState(0);
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);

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

  // celebrate each matched answer with a tiny burst
  const lastRevealAt = useRef(0);
  useEffect(() => {
    const r = hud.reveal;
    if (!r || r.at === lastRevealAt.current) return;
    lastRevealAt.current = r.at;
    if (r.match) {
      setMatchAt(performance.now());
      setCheerKey((k) => k + 1);
      burstConfetti({ y: window.innerHeight * 0.24, count: 26, power: 460, spread: Math.PI * 1.3 });
    }
  }, [hud.reveal]);

  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 150);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

  const overShown = useRef(false);
  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    const ratio = hud.maxScore > 0 ? hud.score / hud.maxScore : 0;
    if (ratio >= 0.55) {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
      audio.sfx('win');
    } else if (ratio >= 0.35) {
      audio.sfx('match');
    } else {
      audio.sfx('lose');
    }
  }, [hud.overVisible, hud.score, hud.maxScore]);

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const q = hud.question;
  const revealing = hud.phase === 'reveal' || hud.phase === 'over';
  const reveal = hud.reveal;
  const showOverlay = hud.phase === 'over';
  const timeFrac = hud.phase === 'question' ? hud.timeLeftMs / hud.answerMs : hud.phase === 'reveal' ? hud.timeLeftMs / QUIZ_REVEAL_MS : 0;
  const timeSec = Math.ceil(hud.timeLeftMs / 1000);
  const matchCount = hud.history.filter((h) => h.match).length;
  const endRatio = hud.maxScore > 0 ? hud.score / hud.maxScore : 0;
  const kindMeta = KIND_META[hud.kind] ?? KIND_META.normal;

  return (
    <div className="quiz">
      <div className="quiz__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 34, near: 0.5, far: 120, position: [0, 2.5, 11.3] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <Stage
            myVariant={myVariant}
            oppVariant={oppVariant}
            myName={me.name}
            oppName={opp?.name ?? 'TA'}
            cheerKey={cheerKey}
            matchAt={matchAt}
          />
        </Canvas>
      </div>

      <div className="quiz__ui">
        <div className="quiz__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="quiz__progress glass">
            {hud.phase === 'countdown' ? '准备开始' : `第 ${hud.qIndex + 1} / ${hud.total} 题`}
          </div>
          <div className="quiz__score glass" aria-label={`默契值 ${hud.score}`}>
            <span>默契</span>
            <strong key={hud.score}>{hud.score}</strong>
          </div>
        </div>

        <div className="quiz__space" aria-hidden="true" />

        <div className="quiz__body">
          <div className="quiz__card glass">
            <div className="quiz__card-head">
              <span className="quiz__qnum">
                Q{hud.qIndex + 1}
                <span className={`quiz__kind is-${hud.kind}`}>{kindMeta.label}</span>
                {hud.streak >= 2 && <span className="quiz__combo">🔥 连击 ×{hud.streak}</span>}
              </span>
              <span className={`quiz__timer ${hud.phase === 'question' && timeSec <= 5 ? 'is-low' : ''}`}>
                {hud.phase === 'question' ? `${timeSec}s` : hud.phase === 'reveal' ? '揭晓中' : hud.phase === 'over' ? '完成' : '准备'}
              </span>
            </div>
            <h2 className={`quiz__question ${hud.kind !== 'normal' ? `is-${hud.kind}` : ''}`}>{q.q}</h2>
            <div className="quiz__timebar" aria-hidden="true">
              <i className={revealing ? 'is-reveal' : ''} style={{ width: `${Math.max(0, Math.min(1, timeFrac)) * 100}%` }} />
            </div>
          </div>

          <div className="quiz__options" role="group" aria-label="答案选项">
            {q.options.map((label, i) => {
              const mine = revealing ? reveal?.my === i : hud.myPick === i;
              const theirs = revealing && reveal?.opp === i;
              const isMatch = revealing && reveal?.match && reveal.my === i;
              const dim = revealing && !mine && !theirs;
              const cls = [
                'quiz__option',
                'glass',
                mine ? 'is-picked' : '',
                isMatch ? 'is-match' : '',
                revealing && mine && !isMatch ? 'is-mine' : '',
                revealing && theirs && !isMatch ? 'is-opp' : '',
                dim ? 'is-dim' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={i}
                  type="button"
                  className={cls}
                  disabled={revealing || hud.phase !== 'question'}
                  onClick={() => engine.pick(i)}
                >
                  <span className="quiz__letter">{LETTERS[i]}</span>
                  <span className="quiz__label">{label}</span>
                  <span className="quiz__chips">
                    {revealing && mine && (
                      <span className="quiz__chip quiz__chip--me" title="你的选择">
                        <Avatar value={me.avatar} alt={me.name} fill />
                      </span>
                    )}
                    {revealing && theirs && (
                      <span className="quiz__chip quiz__chip--opp" title="TA 的选择">
                        <Avatar value={opp?.avatar} alt={opp?.name ?? 'TA'} fill />
                      </span>
                    )}
                    {isMatch && revealing && reveal?.my === i && reveal?.opp === i && (
                      <span className="quiz__chip quiz__chip--tick" aria-hidden="true">
                        <CheckIcon size={14} />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="quiz__foot">
            {hud.phase === 'question' && (
              <>
                {hud.myPick === null ? (
                  <p className="quiz__status">
                    {hud.oppAnswered ? 'TA 已经选好了，就差你啦～' : '选一个最符合你心里的答案'}
                  </p>
                ) : hud.oppAnswered ? (
                  <p className="quiz__status">揭晓答案…</p>
                ) : (
                  <p className="quiz__status quiz__status--wait">
                    <span className="spinner" aria-hidden="true" /> 已锁定，等 TA 选择…
                  </p>
                )}
              </>
            )}
            {revealing && reveal && (
              <p className={`quiz__verdict ${reveal.match ? 'is-match' : 'is-miss'}`} key={reveal.at}>
                {reveal.match
                  ? `${reveal.kind === 'double' ? '💎 双倍默契！' : '心有灵犀！'}默契 +${reveal.gained}${reveal.bonus ? '（连击奖励 +1）' : ''}`
                  : reveal.my === null || reveal.opp === null
                    ? '时间到！这题没来得及对上'
                    : reveal.kind === 'lightning'
                      ? '⚡ 闪电题没对上～下一题手速快一点'
                      : '想法不一样～下一题再战'}
              </p>
            )}
          </div>

          {!oppOnline && !showOverlay && (
            <div className="game-wait glass quiz__wait">
              <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
            </div>
          )}
        </div>
      </div>

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count quiz__count" key={hud.countdownLabel} aria-live="polite">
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
          <div className={`gameover__card gameover__card--quiz glass ${endRatio >= 0.55 ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {endRatio >= 0.75 ? '💘' : endRatio >= 0.45 ? '💞' : '✨'}
            </span>
            <p className="gameover__en">{hud.verdict.en}</p>
            <h2 className="gameover__title">{hud.verdict.title}</h2>
            <div className="quiz__total">
              <strong>{hud.score}</strong>
              <span>/ {hud.maxScore}</span>
            </div>
            <p className="gameover__sub">
              {hud.verdict.desc}（共 {hud.total} 题，最高连击 ×{hud.bestStreak}）
            </p>
            <p className="gameover__fun">{funLine(hud.score, hud.maxScore)}</p>
            <div className="quiz__dots" aria-label={`${hud.total} 题中答对 ${matchCount} 题`}>
              {Array.from({ length: hud.total }, (_, i) => {
                const item = hud.history[i];
                return (
                  <span key={i} className={`quiz__dot ${item?.match ? 'is-match' : 'is-miss'} ${item?.kind === 'double' ? 'is-double' : item?.kind === 'lightning' ? 'is-lightning' : ''}`} title={`第 ${i + 1} 题${item ? ` · ${KIND_META[item.kind].short}` : ''}`}>
                    {item?.match ? '♥' : '·'}
                  </span>
                );
              })}
            </div>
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

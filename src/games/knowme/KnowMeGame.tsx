import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../../lib/audio';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { NightSky, PineTree, Snowfall } from '../../three/props';
import { SnowPodium, StageCamera } from '../../three/stage';
import { badgeTexture, glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, CheckIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { KM_ANSWER_MS, KM_REVEAL_MS, KnowMeEngine, type KnowMeHudState } from './engine';

const LETTERS = ['A', 'B', 'C', 'D'];

function Stage({
  myVariant,
  oppVariant,
  myName,
  oppName,
  badge,
  cheerKey,
  matchAt,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  badge: 'q' | 'check' | 'cross';
  cheerKey: number;
  matchAt: number;
}) {
  const glowTex = useMemo(() => glowTexture(), []);
  const qTex = useMemo(() => badgeTexture('?', '#fff3c9', '#f6b23c', '#ffffff', '#7a3e00'), []);
  const okTex = useMemo(() => badgeTexture('check', '#b8fbe0', '#27d18b', '#ffffff', '#05432f'), []);
  const noTex = useMemo(() => badgeTexture('cross', '#ffc2bc', '#e8453c', '#ffffff', '#ffffff'), []);
  const tex = badge === 'check' ? okTex : badge === 'cross' ? noTex : qTex;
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
    const age = matchAt ? (now - matchAt) / 1000 : 99;
    const pop = age >= 0 && age < 0.55 ? 1 + Math.sin((age / 0.55) * Math.PI) * 0.28 : 1;
    if (badgeRef.current) {
      badgeRef.current.position.y = 2.34 + Math.sin(t * 2.1) * 0.08;
      badgeRef.current.position.z = 0.3;
      badgeRef.current.scale.setScalar(1.42 * pop);
      badgeRef.current.material.rotation = Math.sin(t * 0.9) * 0.1;
    }
    if (glowRef.current) {
      const gm = glowRef.current.material as THREE.SpriteMaterial;
      gm.opacity = 0.34 + Math.sin(t * 2.4) * 0.08 + (age >= 0 && age < 1 ? 0.25 * (1 - age) : 0);
      glowRef.current.position.y = 2.34 + Math.sin(t * 2.1) * 0.08;
    }
  });

  return (
    <>
      <StageCamera halfH={3.0} fov={34} tilt={4} back={1.2} />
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
      <pointLight position={[0, 3.2, 1.4]} intensity={26} distance={10} decay={2} color="#ffb45c" />

      <SnowPodium radius={3.25} rimRadius={3.15} />

      <PineTree position={[-2.45, 0, -1.35]} height={2.5} radius={0.72} star lights={14} />
      <PineTree position={[2.45, 0, -1.35]} height={2.3} radius={0.68} lights={12} />
      <PineTree position={[0.72, 0, -1.95]} height={1.9} radius={0.58} />

      <group position={[-1.34, 0, 0.25]} rotation={[0, 0.26, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.95} />
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 2.55, 0]} width={1.5} />
      </group>
      <group position={[1.34, 0, 0.25]} rotation={[0, -0.26, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.95} />
        <NameTag name={oppName} color={oppVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 2.55, 0]} width={1.5} />
      </group>

      <sprite ref={glowRef} position={[0, 2.62, 0.1]} scale={[4.6, 4.6, 1]} renderOrder={4}>
        <spriteMaterial map={glowTex} color={badge === 'check' ? '#6ff0bd' : badge === 'cross' ? '#ff8a80' : '#ffd36b'} transparent opacity={0.36} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite ref={badgeRef} position={[0, 2.62, 0.3]} scale={[1.52, 1.52, 1]} renderOrder={6}>
        <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </sprite>

      <Snowfall count={quality.coarse ? 70 : 120} area={[13, 7, 8]} center={[0, 2.6, 0]} speed={1.2} size={0.075} />
      <fog attach="fog" args={['#0c2042', 16, 40]} />
    </>
  );
}

function verdictLine(score: number, total: number): string {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.95) return '几乎道道全中，你们是不是偷偷对过答案？';
  if (ratio >= 0.75) return '这默契不是一天两天了，记得夸夸彼此。';
  if (ratio >= 0.55) return '大方向都很懂对方，剩下的小秘密慢慢解锁。';
  if (ratio >= 0.35) return '一半靠了解一半靠运气，下次约会继续聊！';
  return '原来还有这么多不知道的小习惯，正好一个一个问出来。';
}

export function KnowMeGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new KnowMeEngine(session.round, session.seed, isHost, client, { hud: () => refreshRef.current() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, isHost],
  );
  const [hud, setHud] = useState<KnowMeHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const [cheerKey, setCheerKey] = useState(0);
  const [matchAt, setMatchAt] = useState(0);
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

  const lastRevealAt = useRef(0);
  useEffect(() => {
    const r = hud.reveal;
    if (!r || r.at === lastRevealAt.current) return;
    lastRevealAt.current = r.at;
    if (hud.phase === 'over' || hud.overVisible) return;
    if (r.match) {
      setMatchAt(performance.now());
      setCheerKey((k) => k + 1);
      burstConfetti({ y: window.innerHeight * 0.24, count: 24, power: 440, spread: Math.PI * 1.3 });
    }
  }, [hud.reveal, hud.phase, hud.overVisible]);

  const overShown = useRef(false);
  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    const ratio = hud.total > 0 ? hud.score / hud.total : 0;
    if (ratio >= 0.55) {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
      audio.sfx('win');
    } else if (ratio >= 0.35) {
      audio.sfx('match');
    } else {
      audio.sfx('lose');
    }
  }, [hud.overVisible, hud.score, hud.total]);

  // keyboard 1–4 / A–D on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const map: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3 };
      const idx = map[e.code];
      if (idx === undefined) return;
      if (hud.phase === 'question' && hud.myPick === null) {
        e.preventDefault();
        engine.pick(idx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, hud.phase, hud.myPick]);

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const q = hud.question;
  const revealing = hud.phase === 'reveal' || hud.phase === 'over';
  const reveal = hud.reveal;
  const showOverlay = hud.phase === 'over';
  const timeFrac = hud.phase === 'question' ? hud.timeLeftMs / KM_ANSWER_MS : hud.phase === 'reveal' ? hud.timeLeftMs / KM_REVEAL_MS : 0;

  // keep polling once the round is over so `overVisible` flips after the final reveal
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 120);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);
  const timeSec = Math.ceil(hud.timeLeftMs / 1000);
  const subjectAvatar = reveal ? (
    <Avatar value={reveal.subjectIsMe ? me.avatar : opp?.avatar} alt={reveal.subjectIsMe ? me.name : (opp?.name ?? 'TA')} fill />
  ) : null;
  const guessAvatar = reveal ? (
    <Avatar value={reveal.subjectIsMe ? opp?.avatar : me.avatar} alt={reveal.subjectIsMe ? (opp?.name ?? 'TA') : me.name} fill />
  ) : null;
  const badge = reveal ? (reveal.match ? 'check' : 'cross') : 'q';
  const bothAnswered = hud.phase === 'question' && hud.myPick !== null && hud.oppAnswered;
  const endRatio = hud.total > 0 ? hud.score / hud.total : 0;

  return (
    <div className="quiz km">
      <div className="quiz__stage" aria-hidden="true">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 34, near: 0.2, far: 180, position: [0, 1.9, 11.2] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <Stage
            myVariant={myVariant}
            oppVariant={oppVariant}
            myName={me.name}
            oppName={opp?.name ?? 'TA'}
            badge={badge}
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
          <div className="quiz__progress glass">{hud.phase === 'countdown' ? '准备开始' : `第 ${hud.qIndex + 1} / ${hud.total} 题`}</div>
          <div className="quiz__score glass" aria-label={`默契值 ${hud.score}`}>
            <span>默契</span>
            <strong key={hud.score}>{hud.score}</strong>
          </div>
        </div>

        <div className="quiz__space" aria-hidden="true" />

        <div className="quiz__body">
          <div className={`quiz__card glass km__card ${hud.subjectIsMe ? 'is-subject' : 'is-guesser'}`}>
            <div className="km__role-row">
              <span className={`km__role ${hud.subjectIsMe ? 'is-subject' : 'is-guesser'}`}>
                {hud.subjectIsMe ? (
                  <>
                    <Avatar value={me.avatar} alt={me.name} /> 你来回答
                  </>
                ) : (
                  <>
                    <Avatar value={opp?.avatar} alt={opp?.name ?? 'TA'} /> TA 来回答 · 你来猜
                  </>
                )}
              </span>
              <span className={`quiz__timer ${hud.phase === 'question' && timeSec <= 5 ? 'is-low' : ''}`}>
                {hud.phase === 'question' ? `${timeSec}s` : hud.phase === 'reveal' ? '揭晓中' : hud.phase === 'over' ? '完成' : '准备'}
              </span>
            </div>
            {/* Questions are written from the guesser's view ("TA …"); when I am the one answering, read them as "你 …". */}
            <h2 className="quiz__question km__question">{hud.subjectIsMe ? q.q.replace(/TA\s*/g, '你') : q.q}</h2>
            <p className="km__cue">
              {revealing
                ? reveal?.match
                  ? '你们想的一模一样！'
                  : reveal?.subjectPick === null
                    ? 'TA 没来得及回答，这题算平局～'
                    : reveal?.guessPick === null
                      ? '有人没来得及作答，下次快一点哦'
                      : `TA 的真实答案和你猜的不一样～`
                : hud.subjectIsMe
                  ? '按你心里的真实想法选，让 TA 猜猜你会选哪个'
                  : `你觉得 ${opp?.name ?? 'TA'} 会选哪一个？`}
            </p>
            <div className="quiz__timebar" aria-hidden="true">
              <i className={revealing ? 'is-reveal' : ''} style={{ width: `${Math.max(0, Math.min(1, timeFrac)) * 100}%` }} />
            </div>
          </div>

          <div className="quiz__options km__options" role="group" aria-label="答案选项">
            {q.options.map((label, i) => {
              const isTruth = revealing ? reveal?.subjectPick === i : null;
              const isGuess = revealing ? reveal?.guessPick === i : null;
              const isMatch = revealing && reveal?.match && isTruth;
              const isMine = !revealing && hud.myPick === i;
              const dim = revealing && !isTruth && !isGuess;
              const cls = [
                'quiz__option',
                'glass',
                'km__option',
                isMine ? 'is-picked' : '',
                isMatch ? 'is-match' : '',
                revealing && isTruth && !isMatch ? 'km-opt--truth' : '',
                revealing && isGuess && !isMatch ? 'km-opt--guess' : '',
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
                  <span className="quiz__chips km__chips">
                    {revealing && isTruth && (
                      <span className="quiz__chip km-chip km-chip--truth" title="TA 的真实答案">
                        {subjectAvatar}
                      </span>
                    )}
                    {revealing && isGuess && (
                      <span className="quiz__chip km-chip km-chip--guess" title="猜的答案">
                        {guessAvatar}
                      </span>
                    )}
                    {isMatch && (
                      <span className="quiz__chip quiz__chip--tick" aria-hidden="true">
                        <CheckIcon size={14} />
                      </span>
                    )}
                    {revealing && isTruth && !isGuess && (
                      <span className="km__mark km__mark--truth" aria-hidden="true">
                        答
                      </span>
                    )}
                    {revealing && isGuess && !isTruth && (
                      <span className="km__mark km__mark--guess" aria-hidden="true">
                        猜
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="quiz__foot">
            {hud.phase === 'question' && hud.myPick === null && (
              <p className={`quiz__status ${hud.oppAnswered ? 'quiz__status--wait' : ''}`}>
                {hud.oppAnswered
                  ? hud.subjectIsMe
                    ? 'TA 已经猜好了，就等你回答啦～'
                    : 'TA 已经回答好了，你来猜猜看～'
                  : hud.subjectIsMe
                    ? '认真选一个，TA 正在猜你会选什么'
                    : `选一个你觉得 ${opp?.name ?? 'TA'} 会选的答案`}
              </p>
            )}
            {hud.phase === 'question' && hud.myPick !== null && !bothAnswered && (
              <p className="quiz__status quiz__status--wait">
                <span className="spinner" aria-hidden="true" />{' '}
                {hud.oppAnswered ? '两个人都答好啦，马上揭晓…' : hud.subjectIsMe ? '答案已锁定，等 TA 来猜…' : '已经猜好了，等 TA 作答…'}
              </p>
            )}
            {revealing && reveal && (
              <p className={`quiz__verdict ${reveal.match ? 'is-match' : 'is-miss'}`} key={reveal.at}>
                {reveal.match
                  ? '猜中啦！默契 +1'
                  : reveal.subjectPick === null || reveal.guessPick === null
                    ? '时间到！这题没来得及对上'
                    : '差一点～下一题再猜！'}
              </p>
            )}
          </div>

          <div className="km__legend" aria-label="本局分工">
            <span className={!hud.subjectIsMe && !revealing ? 'is-active' : ''}>
              你猜 TA <strong>{hud.myGuessHits}</strong>
            </span>
            <i aria-hidden="true" />
            <span className={hud.subjectIsMe && !revealing ? 'is-active' : ''}>
              TA 猜你 <strong>{hud.oppGuessHits}</strong>
            </span>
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
          <div className={`gameover__card gameover__card--quiz gameover__card--km glass ${endRatio >= 0.55 ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {endRatio >= 0.75 ? '💘' : endRatio >= 0.45 ? '💞' : '✨'}
            </span>
            <p className="gameover__en">{hud.verdict.en}</p>
            <h2 className="gameover__title">{hud.verdict.title}</h2>
            <div className="quiz__total km__total">
              <strong>{hud.score}</strong>
              <span>/ {hud.total}</span>
            </div>
            <p className="gameover__sub">{hud.verdict.desc}</p>
            <div className="km__scores">
              <div>
                <span>你猜 TA</span>
                <strong>
                  {hud.myGuessHits}
                  <small> / {hud.myGuessTotal}</small>
                </strong>
              </div>
              <div>
                <span>TA 猜你</span>
                <strong>
                  {hud.oppGuessHits}
                  <small> / {hud.oppGuessTotal}</small>
                </strong>
              </div>
            </div>
            <p className="gameover__fun">{verdictLine(hud.score, hud.total)}</p>
            <div className="quiz__dots" aria-label={`${hud.total} 题中猜对 ${hud.score} 题`}>
              {Array.from({ length: hud.total }, (_, i) => {
                const item = hud.history[i];
                return (
                  <span key={i} className={`quiz__dot ${item?.match ? 'is-match' : 'is-miss'}`} title={`第 ${i + 1} 题`}>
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

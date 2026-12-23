import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { audio } from '../../lib/audio';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import type { MascotVariant } from '../../three/Mascot';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { WHACK_LEVELS, WhackEngine, type WhackFxKind, type WhackHudState, type WhackLevelResult, type WhackSpawnKind } from './engine';
import { BOARD_Y, WhackStage } from './WhackStage';

interface FloatItem {
  id: number;
  hole: number;
  text: string;
  kind: 'hit' | 'gold' | 'bomb' | 'wrong';
}

function fmtMs(ms: number | null): string {
  return ms === null ? '超时' : `${(ms / 1000).toFixed(1)}s`;
}

function joinedErrs(results: WhackLevelResult[], key: 'myErr' | 'oppErr'): number {
  return results.reduce((n, r) => n + r[key], 0);
}

function resultCopy(hud: WhackHudState, oppName: string): { badge: string; title: string; desc: string; fun: string } {
  const mine = hud.myTotalMs ?? 0;
  const theirs = hud.oppTotalMs ?? 0;
  const diff = Math.abs(mine - theirs) / 1000;
  if (hud.result === 'win') {
    return {
      badge: '🏆',
      title: '三关手速王就是你！',
      desc: `三关总用时 ${fmtMs(hud.myTotalMs)}，比 ${oppName} 快了 ${diff.toFixed(1)}s！从热身雪场一路敲到极速雪场，一只驯鹿都没放过。`,
      fun: '金色驯鹿是隐藏加分项：点中一只就能少 0.8 秒，下次可以优先盯它～',
    };
  }
  if (hud.result === 'lose') {
    return {
      badge: '❄️',
      title: '就差一点点！',
      desc: `${oppName} 三关总用时 ${fmtMs(hud.oppTotalMs)}，你 ${fmtMs(hud.myTotalMs)}，差距只有 ${diff.toFixed(1)}s，下一局先躲开雪人炸弹就能翻盘！`,
      fun: '雪人炸弹会自己消失，不用点它；看准小驯鹿和金色驯鹿再下手。',
    };
  }
  return { badge: '🤝', title: '神同步！', desc: `两个人三关总用时都是 ${fmtMs(hud.myTotalMs)}，连手速都这么有默契，再来一局分出胜负吧。`, fun: '小提示：手指悬在雪洞上方，冒头就点，比来回移动更快。' };
}

export function WhackGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const fxRef = useRef<(kind: WhackFxKind, hole: number) => void>(() => {});
  const stageFxRef = useRef<((kind: WhackFxKind, hole: number) => void) | null>(null);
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

  // keep polling once a level ends so the reveal / over overlay flips on time
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 120);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

  fxRef.current = (kind, hole) => {
    stageFxRef.current?.(kind, hole);
    if (kind === 'level' || kind === 'over' || kind === 'finish') return;
    const text = kind === 'hit' ? '+1' : kind === 'gold' ? '🌟 −0.8s' : kind === 'bomb' ? '💥 +1.0s' : '−0.5s';
    const itemKind: FloatItem['kind'] = kind === 'wrong' ? 'wrong' : kind;
    floatSeq.current += 1;
    const id = floatSeq.current;
    setFloats((list) => [...list.slice(-7), { id, hole, text, kind: itemKind }]);
    const timer = window.setTimeout(() => {
      setFloats((list) => list.filter((f) => f.id !== id));
    }, 760);
    floatTimers.current.push(timer);
  };

  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    if (hud.result === 'win') {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
    }
  }, [hud.overVisible, hud.result]);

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
        audio.sfx('tap');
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
  const playing = hud.phase === 'play';
  const copy = resultCopy(hud, opp?.name ?? 'TA');
  const timeText = hud.myFinished && hud.timeMs <= 0 && hud.penaltyMs === 0 && hud.bonusMs === 0 && hud.idx < hud.total ? '—' : fmtMs(hud.timeMs);
  const levelResult = hud.levelResult as WhackLevelResult | null;
  const nextCfg = hud.level + 1 < WHACK_LEVELS.length ? WHACK_LEVELS[hud.level + 1] : null;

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
            activeKind={hud.activeKind}
            spawnKey={hud.spawnKey}
            cheerKey={hud.myDone + hud.level * 100}
            fxApiRef={stageFxRef}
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
          const kind: WhackSpawnKind | null = live ? hud.activeKind : null;
          const label = kind === 'bomb' ? '，是雪人炸弹，别敲！' : kind === 'gold' ? '，金色驯鹿在这里！' : kind === 'deer' ? '，小驯鹿在这里！' : '';
          return (
            <button
              key={hole}
              type="button"
              className={`whack__hole ${live ? `is-live is-${kind}` : ''}`}
              onClick={() => {
                if (!playing || hud.myFinished) return;
                audio.sfx('tap');
                engine.hit(hole);
              }}
              disabled={!playing || hud.myFinished}
              aria-label={`雪洞 ${hole + 1}${label}`}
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
        <div className="whack__head">
        <div className="whack__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="whack__pill glass" aria-label={`第 ${hud.level + 1} 关，共 ${hud.totalLevels} 关，已敲 ${hud.idx} / ${hud.total}`}>
            <span>
              第 {hud.level + 1}/{hud.totalLevels} 关 · 已敲
            </span>
            <strong key={`${hud.level}-${hud.idx}`}>
              {hud.idx}
              <small> / {hud.total}</small>
            </strong>
          </div>
          <div className="whack__time glass" aria-label={`本关用时 ${timeText}`}>
            <span>本关用时</span>
            <strong>{timeText}</strong>
            {hud.bonusMs > 0 && <em className="is-gold">🌟 −{(hud.bonusMs / 1000).toFixed(1)}s</em>}
          </div>
        </div>

        <div className="whack__pips" aria-hidden="true">
          {Array.from({ length: hud.totalLevels }, (_, i) => {
            const r = hud.levelResults[i];
            const cls = r ? `is-${r.outcome}` : i === hud.level && !showOverlay ? 'is-now' : '';
            return <i key={i} className={cls} />;
          })}
        </div>

        {!showOverlay && (
          <div className="whack__hint glass">
            <strong>{hud.levelTitle}</strong>
            <span>{hud.levelHint}</span>
          </div>
        )}
        </div>

        <div className="whack__bottom">
          {hud.waitingOpp && (
            <div className="whack__wait glass" role="status">
              <span className="spinner" aria-hidden="true" /> 你本关用时 {fmtMs(hud.timeMs)}，等 TA 敲完…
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
                  {hud.oppFinished ? (hud.oppDnf ? '超时未完成' : `用时 ${fmtMs(hud.oppMs)}`) : `已敲 ${hud.oppDone} / ${hud.total}`}
                </span>
              </div>
              <div className="whack__rival-bar" aria-hidden="true">
                <i style={{ width: `${(hud.oppDone / hud.total) * 100}%` }} />
              </div>
              <div className="whack__rival-foot">
                <span>敲错 {hud.oppErr} 次</span>
                <span>{playing ? '看准驯鹿再敲 · 敲错 +0.5s · 炸弹 +1s' : hud.phase === 'countdown' ? '3、2、1 后一起开敲，先活动下手指' : ''}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {hud.toast && !showOverlay && hud.phase !== 'reveal' && (
        <div className="whack__toast" key={hud.toast.id} aria-live="polite">
          {hud.toast.text}
        </div>
      )}

      {hud.phase === 'reveal' && levelResult && (
        <div className="whack__reveal glass" aria-live="polite">
          <strong>
            {levelResult.outcome === 'win' ? `🎉 第 ${hud.level + 1} 关你更快！` : levelResult.outcome === 'lose' ? `第 ${hud.level + 1} 关被 TA 抢先了` : `第 ${hud.level + 1} 关打平`}
          </strong>
          <div className="whack__reveal-rows">
            <span>
              你 <b>{fmtMs(levelResult.myMs)}</b>
            </span>
            <em>VS</em>
            <span>
              TA <b>{fmtMs(levelResult.oppMs)}</b>
            </span>
          </div>
          <small>
            {nextCfg
              ? `下一关：${nextCfg.name}（${nextCfg.targets} 只驯鹿${nextCfg.bombRate > 0 ? ' + 黄金驯鹿 / 雪人炸弹' : ''}）马上开始…`
              : `三关总用时 你 ${fmtMs(hud.myTotalMs)} · TA ${fmtMs(hud.oppTotalMs)}，马上看结果…`}
          </small>
        </div>
      )}

      {hud.countdownLabel && !showOverlay && hud.phase !== 'reveal' && (
        <div className="sb__count whack__count" key={`${hud.level}-${hud.countdownLabel}`} aria-live="polite">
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
            <p className="gameover__en">SNOW WHACK · 3 LEVELS</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="whack__compare">
              <div className={`whack__compare-card ${hud.result === 'win' ? 'is-best' : ''}`}>
                <span>
                  <Avatar value={me.avatar} alt={`${me.name} 的头像`} /> 你
                </span>
                <strong>{fmtMs(hud.myTotalMs)}</strong>
                <small>敲错 {joinedErrs(hud.levelResults, 'myErr')} 次</small>
              </div>
              <div className={`whack__compare-card ${hud.result === 'lose' ? 'is-best' : ''}`}>
                <span>
                  <Avatar value={opp?.avatar} alt={opp ? `${opp.name} 的头像` : '对手头像'} /> {opp?.name ?? 'TA'}
                </span>
                <strong>{fmtMs(hud.oppTotalMs)}</strong>
                <small>敲错 {joinedErrs(hud.levelResults, 'oppErr')} 次</small>
              </div>
            </div>
            <div className="whack__recap">
              {hud.levelResults.map((r) => (
                <div key={r.level} className={`whack__recap-row is-${r.outcome}`}>
                  <span>
                    第 {r.level + 1} 关 {WHACK_LEVELS[r.level].name}
                  </span>
                  <b>
                    {fmtMs(r.myMs)} : {fmtMs(r.oppMs)}
                  </b>
                  <i>{r.outcome === 'win' ? '胜' : r.outcome === 'lose' ? '负' : '平'}</i>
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

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { PlayerInfo } from '../../net/room';
import type { Profile } from '../../lib/storage';
import type { RaceEngine, RaceLevelResult } from './RaceEngine';

export interface RaceOverCopy {
  badge: string;
  title: string;
  desc: string;
  fun: string;
}

export interface RaceViewProps<E extends RaceEngine> {
  engine: E;
  me: Profile;
  opp: PlayerInfo | null;
  oppOnline: boolean;
  rematchPending: boolean;
  onExit: () => void;
  onRematch: () => void;
  /** css variant suffix: race--<variant> */
  variant: string;
  glyph: string;
  en: string;
  scoreLabel: string;
  formatScore: (hud: ReturnType<E['hudState']>) => { me: string; opp: string };
  formatLevelResult: (r: RaceLevelResult) => string;
  overCopy: (hud: ReturnType<E['hudState']>) => RaceOverCopy;
  children: (hud: ReturnType<E['hudState']>, engine: E) => ReactNode;
}

export function RaceView<E extends RaceEngine>({
  engine,
  me,
  opp,
  oppOnline,
  rematchPending,
  onExit,
  onRematch,
  variant,
  glyph,
  en,
  scoreLabel,
  formatScore,
  formatLevelResult,
  overCopy,
  children,
}: RaceViewProps<E>) {
  type H = ReturnType<E['hudState']>;
  const [hud, setHud] = useState<H>(() => engine.hudState() as H);
  const [confirmExit, setConfirmExit] = useState(false);
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);
  const overShown = useRef(false);

  useEffect(() => {
    engine.setOppOnline(oppOnline);
  }, [engine, oppOnline]);

  useEffect(() => {
    refreshRef.current = () => {
      if (queued.current) return;
      queued.current = true;
      requestAnimationFrame(() => {
        queued.current = false;
        setHud(engine.hudState() as H);
      });
    };
    engine.setHudSink(() => refreshRef.current());
    refreshRef.current();
    const timer = window.setInterval(() => engine.step(0.05), 50);
    return () => {
      engine.setHudSink(null);
      window.clearInterval(timer);
      engine.dispose();
    };
  }, [engine]);

  useEffect(() => {
    if (!hud.overVisible || overShown.current) return;
    overShown.current = true;
    if (hud.result === 'win') {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2400, 22);
    }
  }, [hud.overVisible, hud.result]);

  const showOverlay = hud.phase === 'over';
  const lastResult = hud.results.length ? hud.results[hud.results.length - 1] : null;
  const score = formatScore(hud);
  const copy = overCopy(hud);
  const myColor = hud.result === 'win' ? 'is-win' : hud.result === 'lose' ? 'is-lose' : '';

  return (
    <div className={`race race--${variant}`}>
      <div className="race__bg" aria-hidden="true">
        <span className="race__glyph">{glyph}</span>
      </div>

      <div className="race__ui">
        <div className="race__top">
          <button type="button" className="icon-btn" onClick={() => (showOverlay ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="race__pill glass">
            <strong>{hud.levelTitle}</strong>
            <small>
              第 {hud.level + 1} / {hud.totalLevels} 关
            </small>
            <span className="race__pips" aria-hidden="true">
              {Array.from({ length: hud.totalLevels }, (_, i) => {
                const r = hud.results[i];
                const cls = r ? `is-${r.outcome}` : i === hud.level && !showOverlay ? 'is-now' : '';
                return <i key={i} className={cls} />;
              })}
            </span>
          </div>
          <div className="race__score glass" aria-label={`${scoreLabel} 你 ${score.me}，TA ${score.opp}`}>
            <span>{scoreLabel}</span>
            <strong>
              {score.me}
              <em>:</em>
              {score.opp}
            </strong>
          </div>
        </div>

        <div className="race__body">{children(hud, engine)}</div>
      </div>

      {hud.phase === 'intro' && !showOverlay && (
        <div className="race__intro" aria-live="polite">
          <div className="race__intro-card glass">
            <span className="race__intro-glyph" aria-hidden="true">
              {glyph}
            </span>
            <p className="race__intro-en">{en}</p>
            <h2>{hud.levelTitle}</h2>
            <p>{hud.levelHint}</p>
            <span className="race__intro-go">准备…</span>
          </div>
        </div>
      )}

      {hud.phase === 'reveal' && lastResult && !showOverlay && (
        <div className={`race__reveal is-${lastResult.outcome}`} aria-live="polite">
          <div className="race__reveal-card glass">
            <strong>{lastResult.outcome === 'win' ? '这一关你赢了！🎉' : lastResult.outcome === 'lose' ? '这一关 TA 赢了' : '这一关打平！'}</strong>
            <div className="race__reveal-rows">
              <span className="is-me">
                <Avatar value={me.avatar} alt={me.name} /> 你 <b>{formatLevelResult(lastResult).split('|')[0]}</b>
              </span>
              <em>VS</em>
              <span className="is-opp">
                <Avatar value={opp?.avatar} alt={opp?.name ?? 'TA'} /> {opp?.name ?? 'TA'} <b>{formatLevelResult(lastResult).split('|')[1]}</b>
              </span>
            </div>
            <small>{hud.level + 1 >= hud.totalLevels ? '马上看总成绩…' : '下一关马上开始…'}</small>
          </div>
        </div>
      )}

      {hud.phase === 'play' && !oppOnline && !showOverlay && (
        <div className="game-wait glass race__wait">
          <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
        </div>
      )}

      {hud.countdownLabel && !showOverlay && (
        <div className="sb__count race__count" key={hud.countdownLabel} aria-live="polite">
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
          <div className={`gameover__card gameover__card--race glass ${myColor}`}>
            <span className="gameover__badge" aria-hidden="true">
              {copy.badge}
            </span>
            <p className="gameover__en">{en}</p>
            <h2 className="gameover__title">{copy.title}</h2>
            <div className="race__compare">
              <div className={`race__compare-card ${hud.result === 'win' ? 'is-best' : ''}`}>
                <span>
                  <Avatar value={me.avatar} alt={me.name} /> 你
                </span>
                <strong>{score.me}</strong>
                <small>{hud.myWins} 关胜</small>
              </div>
              <div className={`race__compare-card ${hud.result === 'lose' ? 'is-best' : ''}`}>
                <span>
                  <Avatar value={opp?.avatar} alt={opp?.name ?? 'TA'} /> {opp?.name ?? 'TA'}
                </span>
                <strong>{score.opp}</strong>
                <small>{hud.oppWins} 关胜</small>
              </div>
            </div>
            <p className="gameover__sub">{copy.desc}</p>
            <div className="race__recap">
              {hud.results.map((r) => (
                <div key={r.level} className={`race__recap-row is-${r.outcome}`}>
                  <span>第 {r.level + 1} 关</span>
                  <b>{formatLevelResult(r).split('|')[0]}</b>
                  <em>vs</em>
                  <b>{formatLevelResult(r).split('|')[1]}</b>
                  <i>{r.outcome === 'win' ? '胜' : r.outcome === 'lose' ? '负' : '平'}</i>
                </div>
              ))}
            </div>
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

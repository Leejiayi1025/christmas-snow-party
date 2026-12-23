import { useMemo } from 'react';
import type { GameProps } from '../types';
import { RaceView } from '../race/RaceView';
import type { RaceLevelResult } from '../race/RaceEngine';
import { MathEngine, type MathHud } from './engine';

function fmtMs(ms: number | null): string {
  return ms === null ? '未完成' : `${(ms / 1000).toFixed(1)}s`;
}

const LETTERS = ['A', 'B', 'C', 'D'];

function MathBoard({ hud, engine }: { hud: MathHud; engine: MathEngine }) {
  const qIndex = Math.min(hud.qi, hud.qTotal - 1);
  const sec = Math.ceil(hud.playLeftMs / 1000);
  return (
    <div className="math">
      <div className="math__status glass">
        <span className="math__dots" aria-hidden="true">
          {Array.from({ length: hud.qTotal }, (_, i) => (
            <i key={i} className={i < hud.qi ? 'is-done' : i === hud.qi && hud.phase === 'play' ? 'is-now' : ''} />
          ))}
        </span>
        <span className="math__label">
          第 {qIndex + 1} / {hud.qTotal} 题
        </span>
        <span className={`math__timer ${sec <= 8 ? 'is-low' : ''}`}>{hud.phase === 'play' ? `${sec}s` : hud.phase === 'reveal' ? '本关结束' : '准备'}</span>
      </div>

      <div className="math__board glass">
        <p className="math__eq">{hud.problem?.text ?? '1 + 1'}</p>
        <span className="math__eq-hint">= ?</span>
      </div>

      <div className="math__opts">
        {hud.problem?.opts.map((v, i) => {
          const isWrong = hud.wrong.includes(i);
          return (
            <button
              key={`${hud.level}-${qIndex}-${i}`}
              type="button"
              className={`math__opt ${isWrong ? 'is-wrong' : ''}`}
              disabled={!hud.canPlay || isWrong}
              onClick={() => engine.answer(i)}
            >
              <em>{LETTERS[i]}</em>
              <strong>{v}</strong>
            </button>
          );
        })}
      </div>

      {hud.flashText ? (
        <div key={hud.flashRev} className={`math__flash ${hud.flashOk ? 'is-ok' : 'is-bad'}`}>
          {hud.flashText}
        </div>
      ) : (
        <p className="math__hint">点出正确答案 · 一次答对 +10 分，答错加时 2 秒后还能继续选</p>
      )}
    </div>
  );
}

export function MathGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  void isHost;
  const engine = useMemo(() => new MathEngine(session.round, session.seed, client, {}), [client, session.round, session.seed]);

  return (
    <RaceView
      engine={engine}
      me={me}
      opp={opp}
      oppOnline={oppOnline}
      rematchPending={rematchPending}
      onExit={onExit}
      onRematch={onRematch}
      variant="math"
      glyph="🧮"
      en="SNOW MATH · 3 LEVELS"
      scoreLabel="关胜"
      formatScore={(h) => ({ me: `${h.myWins}`, opp: `${h.oppWins}` })}
      formatLevelResult={(r: RaceLevelResult) => `${r.myDetail || fmtMs(r.myMs)}|${r.oppDetail || fmtMs(r.oppMs)}`}
      overCopy={(h) => {
        const win = h.result === 'win';
        const draw = h.result === 'draw';
        return {
          badge: win ? '🏆' : draw ? '🤝' : '🧮',
          title: win ? '速算小天才！' : draw ? '算力旗鼓相当！' : '再练一局就是速算王',
          desc: win
            ? `3 关速算你拿下 ${h.myWins} 关，共拿 ${h.myTotalScore} 分，又快又准！`
            : draw
              ? `两边都拿下 ${h.myWins} 关，算得一样快。`
              : `TA 拿下了 ${h.oppWins} 关，下一局先看清运算符号再点～`,
          fun: '小技巧：混合运算先乘除后加减，括号里的先算，别被数字吓到。',
        };
      }}
    >
      {(hud, eng) => <MathBoard hud={hud} engine={eng} />}
    </RaceView>
  );
}

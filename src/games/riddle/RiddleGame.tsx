import { useMemo } from 'react';
import type { GameProps } from '../types';
import { RaceView } from '../race/RaceView';
import type { RaceLevelResult } from '../race/RaceEngine';
import { RiddleEngine, type RiddleHud } from './engine';

function fmtMs(ms: number | null): string {
  return ms === null ? '未完成' : `${(ms / 1000).toFixed(1)}s`;
}

const LETTERS = ['A', 'B', 'C', 'D'];

function RiddleBoard({ hud, engine }: { hud: RiddleHud; engine: RiddleEngine }) {
  const qIndex = Math.min(hud.qi, hud.qTotal - 1);
  const sec = Math.ceil(hud.playLeftMs / 1000);
  const q = hud.question;
  return (
    <div className="riddle">
      <div className="riddle__status glass">
        <span className="riddle__dots" aria-hidden="true">
          {Array.from({ length: hud.qTotal }, (_, i) => (
            <i key={i} className={i < hud.qi ? 'is-done' : i === hud.qi && hud.phase === 'play' ? 'is-now' : ''} />
          ))}
        </span>
        <span className="riddle__label">
          第 {qIndex + 1} / {hud.qTotal} 题
        </span>
        <span className={`riddle__timer ${sec <= 10 ? 'is-low' : ''}`}>{hud.phase === 'play' ? `${sec}s` : hud.phase === 'reveal' ? '本关结束' : '准备'}</span>
      </div>

      <div className={`riddle__lantern glass ${hud.emojiMode ? 'is-emoji' : ''}`}>
        <span className="riddle__string" aria-hidden="true" />
        <p className="riddle__q">{q.prompt}</p>
      </div>

      <div className="riddle__opts">
        {q.opts.map((text, i) => {
          const isWrong = hud.wrong.includes(i);
          return (
            <button
              key={`${hud.level}-${qIndex}-${i}`}
              type="button"
              className={`riddle__opt ${isWrong ? 'is-wrong' : ''}`}
              disabled={!hud.canPlay || isWrong}
              onClick={() => engine.answer(i)}
            >
              <em>{LETTERS[i]}</em>
              <strong>{text}</strong>
            </button>
          );
        })}
      </div>

      {hud.flashText ? (
        <div key={hud.flashRev} className={`riddle__flash ${hud.flashOk ? 'is-ok' : 'is-bad'}`}>
          {hud.flashText}
        </div>
      ) : (
        <p className="riddle__hint">4 选 1 抢答 · 一次答对 +10 分，答错加时 1.5 秒还能再选</p>
      )}
    </div>
  );
}

export function RiddleGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  void isHost;
  const engine = useMemo(() => new RiddleEngine(session.round, session.seed, client, {}), [client, session.round, session.seed]);

  return (
    <RaceView
      engine={engine}
      me={me}
      opp={opp}
      oppOnline={oppOnline}
      rematchPending={rematchPending}
      onExit={onExit}
      onRematch={onRematch}
      variant="riddle"
      glyph="🏮"
      en="SNOW RIDDLES · 3 LEVELS"
      scoreLabel="关胜"
      formatScore={(h) => ({ me: `${h.myWins}`, opp: `${h.oppWins}` })}
      formatLevelResult={(r: RaceLevelResult) => `${r.myDetail || fmtMs(r.myMs)}|${r.oppDetail || fmtMs(r.oppMs)}`}
      overCopy={(h) => {
        const win = h.result === 'win';
        const draw = h.result === 'draw';
        return {
          badge: win ? '🏆' : draw ? '🤝' : '🏮',
          title: win ? '灯谜小状元！' : draw ? '脑洞不相上下！' : '灯谜有点绕，再来一局',
          desc: win
            ? `3 关灯谜你拿下 ${h.myWins} 关，共答对 ${Math.round(h.myTotalScore)} 分，脑回路太快了！`
            : draw
              ? `两边都拿下 ${h.myWins} 关，连脑筋急转弯都难不倒你们。`
              : `TA 拿下了 ${h.oppWins} 关，下一局看字拆字、别想太复杂～`,
          fun: '小提示：字谜先拆偏旁部首，脑筋急转弯往往答案就在字面里。',
        };
      }}
    >
      {(hud, eng) => <RiddleBoard hud={hud} engine={eng} />}
    </RaceView>
  );
}

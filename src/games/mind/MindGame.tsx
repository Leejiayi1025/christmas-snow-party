import { useMemo } from 'react';
import type { GameProps } from '../types';
import { RaceView } from '../race/RaceView';
import type { RaceLevelResult } from '../race/RaceEngine';
import { MindEngine, mindRecallMs, mindShowMs, type MindHud } from './engine';

function fmtMs(ms: number | null): string {
  return ms === null ? '未完成' : `${(ms / 1000).toFixed(1)}s`;
}

function MindBoard({ hud, engine }: { hud: MindHud; engine: MindEngine }) {
  const total = hud.size * hud.size;
  const reveal = hud.showing || hud.phase === 'reveal' || hud.phase === 'over';
  const recallTotal = mindRecallMs(hud.level);
  const showFrac = hud.showing ? hud.showLeftMs / mindShowMs(hud.level) : 0;
  const recallFrac = hud.phase === 'play' && !hud.showing ? hud.recallLeftMs / recallTotal : 0;
  const showSec = Math.ceil(hud.showLeftMs / 1000);
  const recallSec = Math.ceil(hud.recallLeftMs / 1000);

  const status = hud.showing
    ? `👀 记住 ${hud.lit.length} 朵雪花的位置！${showSec}s`
    : hud.phase === 'play' && !hud.myLevelDone
      ? `❄ 点出全部雪花：${hud.picked.length} / ${hud.lit.length}`
      : hud.phase === 'play'
        ? '本关完成，等 TA…'
        : hud.phase === 'reveal'
          ? '本关揭晓'
          : '准备开始';

  return (
    <div className="mind">
      <div className="mind__status glass">
        <span className={`mind__tip ${hud.showing ? 'is-show' : ''}`}>{status}</span>
        {hud.phase === 'play' && !hud.showing && (
          <span className={`mind__timer ${recallSec <= 3 ? 'is-low' : ''}`}>{recallSec}s</span>
        )}
      </div>
      <div className="mind__bar" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(1, hud.showing ? showFrac : recallFrac)) * 100}%` }} />
      </div>

      <div
        className={`mind__grid ${hud.showing ? 'is-show' : ''}`}
        style={{ gridTemplateColumns: `repeat(${hud.size}, 1fr)` }}
        role="group"
        aria-label={`${hud.size}×${hud.size} 雪花矩阵`}
      >
        {Array.from({ length: total }, (_, i) => {
          const isLit = hud.lit.includes(i);
          const isPicked = hud.picked.includes(i);
          const litNow = (reveal && isLit) || (hud.showing && isLit);
          const cls = ['mind__cell', litNow ? 'is-lit' : '', isPicked && !hud.showing ? 'is-picked' : '', reveal && isLit && !hud.showing ? 'is-answer' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={`${hud.level}-${i}`}
              type="button"
              className={cls}
              disabled={!hud.canPlay}
              onClick={() => engine.pick(i)}
              aria-label={`格子 ${i + 1}${isPicked ? ' 已找到' : ''}`}
            >
              <span aria-hidden="true">{litNow || isPicked ? '❄' : ''}</span>
            </button>
          );
        })}
      </div>

      <div className="mind__foot">
        {hud.wrongCount > 0 ? (
          <span className="mind__penalty" key={hud.wrongRev}>
            点错 {hud.wrongCount} 次 · 加时 {(hud.wrongCount * 1.5).toFixed(1)}s
          </span>
        ) : (
          <span className="mind__hint">看清雪花的位置，熄灭后全部点出来 · 点错 +1.5 秒</span>
        )}
      </div>
    </div>
  );
}

export function MindGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  void isHost;
  const engine = useMemo(() => new MindEngine(session.round, session.seed, client, {}), [client, session.round, session.seed]);

  return (
    <RaceView
      engine={engine}
      me={me}
      opp={opp}
      oppOnline={oppOnline}
      rematchPending={rematchPending}
      onExit={onExit}
      onRematch={onRematch}
      variant="mind"
      glyph="🔮"
      en="SNOW GRID MEMORY · 5 LEVELS"
      scoreLabel="关胜"
      formatScore={(h) => ({ me: `${h.myWins}`, opp: `${h.oppWins}` })}
      formatLevelResult={(r: RaceLevelResult) => `${r.myDetail || fmtMs(r.myMs)}|${r.oppDetail || fmtMs(r.oppMs)}`}
      overCopy={(h) => {
        const win = h.result === 'win';
        const draw = h.result === 'draw';
        return {
          badge: win ? '🏆' : draw ? '🤝' : '🔮',
          title: win ? '最强大脑就是你！' : draw ? '记忆力不相上下！' : '差一点就全记住了',
          desc: win
            ? `5 关雪花矩阵你拿下 ${h.myWins} 关，总分 ${h.myTotalScore} 分，这记忆力太稳了！`
            : draw
              ? `两边都拿下 ${h.myWins} 关，连雪花都难不倒你们。`
              : `TA 拿下了 ${h.oppWins} 关，下一局把雪花位置编成小故事记得更牢～`,
          fun: '小技巧：把亮起的雪花连成一条线或者一个形状，比一个个记容易多啦。',
        };
      }}
    >
      {(hud, eng) => <MindBoard hud={hud} engine={eng} />}
    </RaceView>
  );
}

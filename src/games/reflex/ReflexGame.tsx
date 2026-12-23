import { useEffect, useMemo, useState } from 'react';
import type { GameProps } from '../types';
import { RaceView } from '../race/RaceView';
import type { RaceLevelResult } from '../race/RaceEngine';
import { ReflexEngine, type ReflexHud } from './engine';

function fmtMs(ms: number | null): string {
  return ms === null ? '未完成' : `${(ms / 1000).toFixed(2)}s`;
}

function ReflexBoard({ hud, engine }: { hud: ReflexHud; engine: ReflexEngine }) {
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    setPressed(false);
  }, [hud.level, hud.phase]);

  const play = hud.phase === 'play' && !hud.myLevelDone;
  const go = play && hud.go;
  const falseStart = hud.myLevelDone && hud.myFinDetail === '抢跑';
  const done = hud.myLevelDone;

  const onTap = (e: React.PointerEvent) => {
    e.preventDefault();
    if (!play) return;
    setPressed(true);
    engine.tap();
  };

  const cls = ['reflex__pad', go ? 'is-go' : play ? 'is-wait' : done && !falseStart ? 'is-done' : '', falseStart ? 'is-false' : '', pressed ? 'is-pressed' : '']
    .filter(Boolean)
    .join(' ');

  const big = done ? (hud.myFinDetail === '抢跑' ? '抢跑啦！' : hud.myFinDetail || '已抢点') : go ? '点！！' : play ? '等极光变绿…' : hud.phase === 'reveal' ? '本回合结束' : '准备好手指';

  const sub = done
    ? falseStart
      ? '本轮抢跑判负，得 0 分'
      : hud.oppLevelDone
        ? '双方都抢点了，揭晓中…'
        : '你已抢点，等 TA…'
    : go
      ? '就是现在！最快反应赢下这一回合'
      : play
        ? '先别点！变绿再点，提前点算抢跑'
        : hud.phase === 'reveal'
          ? '下一回合马上开始…'
          : '5 回合反应对决 · 抢跑判负';

  return (
    <div className="reflex">
      <button type="button" className={cls} onPointerDown={onTap} disabled={!play} aria-label="极光反应按钮">
        <span className="reflex__ring" aria-hidden="true" />
        <span className="reflex__big">{big}</span>
        <span className="reflex__sub">{sub}</span>
        {go && <span className="reflex__spark" aria-hidden="true">⚡</span>}
      </button>
      <div className="reflex__foot glass">
        <span>
          <i className="reflex__dot is-purple" /> 等待
          <i className="reflex__dot is-green" /> 变绿立刻点
        </span>
        <span>
          本回合：
          {hud.oppLevelDone ? (hud.oppFinDetail ? `TA ${hud.oppFinDetail}` : 'TA 已抢点') : 'TA 还在等'}
        </span>
      </div>
    </div>
  );
}

export function ReflexGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  void isHost;
  const engine = useMemo(() => new ReflexEngine(session.round, session.seed, client, {}), [client, session.round, session.seed]);

  return (
    <RaceView
      engine={engine}
      me={me}
      opp={opp}
      oppOnline={oppOnline}
      rematchPending={rematchPending}
      onExit={onExit}
      onRematch={onRematch}
      variant="reflex"
      glyph="⚡"
      en="AURORA REFLEX · 5 ROUNDS"
      scoreLabel="回合"
      formatScore={(h) => ({ me: `${h.myWins}`, opp: `${h.oppWins}` })}
      formatLevelResult={(r: RaceLevelResult) => `${r.myDetail || fmtMs(r.myMs)}|${r.oppDetail || fmtMs(r.oppMs)}`}
      overCopy={(h) => {
        const win = h.result === 'win';
        const draw = h.result === 'draw';
        return {
          badge: win ? '🏆' : draw ? '🤝' : '⚡',
          title: win ? '闪电反应王！' : draw ? '手速不相上下！' : '慢了一点点',
          desc: win
            ? `5 回合你抢下 ${h.myWins} 回合，眼睛比极光还快！`
            : draw
              ? `两边都抢下 ${h.myWins} 回合，连反应速度都一样默契。`
              : `TA 抢下了 ${h.oppWins} 回合，下一局盯紧极光，别抢跑也别犹豫～`,
          fun: '小技巧：等待时深呼吸，手指悬在按钮上方，别提前按下去。',
        };
      }}
    >
      {(hud, eng) => <ReflexBoard hud={hud} engine={eng} />}
    </RaceView>
  );
}

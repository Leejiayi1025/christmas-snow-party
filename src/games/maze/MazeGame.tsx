import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../../ui/Avatar';
import type { GameProps } from '../types';
import { RaceView } from '../race/RaceView';
import type { RaceLevelResult } from '../race/RaceEngine';
import { MazeEngine, type MazeHud } from './engine';

function fmtMs(ms: number | null): string {
  return ms === null ? '未完成' : `${(ms / 1000).toFixed(1)}s`;
}

function MazeBoard({ hud, engine, me }: { hud: MazeHud; engine: MazeEngine; me: GameProps['me'] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(300);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const r = wrap.getBoundingClientRect();
      setSize(Math.max(180, Math.floor(Math.min(r.width, r.height))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { cols, rows, right, down, player, exit, stars } = hud;
    if (!right.length || !down.length || !right[0] || !down[0]) return;
    const cell = size / Math.max(cols, rows);
    const ox = (size - cell * cols) / 2;
    const oy = (size - cell * rows) / 2;

    // board backdrop
    const bg = ctx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, 'rgba(30, 64, 128, 0.72)');
    bg.addColorStop(1, 'rgba(8, 20, 44, 0.86)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, 18);
    ctx.fill();

    // soft snow dots
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 26; i += 1) {
      const x = ((i * 97) % 100) / 100 * size;
      const y = ((i * 53) % 100) / 100 * size;
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + (i % 3) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // exit glow
    const ex = ox + (exit.c + 0.5) * cell;
    const ey = oy + (exit.r + 0.5) * cell;
    const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, cell * 1.15);
    glow.addColorStop(0, 'rgba(255, 211, 107, 0.55)');
    glow.addColorStop(1, 'rgba(255, 211, 107, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(ex - cell * 1.2, ey - cell * 1.2, cell * 2.4, cell * 2.4);
    ctx.font = `${Math.floor(cell * 0.62)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎁', ex, ey + 1);

    // stars
    for (const s of stars) {
      if (s.got) continue;
      const sx = ox + (s.c + 0.5) * cell;
      const sy = oy + (s.r + 0.5) * cell;
      ctx.font = `${Math.floor(cell * 0.5)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.fillStyle = '#ffe08a';
      ctx.fillText('❄', sx, sy + 1);
    }

    // walls
    ctx.strokeStyle = '#eaf4ff';
    ctx.lineWidth = Math.max(3, cell * 0.1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.roundRect(ox, oy, cell * cols, cell * rows, 10);
    ctx.stroke();
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (c < cols - 1 && right[r][c]) {
          ctx.beginPath();
          ctx.moveTo(ox + (c + 1) * cell, oy + r * cell + cell * 0.08);
          ctx.lineTo(ox + (c + 1) * cell, oy + (r + 1) * cell - cell * 0.08);
          ctx.stroke();
        }
        if (r < rows - 1 && down[r][c]) {
          ctx.beginPath();
          ctx.moveTo(ox + c * cell + cell * 0.08, oy + (r + 1) * cell);
          ctx.lineTo(ox + (c + 1) * cell - cell * 0.08, oy + (r + 1) * cell);
          ctx.stroke();
        }
      }
    }

    // player token
    const px = ox + (player.c + 0.5) * cell;
    const py = oy + (player.r + 0.5) * cell;
    const pg = ctx.createRadialGradient(px, py, 1, px, py, cell * 0.72);
    pg.addColorStop(0, 'rgba(111, 240, 189, 0.6)');
    pg.addColorStop(1, 'rgba(111, 240, 189, 0)');
    ctx.fillStyle = pg;
    ctx.fillRect(px - cell * 0.8, py - cell * 0.8, cell * 1.6, cell * 1.6);
    ctx.beginPath();
    ctx.arc(px, py, cell * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6ea';
    ctx.fill();
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.strokeStyle = '#27d18b';
    ctx.stroke();
    const av = me.avatar || '🧑‍🎄';
    if (av.startsWith('/') || av.startsWith('http')) {
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, cell * 0.3, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, px - cell * 0.3, py - cell * 0.3, cell * 0.6, cell * 0.6);
        ctx.restore();
      };
      img.src = av;
    } else {
      ctx.font = `${Math.floor(cell * 0.44)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.fillText(av, px, py + 1);
    }
  }, [hud.gridRev, hud.player.r, hud.player.c, hud.starsGot, hud.phase, hud.cols, hud.rows, size, me.avatar]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        KeyW: [-1, 0],
        ArrowDown: [1, 0],
        KeyS: [1, 0],
        ArrowLeft: [0, -1],
        KeyA: [0, -1],
        ArrowRight: [0, 1],
        KeyD: [0, 1],
      };
      const dir = map[e.code];
      if (!dir) return;
      e.preventDefault();
      engine.move(dir[0], dir[1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine]);

  const onDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) engine.move(0, dx > 0 ? 1 : -1);
    else engine.move(dy > 0 ? 1 : -1, 0);
  };

  const frac = hud.phase === 'play' ? hud.playLeftMs / (32000 + hud.level * 5000) : 0;
  const sec = Math.ceil(hud.playLeftMs / 1000);

  return (
    <div className="maze">
      <div className="maze__status glass">
        <span className="maze__stars">
          ❄ 雪花 <strong>{hud.starsGot}</strong> / {hud.stars.length}
        </span>
        <span className={`maze__timer ${sec <= 8 ? 'is-low' : ''}`}>{hud.phase === 'play' ? `${sec}s` : hud.phase === 'reveal' ? '本关结束' : '准备'}</span>
      </div>
      <div className="maze__bar" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%` }} />
      </div>
      <div
        ref={wrapRef}
        className="maze__board"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        <canvas ref={canvasRef} style={{ width: size, height: size }} aria-label={`${hud.cols}×${hud.rows} 雪夜迷宫`} />
      </div>
      <div className="maze__pad" role="group" aria-label="方向控制">
        <button type="button" className="maze__btn maze__btn--up" onClick={() => engine.move(-1, 0)} disabled={!hud.canPlay} aria-label="向上">
          ▲
        </button>
        <button type="button" className="maze__btn maze__btn--left" onClick={() => engine.move(0, -1)} disabled={!hud.canPlay} aria-label="向左">
          ◀
        </button>
        <span className="maze__pad-core" aria-hidden="true">
          <Avatar value={me.avatar} alt={me.name} fill />
        </span>
        <button type="button" className="maze__btn maze__btn--right" onClick={() => engine.move(0, 1)} disabled={!hud.canPlay} aria-label="向右">
          ▶
        </button>
        <button type="button" className="maze__btn maze__btn--down" onClick={() => engine.move(1, 0)} disabled={!hud.canPlay} aria-label="向下">
          ▼
        </button>
      </div>
      <p className="maze__hint">方向键 / WASD / 滑动 / 点方向键都能走 · 走到 🎁 过关，❄ 雪花每朵 +10 分</p>
    </div>
  );
}

export function MazeGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () => new MazeEngine(session.round, session.seed, client, {}),
    [client, session.round, session.seed],
  );
  void isHost;

  return (
    <RaceView
      engine={engine}
      me={me}
      opp={opp}
      oppOnline={oppOnline}
      rematchPending={rematchPending}
      onExit={onExit}
      onRematch={onRematch}
      variant="maze"
      glyph="🧭"
      en="SNOW MAZE · 6 LEVELS"
      scoreLabel="胜局"
      formatScore={(h) => ({ me: `${h.myWins}`, opp: `${h.oppWins}` })}
      formatLevelResult={(r: RaceLevelResult) => `${r.myDetail || fmtMs(r.myMs)}|${r.oppDetail || fmtMs(r.oppMs)}`}
      overCopy={(h) => {
        const win = h.result === 'win';
        const draw = h.result === 'draw';
        return {
          badge: win ? '🏆' : draw ? '🤝' : '🧭',
          title: win ? '迷宫王者！' : draw ? '旗鼓相当！' : '差一点点就走出去了',
          desc: win
            ? `6 关迷宫你拿下了 ${h.myWins} 关，雪花也收了 ${h.myTotalScore / 10} 朵，方向感绝了！`
            : draw
              ? `两边都拿下 ${h.myWins} 关，连迷宫都难不倒你们。`
              : `TA 拿下了 ${h.oppWins} 关，下一局记得先看准路线再走～`,
          fun: '小提示：先找离出口最近的路，顺路的雪花再绕去拿，分高又省时。',
        };
      }}
    >
      {(hud, eng) => <MazeBoard hud={hud} engine={eng} me={me} />}
    </RaceView>
  );
}

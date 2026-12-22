import { GAMES, GAME_MAP, type GameId } from '../data/content';
import type { ConnState, PlayerInfo, TransportKind } from '../net/room';
import type { Profile } from '../lib/storage';
import { Avatar } from './Avatar';
import { GameIcon } from './GameIcon';
import { BackIcon, CheckIcon, CopyIcon, CrownIcon, HeartIcon, QrIcon, SoundOffIcon, SoundOnIcon, SparkIcon } from './icons';
import { copyText } from './InfoSheets';

interface RoomScreenProps {
  room: { code: string; isHost: boolean; game: GameId | null };
  me: Profile;
  peer: { player: PlayerInfo | null; online: boolean };
  conn: { state: ConnState; transport: TransportKind };
  onSelectGame: (game: GameId) => void;
  onStart: () => void;
  onLeave: () => void;
  onEditProfile: () => void;
  onToggleSound: () => void;
  onShowQr: () => void;
  onToast: (text: string) => void;
}

export function RoomScreen({ room, me, peer, conn, onSelectGame, onStart, onLeave, onEditProfile, onToggleSound, onShowQr, onToast }: RoomScreenProps) {
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
  const peerReady = Boolean(peer.player && peer.online);
  const selectedMeta = room.game ? GAME_MAP[room.game] : null;

  const copy = async (text: string, okMsg: string) => {
    const ok = await copyText(text);
    onToast(ok ? okMsg : '复制失败了，手动长按选中复制吧');
  };

  let hostLabel = '开始游戏';
  let hostDisabled = false;
  if (!peer.player) {
    hostLabel = '等待 TA 加入…';
    hostDisabled = true;
  } else if (!peer.online) {
    hostLabel = 'TA 掉线了，等待重连…';
    hostDisabled = true;
  } else if (!room.game) {
    hostLabel = '先选一个小游戏';
    hostDisabled = true;
  } else {
    hostLabel = `开始 · ${selectedMeta?.name}`;
  }

  return (
    <div className="room">
      <header className="room__top">
        <button type="button" className="icon-btn" onClick={onLeave} aria-label="离开房间">
          <BackIcon size={20} />
        </button>
        <div className="room__title">
          <strong>游戏房间</strong>
          <span className={`signal signal--${peerReady ? 'ok' : 'wait'}`}>
            <i aria-hidden="true" />
            {conn.state === 'connected' ? (peerReady ? (conn.transport === 'direct' ? '直连 · 超快' : '联机中') : '等待 TA 加入') : '连接中…'}
          </span>
        </div>
        <div className="room__top-actions">
          <button type="button" className="icon-btn" onClick={onToggleSound} aria-label={me.soundOn ? '关闭声音' : '打开声音'}>
            {me.soundOn ? <SoundOnIcon size={18} /> : <SoundOffIcon size={18} />}
          </button>
          <button type="button" className="profile-chip profile-chip--compact" onClick={onEditProfile} aria-label="我的账号">
            <span className="profile-chip__avatar">
              <Avatar value={me.avatar} alt={`${me.name} 的猫咪头像`} fill />
            </span>
          </button>
        </div>
      </header>

      <div className="room__scroll">
        <section className="room-code glass">
          <div className="room-code__label">
            <span>房间码</span>
            <small>ROOM CODE</small>
          </div>
          <div className="room-code__digits" aria-label={`房间码 ${room.code}`}>
            {room.code.split('').map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </div>
          <div className="room-code__actions">
            <button type="button" className="mini-btn" onClick={() => void copy(room.code, '房间码已复制')}>
              <CopyIcon size={15} /> 复制房间码
            </button>
            <button type="button" className="mini-btn" onClick={() => void copy(shareUrl, '房间链接已复制，发给 TA 吧')}>
              <SparkIcon size={15} /> 复制链接
            </button>
            <button type="button" className="mini-btn" onClick={onShowQr}>
              <QrIcon size={15} /> 二维码
            </button>
          </div>
        </section>

        <section className="players">
          <div className="player-card player-card--me glass">
            <span className="player-card__avatar">
              <Avatar value={me.avatar} alt={`${me.name} 的猫咪头像`} fill />
            </span>
            <div className="player-card__info">
              <strong>{me.name}</strong>
              <small>
                <CrownIcon size={12} /> {room.isHost ? '房主 · 你' : '你'}
              </small>
            </div>
          </div>
          <div className="players__heart" aria-hidden="true">
            <HeartIcon size={18} />
          </div>
          <div className={`player-card glass ${peerReady ? 'is-ready' : 'is-waiting'} ${peer.player && !peer.online ? 'is-offline' : ''}`}>
            {peer.player ? (
              <>
                <span className="player-card__avatar player-card__avatar--peer">
                  <Avatar value={peer.player.avatar} alt={`${peer.player.name} 的猫咪头像`} fill />
                </span>
                <div className="player-card__info">
                  <strong>{peer.player.name}</strong>
                  <small>{peer.online ? `已加入 · ${room.isHost ? '客人' : '房主'}` : '掉线了，等待重连…'}</small>
                </div>
              </>
            ) : (
              <>
                <span className="player-card__avatar player-card__avatar--empty">
                  <span className="dots">
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
                <div className="player-card__info">
                  <strong>等待 TA 加入…</strong>
                  <small>把上面的房间码或链接发给 TA</small>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="room-games" aria-label="选择小游戏">
          <div className="section-label">
            <span>选一个一起玩</span>
            <small>{room.isHost ? '房主来选' : '由房主来选'} · 共 {GAMES.length} 款</small>
          </div>
          <div className="room-games__grid">
            {GAMES.map((game) => {
              const active = room.game === game.id;
              return (
                <button
                  key={game.id}
                  type="button"
                  className={`game-card glass ${active ? 'is-active' : ''}`}
                  style={{ ['--card-glow' as string]: game.glow }}
                  onClick={() => {
                    if (room.isHost) onSelectGame(game.id);
                    else onToast('让房主来选游戏吧，你可以先看看玩法～');
                  }}
                >
                  <span className="game-card__top">
                    <span className="game-card__icon" style={{ background: game.gradient }}>
                      <GameIcon icon={game.icon} size={38} />
                    </span>
                    <span className="game-card__check" aria-hidden="true">
                      {active ? <CheckIcon size={14} /> : null}
                    </span>
                  </span>
                  <span className="game-card__title">
                    <strong>{game.name}</strong>
                    <em>{game.tag}</em>
                  </span>
                  <span className="game-card__en">{game.en}</span>
                  <span className="game-card__desc">{game.desc}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="room__foot">
        {room.isHost ? (
          <button type="button" className="btn3d btn3d--lg btn3d--block" onClick={onStart} disabled={hostDisabled}>
            {hostDisabled && peer.player && peer.online === false ? null : <SparkIcon size={18} />}
            {hostLabel}
          </button>
        ) : (
          <div className="room-wait glass">
            <span className="dots dots--gold">
              <i />
              <i />
              <i />
            </span>
            <span>{selectedMeta ? `房主选了「${selectedMeta.name}」，等房主点开始…` : '等房主选一个游戏…'}</span>
          </div>
        )}
      </footer>
    </div>
  );
}

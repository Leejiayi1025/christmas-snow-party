import { GAMES, GAME_MAP, type GameId } from '../data/content';
import type { ConnState, PlayerInfo, TransportKind } from '../net/room';
import type { Profile } from '../lib/storage';
import { BackIcon, CheckIcon, CopyIcon, CrownIcon, HeartIcon, QrIcon, SoundOffIcon, SoundOnIcon, SparkIcon } from './icons';
import { copyText } from './InfoSheets';

export function GameIcon({ icon, size = 56 }: { icon: 'snowball' | 'sled' | 'quiz'; size?: number }) {
  if (icon === 'snowball') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="34" cy="36" r="19" fill="#f4f9ff" />
        <circle cx="34" cy="36" r="19" fill="none" stroke="#bfe0ff" strokeWidth="2" />
        <circle cx="27" cy="30" r="5" fill="#ffffff" opacity="0.9" />
        <circle cx="20" cy="43" r="2.4" fill="#d6e8ff" />
        <circle cx="44" cy="45" r="2.8" fill="#d6e8ff" />
        <path d="M6 24h12M4 32h9M8 40h8" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" opacity="0.85" />
        <path d="M50 9c.7 3.1 1.6 4 4.7 4.7-3.1.7-4 1.6-4.7 4.7-.7-3.1-1.6-4-4.7-4.7 3.1-.7 4-1.6 4.7-4.7z" fill="#ffe08a" />
        <path d="M12 10c.5 2.2 1.1 2.8 3.3 3.3-2.2.5-2.8 1.1-3.3 3.3-.5-2.2-1.1-2.8-3.3-3.3 2.2-.5 2.8-1.1 3.3-3.3z" fill="#ffffff" opacity="0.8" />
      </svg>
    );
  }
  if (icon === 'sled') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M10 42c8 4 26 4 40-4" stroke="#fff2d0" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity="0.65" />
        <path d="M8 48c10 5 30 5 48-5" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity="0.4" />
        <path d="M16 22h28l-4 16H20z" fill="#ffe08a" />
        <path d="M16 22h28l-1.2 4.5H17.2z" fill="#ff7a70" />
        <path d="M13 42c0 4 3 7 8 7h24" stroke="#ffd36b" strokeWidth="3.6" strokeLinecap="round" fill="none" />
        <path d="M45 42v7" stroke="#ffd36b" strokeWidth="3.6" strokeLinecap="round" />
        <rect x="23" y="11" width="14" height="11" rx="4" fill="#e8453c" />
        <circle cx="30" cy="9" r="5" fill="#ffdcc6" />
        <path d="M25 7c1-4 9-4 10 0z" fill="#ffffff" />
        <circle cx="30" cy="3.4" r="2.4" fill="#ffffff" />
        <path d="M50 14c.5 2.3 1.2 3 3.5 3.5-2.3.5-3 1.2-3.5 3.5-.5-2.3-1.2-3-3.5-3.5 2.3-.5 3-1.2 3.5-3.5z" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 52C18 43 10 36 10 26.5 10 19.6 15.4 15 21.6 15c4.2 0 8 2.2 10.4 5.8C34.4 17.2 38.2 15 42.4 15 48.6 15 54 19.6 54 26.5 54 36 46 43 32 52z" fill="#fff6ea" />
      <path d="M32 52C18 43 10 36 10 26.5 10 19.6 15.4 15 21.6 15c4.2 0 8 2.2 10.4 5.8V52z" fill="#ff7a70" />
      <circle cx="21" cy="29" r="3" fill="#081428" />
      <circle cx="43" cy="29" r="3" fill="#081428" />
      <circle cx="22" cy="28" r="1" fill="#ffffff" />
      <circle cx="44" cy="28" r="1" fill="#ffffff" />
      <path d="M27.5 37c2.6 3 6.4 3 9 0" stroke="#081428" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M52 10c.6 2.7 1.4 3.5 4.1 4.1-2.7.6-3.5 1.4-4.1 4.1-.6-2.7-1.4-3.5-4.1-4.1 2.7-.6 3.5-1.4 4.1-4.1z" fill="#ffe08a" />
    </svg>
  );
}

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
          <button type="button" className="profile-chip profile-chip--compact" onClick={onEditProfile} aria-label="修改昵称和头像">
            <span className="profile-chip__avatar">{me.avatar}</span>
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
            <span className="player-card__avatar">{me.avatar}</span>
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
                <span className="player-card__avatar">{peer.player.avatar}</span>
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
            <small>{room.isHost ? '房主来选' : '由房主来选'}</small>
          </div>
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
                <span className="game-card__icon" style={{ background: game.gradient }}>
                  <GameIcon icon={game.icon} size={52} />
                </span>
                <span className="game-card__body">
                  <span className="game-card__title">
                    <strong>{game.name}</strong>
                    <em>{game.tag}</em>
                  </span>
                  <span className="game-card__en">{game.en}</span>
                  <span className="game-card__desc">{game.desc}</span>
                </span>
                <span className="game-card__check" aria-hidden="true">
                  {active ? <CheckIcon size={16} /> : null}
                </span>
              </button>
            );
          })}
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

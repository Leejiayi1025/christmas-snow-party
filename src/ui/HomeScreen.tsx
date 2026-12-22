import { GAMES } from '../data/content';
import type { Profile } from '../lib/storage';
import { PlayIcon, SoundOffIcon, SoundOnIcon, SparkIcon, UsersIcon } from './icons';

interface HomeScreenProps {
  profile: Profile;
  creating: boolean;
  error: string;
  onCreate: () => void;
  onJoinClick: () => void;
  onEditProfile: () => void;
  onToggleSound: () => void;
  onHowTo: () => void;
}

export function HomeScreen({ profile, creating, error, onCreate, onJoinClick, onEditProfile, onToggleSound, onHowTo }: HomeScreenProps) {
  return (
    <div className="home">
      <header className="home__top">
        <div className="brand">
          <span className="brand__snow" aria-hidden="true">
            ❄
          </span>
          <div className="brand__text">
            <strong>圣诞雪夜派对</strong>
            <small>SNOWY CHRISTMAS PARTY</small>
          </div>
        </div>
        <div className="home__top-actions">
          <button type="button" className="icon-btn" onClick={onToggleSound} aria-label={profile.soundOn ? '关闭声音' : '打开声音'}>
            {profile.soundOn ? <SoundOnIcon size={19} /> : <SoundOffIcon size={19} />}
          </button>
          <button type="button" className="profile-chip" onClick={onEditProfile} aria-label="修改昵称和头像">
            <span className="profile-chip__avatar">{profile.avatar}</span>
            <span className="profile-chip__name">{profile.name}</span>
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="hero__ribbon">
          <span>✦</span> 2P ONLINE · 双人联机小游戏 <span>✦</span>
        </div>
        <h1 className="hero__title" aria-label="圣诞雪夜派对">
          <span className="hero__word">圣诞</span>
          <span className="hero__word hero__word--gold">雪夜</span>
          <span className="hero__word">派对</span>
        </h1>
        <p className="hero__sub">两个人的圣诞夜，来一场雪地里的对决与默契</p>
      </section>

      <section className="home__panel glass">
        <div className="home__games" aria-label="包含三个双人小游戏">
          {GAMES.map((game) => (
            <div className="home__game-chip" key={game.id}>
              <span className={`game-badge game-badge--${game.icon}`} aria-hidden="true">
                {game.icon === 'snowball' ? '❄' : game.icon === 'sled' ? '🛷' : '💞'}
              </span>
              <span>
                <strong>{game.name}</strong>
                <small>{game.tag}</small>
              </span>
            </div>
          ))}
        </div>

        <button type="button" className="btn3d btn3d--lg btn3d--block home__cta" onClick={onCreate} disabled={creating}>
          {creating ? (
            <>
              <span className="spinner" aria-hidden="true" /> 正在打开房间…
            </>
          ) : (
            <>
              <UsersIcon size={22} /> 创建房间
            </>
          )}
        </button>
        <button type="button" className="btn3d btn3d--ghost btn3d--block" onClick={onJoinClick} disabled={creating}>
          <PlayIcon size={18} /> 输入房间码加入
        </button>

        {error && <p className="home__error">{error}</p>}

        <p className="home__hint">
          <SparkIcon size={13} /> 创建房间 → 把房间码发给 TA → 到齐就开局
        </p>
        <div className="home__links">
          <button type="button" onClick={onHowTo}>
            怎么玩？
          </button>
          <i>·</i>
          <button type="button" onClick={onEditProfile}>
            换个昵称
          </button>
        </div>
      </section>
    </div>
  );
}

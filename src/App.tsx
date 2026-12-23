import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { audio, DEFAULT_CAROL_ID, getCarol } from './lib/audio';
import { getTrackBlob, loadMusicPrefs } from './lib/musicLibrary';
import { ConfettiLayer } from './lib/confetti';
import { randomSeed } from './lib/prng';
import { clearGuestProfile, createGuestProfile, loadGuestProfile, loadProfile, saveProfile, type Profile } from './lib/storage';
import { accountProfile, loadSession, logoutAccount } from './lib/auth';
import { ACCOUNTS, type AccountId } from './data/accounts';
import { RoomClient, normalizeCode, type ConnState, type TransportKind } from './net/room';
import type { GameId } from './data/content';
// 3D 场景、14 款游戏、二维码 / 玩法 / 音乐盒都按需加载，首屏只下载登录和首页需要的代码
const LobbyScene = lazy(() => import('./three/LobbyScene').then((m) => ({ default: m.LobbyScene })));
const GameScreen = lazy(() => import('./ui/GameScreen').then((m) => ({ default: m.GameScreen })));
const QrSheet = lazy(() => import('./ui/InfoSheets').then((m) => ({ default: m.QrSheet })));
const HowToSheet = lazy(() => import('./ui/InfoSheets').then((m) => ({ default: m.HowToSheet })));
const MusicSheet = lazy(() => import('./ui/MusicSheet').then((m) => ({ default: m.MusicSheet })));
import { AuthScreen } from './ui/AuthScreen';
import { SceneBoundary, supportsWebGL } from './ui/SceneBoundary';
import { HomeScreen } from './ui/HomeScreen';
import { RoomScreen } from './ui/RoomScreen';
import { JoinSheet, type JoinStatus } from './ui/JoinSheet';
import { AccountSheet } from './ui/AccountSheet';
import { Toast } from './ui/Sheet';
import type { GameSession } from './games/types';

type Screen = 'home' | 'room' | 'game';

interface RoomState {
  code: string;
  isHost: boolean;
  game: GameId | null;
}

export default function App() {
  const [account, setAccount] = useState<AccountId | null>(() => loadSession());
  const [guest, setGuest] = useState<boolean>(() => !loadSession() && Boolean(loadGuestProfile()));
  const [profile, setProfile] = useState<Profile>(() => {
    const saved = loadProfile();
    const current = loadSession();
    if (current) return accountProfile(current, saved.soundOn);
    const guestProfile = loadGuestProfile();
    if (guestProfile) return { ...guestProfile, soundOn: saved.soundOn };
    return { id: '', name: '', avatar: '', soundOn: saved.soundOn };
  });
  const signedIn = Boolean(account || guest);
  // 没有 WebGL2 的手机/浏览器也能正常登录、看首页和房间，只是不渲染 3D 背景，进游戏时给出中文提示
  const [webglOk] = useState(() => supportsWebGL());
  const [screen, setScreen] = useState<Screen>('home');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [peer, setPeer] = useState<{ player: { id: string; name: string; avatar: string } | null; online: boolean }>({ player: null, online: false });
  const [conn, setConn] = useState<{ state: ConnState; transport: TransportKind }>({ state: 'idle', transport: 'relay' });
  const [session, setSession] = useState<GameSession | null>(null);
  const [rematchPending, setRematchPending] = useState(false);
  const [cheerAt, setCheerAt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [homeError, setHomeError] = useState('');

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinStatus, setJoinStatus] = useState<JoinStatus>('idle');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

  const clientRef = useRef<RoomClient | null>(null);
  const roomRef = useRef<RoomState | null>(room);
  const sessionRef = useRef<GameSession | null>(session);
  const peerRef = useRef(peer);
  const hostGoneTimer = useRef(0);
  const peerOffToastTimer = useRef(0);
  const hadPeerRef = useRef(false);
  const roundRef = useRef(0);
  const toastTimer = useRef(0);
  const toastSeq = useRef(0);
  const soundRef = useRef(profile.soundOn);
  roomRef.current = room;
  sessionRef.current = session;
  peerRef.current = peer;
  soundRef.current = profile.soundOn;
  const joiningRef = useRef(false);
  joiningRef.current = joining;
  const trialRef = useRef(false);

  const showToast = useCallback((text: string) => {
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToast({ id, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      if (toastSeq.current === id) setToast(null);
    }, 2600);
  }, []);

  const resetToHome = useCallback(() => {
    clientRef.current?.leave();
    clientRef.current = null;
    window.clearTimeout(hostGoneTimer.current);
    window.clearTimeout(peerOffToastTimer.current);
    hadPeerRef.current = false;
    roundRef.current = 0;
    setRoom(null);
    setSession(null);
    setPeer({ player: null, online: false });
    setConn({ state: 'idle', transport: 'relay' });
    setRematchPending(false);
    setJoinOpen(false);
    setJoinStatus('idle');
    setJoining(false);
    setQrOpen(false);
    setCreating(false);
    setScreen('home');
  }, []);

  const enterGuest = useCallback(() => {
    const gp = createGuestProfile(soundRef.current);
    setGuest(true);
    setProfile(gp);
    setHomeError('');
    setScreen('home');
    showToast('游客体验中，随便玩～');
  }, [showToast]);

  // 从海报页 / 游客链接（?trial=1）进来时，自动以游客身份进入，不需要账号
  useEffect(() => {
    if (trialRef.current || signedIn) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('trial')) return;
    trialRef.current = true;
    const roomParam = normalizeCode(params.get('room') ?? '');
    const nextUrl = `${window.location.pathname}${roomParam.length === 4 ? `?room=${roomParam}` : ''}`;
    window.history.replaceState(null, '', nextUrl);
    enterGuest();
  }, [signedIn, enterGuest]);

  const startRoundRef = useRef<(game: GameId) => void>(() => {});

  const attachClient = useCallback(
    (c: RoomClient) => {
      clientRef.current = c;
      c.on('conn', (info) => setConn({ state: info.state, transport: info.transport }));
      c.on('room', ({ game }) => {
        setRoom((r) => (r && r.game !== game ? { ...r, game } : r));
      });
      c.on('peer', (info) => {
        setPeer({ player: info.player, online: info.online });
        const r = roomRef.current;
        if (info.player && info.online) {
          window.clearTimeout(hostGoneTimer.current);
          window.clearTimeout(peerOffToastTimer.current);
          if (!r) {
            // guest just found the host
            hadPeerRef.current = true;
            setRoom({ code: c.code, isHost: false, game: c.game });
            setJoinOpen(false);
            setJoinStatus('idle');
            setJoinError('');
            setJoining(false);
            setScreen('room');
            audio.sfx('join');
            setCheerAt(Date.now());
            showToast(`加入成功！房主是 ${info.player.name}`);
            return;
          }
          if (!hadPeerRef.current || info.joined) {
            hadPeerRef.current = true;
            audio.sfx('join');
            setCheerAt(Date.now());
            showToast(info.joined ? `${info.player.name} 加入房间啦！` : `${info.player.name} 回来啦！`);
          }
        } else if (!info.player) {
          window.clearTimeout(peerOffToastTimer.current);
          if (r && hadPeerRef.current) {
            hadPeerRef.current = false;
            if (!r.isHost) {
              showToast('房主解散房间了');
              resetToHome();
            } else {
              showToast('TA 离开房间了');
              if (sessionRef.current) {
                setSession(null);
                setRematchPending(false);
                setScreen('room');
              }
            }
          }
        } else if (info.player && !info.online && r) {
          // small debounce so a single slow heartbeat or a laggy headless frame never flashes "掉线"
          window.clearTimeout(peerOffToastTimer.current);
          const offlineName = info.player.name;
          peerOffToastTimer.current = window.setTimeout(() => {
            const cur = peerRef.current;
            if (cur.player && !cur.online) {
              showToast(`${offlineName} 掉线了，等待重连…`);
            }
          }, 1400);
          if (!r.isHost) {
            window.clearTimeout(hostGoneTimer.current);
            hostGoneTimer.current = window.setTimeout(() => {
              const rr = roomRef.current;
              if (rr && !rr.isHost && peerRef.current.player && !peerRef.current.online) {
                showToast('和房主断开连接了，重新加入房间试试');
                resetToHome();
              }
            }, 8200);
          }
        }
      });
      c.on('joinTimeout', () => {
        if (!roomRef.current) {
          setJoinStatus('notfound');
          setJoining(false);
        }
      });
      c.on('game', (msg) => {
        if (msg.kind === 'start') {
          const seed = Number(msg.data.seed) >>> 0;
          const round = Number(msg.data.round) || 1;
          if (round > roundRef.current) roundRef.current = round;
          setSession({ game: msg.game, seed, round });
          setRematchPending(false);
          setScreen('game');
          audio.sfx('select');
        } else if (msg.kind === 'exit') {
          if (sessionRef.current) {
            setSession(null);
            setRematchPending(false);
            setScreen('room');
            audio.sfx('back');
          }
        } else if (msg.kind === 'rematch') {
          if (roomRef.current?.isHost) startRoundRef.current(msg.game);
        }
      });
    },
    [resetToHome, showToast],
  );

  /* ── preload the heavy 3D / game chunks in the background after first paint (production only) ── */
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const timer = window.setTimeout(() => {
      void import('./three/LobbyScene');
      void import('./ui/GameScreen');
    }, 1800);
    return () => window.clearTimeout(timer);
  }, []);

  /* ── sound ── */
  useEffect(() => {
    audio.setMuted(!profile.soundOn);
  }, [profile.soundOn]);

  useEffect(() => {
    const unlock = () => {
      audio.setMuted(!soundRef.current);
      audio.unlock();
      audio.playMusic();
    };
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
    };
  }, []);

  /* ── music box: restore the last chosen carol / local track (without autoplay until a gesture) ── */
  useEffect(() => {
    let alive = true;
    const prefs = loadMusicPrefs();
    const carolId = getCarol(prefs.carolId || DEFAULT_CAROL_ID).id;
    if (prefs.source === 'user' && prefs.userTrackId) {
      const trackId = prefs.userTrackId;
      const trackName = prefs.userTrackName || '我的音乐';
      void getTrackBlob(trackId).then((blob) => {
        if (!alive) return;
        if (blob) audio.selectUserTrack({ id: trackId, name: trackName, blob }, false);
        else audio.selectBuiltin(carolId, false);
      });
    } else {
      audio.selectBuiltin(carolId, false);
    }
    return () => {
      alive = false;
    };
  }, []);

  /* ── room actions ── */
  const onCreate = async () => {
    if (creating) return;
    audio.unlock();
    audio.playMusic();
    audio.sfx('tap');
    setCreating(true);
    setHomeError('');
    const c = new RoomClient();
    attachClient(c);
    try {
      const code = await c.create({ id: profile.id, name: profile.name, avatar: profile.avatar });
      hadPeerRef.current = false;
      roundRef.current = 0;
      setRoom({ code, isHost: true, game: null });
      setPeer({ player: null, online: false });
      setConn({ state: 'connected', transport: 'relay' });
      setScreen('room');
      setCreating(false);
      audio.sfx('whoosh');
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      c.leave();
      if (clientRef.current === c) clientRef.current = null;
      setCreating(false);
      setHomeError('联机服务器暂时连不上，检查一下网络再试一次吧。');
    }
  };

  const joinWithCode = useCallback(
    async (rawCode: string) => {
      const code = normalizeCode(rawCode);
      if (code.length !== 4 || joiningRef.current) return;
      audio.unlock();
      audio.playMusic();
      audio.sfx('tap');
      setJoining(true);
      setJoinStatus('joining');
      setJoinError('');
      let c = clientRef.current;
      try {
        if (c && !c.isHost && c.code === code) {
          c.retryJoin();
        } else {
          c?.leave();
          c = new RoomClient();
          attachClient(c);
          await c.join(code, { id: profile.id, name: profile.name, avatar: profile.avatar });
          // if the join already failed fast, the client is closed by now
          if (clientRef.current !== c) return;
        }
        window.history.replaceState(null, '', window.location.pathname);
      } catch {
        if (c && clientRef.current === c) {
          c.leave();
          clientRef.current = null;
        }
        setJoining(false);
        setJoinStatus('error');
        setJoinError('联机服务器暂时连不上，检查一下网络后再试一次。');
      }
    },
    [attachClient, profile.avatar, profile.id, profile.name],
  );

  // open join sheet from an invite link (?room=CODE) and try automatically once signed in
  const autoRef = useRef(false);
  useEffect(() => {
    if (autoRef.current || !signedIn) return;
    autoRef.current = true;
    const param = normalizeCode(new URLSearchParams(window.location.search).get('room') ?? '');
    if (param.length === 4) {
      setJoinCode(param);
      setJoinOpen(true);
      const timer = window.setTimeout(() => void joinWithCode(param), 450);
      return () => window.clearTimeout(timer);
    }
  }, [signedIn, joinWithCode]);

  const startRound = (game: GameId) => {
    const c = clientRef.current;
    const r = roomRef.current;
    if (!c || !r || !r.isHost) return;
    roundRef.current += 1;
    const round = roundRef.current;
    const seed = randomSeed();
    c.sendGame(game, 'start', { seed, round });
    setSession({ game, seed, round });
    setRematchPending(false);
    setScreen('game');
    audio.sfx('select');
  };
  startRoundRef.current = startRound;

  const onSelectGame = (game: GameId) => {
    const c = clientRef.current;
    if (!c || !roomRef.current?.isHost) return;
    audio.sfx('tap');
    c.selectGame(game);
    setRoom((r) => (r ? { ...r, game } : r));
  };

  const onStart = () => {
    const r = roomRef.current;
    const p = peer;
    if (!r?.isHost || !r.game || !p.player || !p.online) return;
    audio.sfx('whoosh');
    startRound(r.game);
  };

  const onRematch = () => {
    const c = clientRef.current;
    const s = sessionRef.current;
    const r = roomRef.current;
    if (!c || !s || !r) return;
    audio.sfx('tap');
    if (r.isHost) {
      startRound(s.game);
    } else {
      c.sendGame(s.game, 'rematch', {});
      setRematchPending(true);
    }
  };

  const onExitGame = () => {
    const c = clientRef.current;
    const s = sessionRef.current;
    if (c && s) c.sendGame(s.game, 'exit', {});
    setSession(null);
    setRematchPending(false);
    setScreen('room');
    audio.sfx('back');
  };

  const onLeaveRoom = () => {
    audio.sfx('back');
    resetToHome();
  };

  const onAuthed = (id: AccountId) => {
    const next = accountProfile(id, profile.soundOn);
    clearGuestProfile();
    setGuest(false);
    setAccount(id);
    setProfile(next);
    saveProfile(next);
    setHomeError('');
    setScreen('home');
    showToast(ACCOUNTS[id].welcome);
  };

  const onLogout = () => {
    audio.sfx('back');
    logoutAccount();
    clearGuestProfile();
    resetToHome();
    autoRef.current = false;
    setProfileOpen(false);
    setMusicOpen(false);
    setGuest(false);
    setProfile((prev) => ({ id: '', name: '', avatar: '', soundOn: prev.soundOn }));
    setAccount(null);
  };

  const onToggleSound = () => {
    const next = { ...profile, soundOn: !profile.soundOn };
    setProfile(next);
    saveProfile(next);
    if (next.soundOn) {
      audio.setMuted(false);
      audio.unlock();
      audio.playMusic();
      audio.sfx('tap');
    }
  };

  const baseHref = `${window.location.origin}${window.location.pathname}`;
  const roomShareUrl = room ? `${baseHref}?room=${room.code}` : '';
  const shareUrl = roomShareUrl || `${baseHref}?trial=1`;
  const posterUrl = new URL('poster.html', baseHref).toString();
  const urlInviteCode = normalizeCode(new URLSearchParams(window.location.search).get('room') ?? '');
  const inviteCode = urlInviteCode.length === 4 ? urlInviteCode : '';

  return (
    <div className="app">
      {screen !== 'game' && (
        <SceneBoundary fallback={<div className="scene-fallback" aria-hidden="true" />}>
          {webglOk ? (
            <Suspense fallback={<div className="scene-fallback" aria-hidden="true" />}>
              <LobbyScene
                mode={signedIn && screen === 'room' ? 'room' : 'home'}
                guestPresent={Boolean(signedIn && peer.player && peer.online)}
                cheerAt={cheerAt}
              />
            </Suspense>
          ) : (
            <div className="scene-fallback" aria-hidden="true" />
          )}
        </SceneBoundary>
      )}

      {!signedIn ? (
        <AuthScreen
          soundOn={profile.soundOn}
          onToggleSound={onToggleSound}
          onAuthed={onAuthed}
          onGuest={enterGuest}
          inviteCode={inviteCode}
        />
      ) : (
        <>
          {screen === 'home' && (
            <HomeScreen
              profile={profile}
              creating={creating}
              error={homeError}
              onCreate={() => void onCreate()}
              onJoinClick={() => {
                audio.sfx('tap');
                setJoinStatus('idle');
                setJoinError('');
                setJoinOpen(true);
              }}
              onEditProfile={() => {
                audio.sfx('tap');
                setProfileOpen(true);
              }}
              onShowQr={() => {
                audio.sfx('tap');
                setQrOpen(true);
              }}
              onToggleSound={onToggleSound}
              onHowTo={() => {
                audio.sfx('tap');
                setHowToOpen(true);
              }}
              onMusic={() => {
                audio.unlock();
                audio.sfx('tap');
                setMusicOpen(true);
              }}
            />
          )}

          {screen === 'room' && room && (
            <RoomScreen
              room={room}
              me={profile}
              peer={peer}
              conn={conn}
              onSelectGame={onSelectGame}
              onStart={onStart}
              onLeave={onLeaveRoom}
              onEditProfile={() => {
                audio.sfx('tap');
                setProfileOpen(true);
              }}
              onToggleSound={onToggleSound}
              onShowQr={() => {
                audio.sfx('tap');
                setQrOpen(true);
              }}
              onToast={showToast}
            />
          )}

          {screen === 'game' && session && clientRef.current && (
            <SceneBoundary
              fallback={
                <div className="game-boot game-boot--error" role="alert">
                  <span className="game-boot__icon" aria-hidden="true">
                    🎄
                  </span>
                  <strong>3D 游戏画面没能加载出来</strong>
                  <p>
                    可能是网络不稳，或当前浏览器 / 设备不支持 3D 画面（WebGL2）。
                    <br />
                    请刷新重试，或换用 Safari / Chrome 打开。
                  </p>
                  <button type="button" className="btn3d btn3d--sm" onClick={onExitGame}>
                    返回房间
                  </button>
                </div>
              }
            >
              {webglOk ? (
                <Suspense
                  fallback={
                    <div className="game-boot" role="status">
                      <span className="spinner" aria-hidden="true" /> 正在进入游戏…
                    </div>
                  }
                >
                  <GameScreen
                    key={session.round}
                    client={clientRef.current}
                    session={session}
                    me={profile}
                    opp={peer.player}
                    oppOnline={peer.online}
                    isHost={room?.isHost ?? false}
                    rematchPending={rematchPending}
                    onExit={onExitGame}
                    onRematch={onRematch}
                  />
                </Suspense>
              ) : (
                <div className="game-boot game-boot--error" role="alert">
                  <span className="game-boot__icon" aria-hidden="true">
                    🎄
                  </span>
                  <strong>当前设备不支持 3D 游戏画面</strong>
                  <p>
                    这台手机的浏览器无法创建 WebGL2 画面，所以 3D 小游戏暂时打不开。
                    <br />
                    请换用系统自带浏览器（iPhone 用 Safari，安卓用 Chrome）再试；登录、首页和房间不受影响。
                  </p>
                  <button type="button" className="btn3d btn3d--sm" onClick={onExitGame}>
                    返回房间
                  </button>
                </div>
              )}
            </SceneBoundary>
          )}

          <JoinSheet
            open={joinOpen}
            code={joinCode}
            status={joinStatus}
            error={joinError}
            onCodeChange={(value) => {
              setJoinCode(normalizeCode(value));
              if (joinStatus !== 'joining') {
                setJoinStatus('idle');
                setJoinError('');
              }
            }}
            onSubmit={() => void joinWithCode(joinCode)}
            onClose={() => {
              if (joining) return;
              setJoinOpen(false);
              setJoinStatus('idle');
              setJoinError('');
              if (!room) window.history.replaceState(null, '', window.location.pathname);
            }}
          />

          <AccountSheet open={profileOpen} profile={profile} guest={guest} onLogout={onLogout} onClose={() => setProfileOpen(false)} />
          <Suspense fallback={null}>
            {qrOpen && (
              <QrSheet
                open
                onClose={() => setQrOpen(false)}
                url={shareUrl}
                code={room?.code ?? ''}
                posterUrl={posterUrl}
                onCopied={(ok) =>
                  showToast(
                    ok
                      ? room
                        ? '房间链接已复制，发给 TA 吧'
                        : '体验链接已复制，发给朋友吧'
                      : '复制失败了，手动长按选中复制吧',
                  )
                }
              />
            )}
            {howToOpen && <HowToSheet open onClose={() => setHowToOpen(false)} />}
            {musicOpen && (
              <MusicSheet
                open
                onClose={() => setMusicOpen(false)}
                soundOn={profile.soundOn}
                onToggleSound={onToggleSound}
                onToast={showToast}
              />
            )}
          </Suspense>
        </>
      )}

      {toast && <Toast text={toast.text} id={toast.id} />}
      <ConfettiLayer />
    </div>
  );
}

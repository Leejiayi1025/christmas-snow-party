import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { audio, CAROLS, getCarol } from '../lib/audio';
import {
  addTrack,
  deleteTrack,
  formatBytes,
  getTrackBlob,
  isSupportedAudioFile,
  listTracks,
  saveMusicPrefs,
  type MusicTrack,
} from '../lib/musicLibrary';
import { Sheet } from './Sheet';
import { SoundOffIcon, SoundOnIcon } from './icons';

interface MusicSheetProps {
  open: boolean;
  onClose: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  onToast: (text: string) => void;
}

function sourceLabel(kind: 'builtin' | 'user', carolId: string, trackName: string): string {
  if (kind === 'user') return trackName || '我的音乐';
  const c = getCarol(carolId);
  return `${c.name}（${c.en}）`;
}

export function MusicSheet({ open, onClose, soundOn, onToggleSound, onToast }: MusicSheetProps) {
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState(() => audio.getSource());
  const fileRef = useRef<HTMLInputElement>(null);
  const aliveRef = useRef(true);

  const activeCarolId = audio.getCurrentCarol().id;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listTracks();
      if (aliveRef.current) setTracks(list);
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setError('');
    setCurrent(audio.getSource());
    void refresh();
  }, [open, refresh]);

  const selectCarol = (id: string) => {
    const carol = getCarol(id);
    setError('');
    audio.unlock();
    audio.selectBuiltin(carol.id, true);
    if (!soundOn) onToggleSound();
    saveMusicPrefs({ source: 'builtin', carolId: carol.id });
    setCurrent(audio.getSource());
    onToast(`已切换背景音乐：${carol.name}`);
  };

  const chooseTrack = async (track: MusicTrack) => {
    setError('');
    const blob = await getTrackBlob(track.id);
    if (!aliveRef.current) return;
    if (!blob) {
      setError('这首歌在本机找不到了，可以删掉后重新导入');
      return;
    }
    audio.unlock();
    audio.selectUserTrack({ id: track.id, name: track.name, blob }, true);
    if (!soundOn) onToggleSound();
    saveMusicPrefs({ source: 'user', carolId: audio.getCurrentCarol().id, userTrackId: track.id, userTrackName: track.name });
    setCurrent(audio.getSource());
    onToast(`正在播放：${track.name}`);
  };

  const onPickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setError('');
    setBusy(true);
    try {
      if (!isSupportedAudioFile(file)) {
        throw new Error('只支持 mp3 / m4a / wav / ogg / flac 等音频文件');
      }
      const track = await addTrack(file);
      const blob = await getTrackBlob(track.id);
      if (!blob) throw new Error('保存后读取失败，请再试一次');
      audio.unlock();
      audio.selectUserTrack({ id: track.id, name: track.name, blob }, true);
      if (!soundOn) onToggleSound();
      saveMusicPrefs({ source: 'user', carolId: audio.getCurrentCarol().id, userTrackId: track.id, userTrackName: track.name });
      await refresh();
      setCurrent(audio.getSource());
      onToast(`已导入并播放：${track.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败，换一首试试');
    } finally {
      setBusy(false);
    }
  };

  const removeTrack = async (track: MusicTrack) => {
    setError('');
    try {
      await deleteTrack(track.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败，请再试一次');
      return;
    }
    const cur = audio.getSource();
    if (cur.kind === 'user' && cur.trackId === track.id) {
      const fallback = getCarol(audio.getCurrentCarol().id);
      audio.selectBuiltin(fallback.id, true);
      saveMusicPrefs({ source: 'builtin', carolId: fallback.id });
      setCurrent(audio.getSource());
    }
    await refresh();
    onToast(`已从本机移除：${track.name}`);
  };

  const usingBuiltin = current.kind === 'builtin';
  const currentLabel =
    current.kind === 'user'
      ? sourceLabel('user', activeCarolId, current.name)
      : sourceLabel('builtin', activeCarolId, '');

  return (
    <Sheet open={open} onClose={onClose} eyebrow="CHRISTMAS JUKEBOX" title="音乐盒" className="music-sheet">
      <div className="music">
        <div className="music__now" data-music-current={usingBuiltin ? `builtin:${activeCarolId}` : `user:${current.kind === 'user' ? current.trackId : ''}`}>
          <div className="music__now-text">
            <small>当前背景音乐</small>
            <strong>{currentLabel}</strong>
          </div>
          <button
            type="button"
            className={`music__sound ${soundOn ? 'is-on' : ''}`}
            onClick={onToggleSound}
            aria-label={soundOn ? '关闭声音' : '打开声音'}
            data-action="music-sound"
          >
            {soundOn ? <SoundOnIcon size={18} /> : <SoundOffIcon size={18} />}
            <span>{soundOn ? '声音开' : '已静音'}</span>
          </button>
        </div>
        {!soundOn && <p className="music__note music__note--warn">现在声音是关着的，点右上角「已静音」或选一首歌就会自动打开。</p>}

        <section className="music__section">
          <h3>
            <span aria-hidden="true">🎄</span> 内置圣诞颂歌
            <small>公版曲目 · 八音盒实时合成</small>
          </h3>
          <div className="music__carols">
            {CAROLS.map((carol) => {
              const active = usingBuiltin && activeCarolId === carol.id;
              return (
                <button
                  key={carol.id}
                  type="button"
                  className={`music-carol ${active ? 'is-active' : ''}`}
                  onClick={() => selectCarol(carol.id)}
                  data-carol={carol.id}
                  aria-pressed={active}
                >
                  <span className="music-carol__icon" aria-hidden="true">
                    {carol.id === 'jingle' ? '🔔' : carol.id === 'silent' ? '🕯️' : carol.id === 'wish' ? '🎶' : '❄️'}
                  </span>
                  <span className="music-carol__text">
                    <strong>{carol.name}</strong>
                    <small>
                      {carol.en} · {carol.desc}
                    </small>
                  </span>
                  <span className="music-carol__pick" aria-hidden="true">
                    {active ? '播放中' : '播放'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="music__section">
          <h3>
            <span aria-hidden="true">🎧</span> 我的音乐
            <small>从本机导入 · 只存在这台设备</small>
          </h3>
          <p className="music__note">
            内置曲库只放公版圣诞颂歌。想听 <b>Last Christmas</b>、周杰伦的<b>《爱情废柴》</b>、陈奕迅的<b>《圣诞结》</b>
            这类版权歌曲，把你自己设备上的音频文件导入进来就好；文件不会上传，只保存在本机浏览器里，清除浏览器数据后需要重新导入。
          </p>
          <input
            ref={fileRef}
            id="music-file"
            data-qa="music-file"
            className="music__file"
            type="file"
            accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.weba,.webm,.mp4"
            onChange={(event) => void onPickFile(event)}
          />
          <button
            type="button"
            className="btn3d btn3d--mint btn3d--block music__import"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            data-action="music-import"
          >
            {busy ? '正在导入…' : '＋ 导入本地音乐'}
          </button>
          <p className="music__note music__formats">支持 mp3 / m4a / aac / wav / ogg / flac，单首不超过 15MB。</p>
          {error && (
            <p className="form-msg form-msg--error music__error" role="alert">
              {error}
            </p>
          )}
          {loading ? (
            <p className="music__empty">正在翻唱片架…</p>
          ) : tracks.length === 0 ? (
            <p className="music__empty">还没有导入歌曲。点上面的按钮，从手机或电脑里选一首歌。</p>
          ) : (
            <ul className="music__tracks">
              {tracks.map((track) => {
                const active = current.kind === 'user' && current.trackId === track.id;
                return (
                  <li key={track.id} className={`music-track ${active ? 'is-active' : ''}`}>
                    <button
                      type="button"
                      className="music-track__main"
                      onClick={() => void chooseTrack(track)}
                      data-track-id={track.id}
                      aria-pressed={active}
                    >
                      <span className="music-track__disc" aria-hidden="true">
                        {active ? '♫' : '♪'}
                      </span>
                      <span className="music-track__text">
                        <strong>{track.name}</strong>
                        <small>
                          {formatBytes(track.size)} · {active ? '播放中' : '点击播放'}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="music-track__del"
                      onClick={() => void removeTrack(track)}
                      aria-label={`删除 ${track.name}`}
                      data-action="music-delete"
                    >
                      删除
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <p className="music__foot">背景音乐会和游戏音效一起跟随右上角的「声音」开关；页面静音时不会自动播放。</p>
      </div>
    </Sheet>
  );
}

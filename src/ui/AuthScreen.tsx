import { useRef, useState, type FormEvent } from 'react';
import { ACCOUNTS, ACCOUNT_IDS, type AccountId } from '../data/accounts';
import { AuthError, loginAccount, registerAccount, registeredAccounts, resetAccount } from '../lib/auth';
import { audio } from '../lib/audio';
import { Avatar } from './Avatar';
import { CheckIcon, EyeIcon, EyeOffIcon, HeartIcon, LockIcon, SoundOffIcon, SoundOnIcon, SparkIcon } from './icons';

type AuthMode = 'login' | 'register';

interface AuthScreenProps {
  soundOn: boolean;
  onToggleSound: () => void;
  onAuthed: (id: AccountId) => void;
  onGuest: () => void;
  /** 4-char room code when the page was opened from a room QR / invite link */
  inviteCode?: string;
}

export function AuthScreen({ soundOn, onToggleSound, onAuthed, onGuest, inviteCode = '' }: AuthScreenProps) {
  const [registered, setRegistered] = useState<AccountId[]>(() => registeredAccounts());
  const [mode, setMode] = useState<AuthMode>(() => (registered.length > 0 ? 'login' : 'register'));
  const [selected, setSelected] = useState<AccountId>(() => {
    const first = mode === 'login' ? ACCOUNT_IDS.find((id) => registered.includes(id)) : ACCOUNT_IDS.find((id) => !registered.includes(id));
    return first ?? 'ailee';
  });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errorTick, setErrorTick] = useState(0);
  const [notice, setNotice] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const busyRef = useRef(false);

  const isRegistered = registered.includes(selected);
  const formUsable = mode === 'login' ? isRegistered : !isRegistered;
  const mismatch = confirm.length > 0 && confirm !== password;
  const allRegistered = registered.length === ACCOUNT_IDS.length;

  const fail = (message: string) => {
    setNotice('');
    setError(message);
    setErrorTick((t) => t + 1);
  };

  const switchMode = (next: AuthMode, message = '') => {
    if (next === mode) return;
    setMode(next);
    setError('');
    setNotice(message);
    setForgotOpen(false);
    setPassword('');
    setConfirm('');
    setShow(false);
    setBusy(false);
    busyRef.current = false;
    const pool = ACCOUNT_IDS.filter((id) => (next === 'login' ? registered.includes(id) : !registered.includes(id)));
    if (pool.length > 0 && !pool.includes(selected)) setSelected(pool[0]);
  };

  const chooseAccount = (id: AccountId) => {
    if (busyRef.current) return;
    const nextMode: AuthMode = registered.includes(id) ? 'login' : 'register';
    const hint = mode === 'register' && nextMode === 'login' ? `${id} 已经设过暗号啦，输入暗号就能进去～` : '';
    setSelected(id);
    setMode(nextMode);
    setPassword('');
    setConfirm('');
    setShow(false);
    setError('');
    setForgotOpen(false);
    setNotice(hint);
    audio.unlock();
    audio.sfx('tap');
  };

  const onForgotReset = () => {
    resetAccount(selected);
    const regs = registeredAccounts();
    setRegistered(regs);
    setMode('register');
    setForgotOpen(false);
    setPassword('');
    setConfirm('');
    setShow(false);
    setError('');
    setNotice(`已清空 ${selected} 在这台设备上的旧暗号，重新设一个吧`);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    setError('');
    if (mode === 'login' && !isRegistered) {
      fail(`这台设备还没有给 ${selected} 设过暗号，先点「首次注册」吧`);
      return;
    }
    if (mode === 'register' && isRegistered) {
      fail(`${selected} 已经设过暗号啦，直接登录就好`);
      return;
    }
    if (!password) {
      fail(mode === 'login' ? '先输入暗号' : '先给账号设一个暗号吧');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    audio.unlock();
    audio.playMusic();
    try {
      const id = mode === 'login' ? await loginAccount(selected, password) : await registerAccount(selected, password, confirm);
      audio.sfx(mode === 'login' ? 'join' : 'select');
      onAuthed(id);
    } catch (err) {
      busyRef.current = false;
      setBusy(false);
      fail(err instanceof AuthError ? err.message : '出了点小问题，再试一次吧');
    }
  };

  return (
    <main className="auth" aria-label="登录或注册">
      <header className="auth__top">
        <div className="brand">
          <span className="brand__snow" aria-hidden="true">
            ❄
          </span>
          <div className="brand__text">
            <strong>圣诞雪夜派对</strong>
            <small>SNOWY CHRISTMAS PARTY</small>
          </div>
        </div>
        <div className="auth__top-right">
          <span className="auth__lock">
            <LockIcon size={12} /> 仅限两人
          </span>
          <button type="button" className="icon-btn" onClick={onToggleSound} aria-label={soundOn ? '关闭声音' : '打开声音'}>
            {soundOn ? <SoundOnIcon size={19} /> : <SoundOffIcon size={19} />}
          </button>
        </div>
      </header>

      <div className="auth__scroll">
        <section className="auth__hero">
          <span className="auth__eyebrow">PRIVATE PARTY · 只属于我们俩</span>
          <h1 className="auth__title">
            对<em>暗号</em>，进屋玩
          </h1>
          <p className="auth__sub">输入你们的专属暗号，一起过两个人的圣诞夜</p>
        </section>

        {inviteCode && (
          <section className="auth__invite glass" data-invite-code={inviteCode} aria-live="polite">
            <span className="auth__invite-icon" aria-hidden="true">
              💌
            </span>
            <div>
              <strong>TA 正在房间里等你！</strong>
              <p>
                房间码 <b>{inviteCode}</b> · 登录专属账号后会自动加入；也可以直接点最下面的「以游客身份加入房间」。
              </p>
            </div>
          </section>
        )}

        <section className="auth__card glass" aria-label="账号登录与首次注册">
          <div className="auth__tabs" role="tablist" aria-label="登录或首次注册">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              data-tab="login"
              className={`auth__tab ${mode === 'login' ? 'is-active' : ''}`}
              onClick={() => switchMode('login')}
            >
              登录
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              data-tab="register"
              className={`auth__tab ${mode === 'register' ? 'is-active' : ''}`}
              onClick={() => switchMode('register')}
            >
              首次注册
            </button>
          </div>

          <div className="auth__accounts" role="radiogroup" aria-label="选择账号">
            {ACCOUNT_IDS.map((id) => {
              const def = ACCOUNTS[id];
              const active = selected === id;
              const reg = registered.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`${def.name} · ${def.tagline}`}
                  data-account={id}
                  className={`auth__account ${active ? 'is-active' : ''}`}
                  onClick={() => chooseAccount(id)}
                >
                  <span className="auth__avatar-wrap">
                    <Avatar value={def.avatar} alt={`${def.name} 的猫咪头像`} className="auth__avatar" />
                    {active && (
                      <span className="auth__check" aria-hidden="true">
                        <CheckIcon size={12} />
                      </span>
                    )}
                  </span>
                  <strong className="auth__name">{def.name}</strong>
                  <small className="auth__tag">{def.tagline}</small>
                  <span className={`auth__state ${reg ? 'is-reg' : ''}`}>{reg ? '已设暗号' : '还没注册'}</span>
                </button>
              );
            })}
          </div>

          <form className="auth__form" onSubmit={(event) => void submit(event)} noValidate>
            {notice && (
              <p className="auth__notice" role="status">
                {notice}
              </p>
            )}

            {formUsable ? (
              <>
                <label className="auth__field">
                  <span className="auth__label">{mode === 'login' ? `${selected} 的暗号` : `给 ${selected} 设一个暗号`}</span>
                  <div className="auth__input-wrap">
                    <LockIcon size={16} />
                    <input
                      className="auth__input"
                      data-field="password"
                      name="password"
                      type={show ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (error) setError('');
                        if (notice) setNotice('');
                      }}
                      placeholder={mode === 'login' ? '输入你们的专属暗号' : '至少 6 位，只有你们俩知道'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={48}
                      disabled={busy}
                      aria-invalid={Boolean(error)}
                    />
                    <button
                      type="button"
                      className="auth__eye"
                      onClick={() => setShow((value) => !value)}
                      aria-label={show ? '隐藏暗号' : '显示暗号'}
                      aria-pressed={show}
                    >
                      {show ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
                    </button>
                  </div>
                </label>

                {mode === 'register' && (
                  <label className="auth__field">
                    <span className="auth__label">再输一遍暗号</span>
                    <div className="auth__input-wrap">
                      <LockIcon size={16} />
                      <input
                        className="auth__input"
                        data-field="confirm"
                        name="confirm"
                        type={show ? 'text' : 'password'}
                        value={confirm}
                        onChange={(event) => {
                          setConfirm(event.target.value);
                          if (error) setError('');
                          if (notice) setNotice('');
                        }}
                        placeholder="两次要一模一样哦"
                        autoComplete="new-password"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={48}
                        disabled={busy}
                        aria-invalid={mismatch}
                      />
                      {confirm.length > 0 && (
                        <span className={`auth__match ${mismatch ? '' : 'is-ok'}`} aria-hidden="true">
                          {mismatch ? '不一样' : '一致 ✓'}
                        </span>
                      )}
                    </div>
                  </label>
                )}

                {error && (
                  <p key={errorTick} className="auth__error" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="btn3d btn3d--lg btn3d--block auth__submit" disabled={busy} data-action={mode}>
                  {busy ? (
                    <>
                      <span className="spinner" aria-hidden="true" /> 正在核对暗号…
                    </>
                  ) : mode === 'login' ? (
                    <>
                      <HeartIcon size={18} /> 进入我们的圣诞夜
                    </>
                  ) : (
                    <>
                      <SparkIcon size={18} /> 设好暗号，进去玩
                    </>
                  )}
                </button>

                {mode === 'register' ? (
                  <p className="auth__hint">暗号只保存在这台设备上，两台手机各自注册一次就行；设好后会自动登录。</p>
                ) : forgotOpen ? (
                  <div className="auth__forgot" role="group" aria-label="忘记暗号">
                    <p>
                      没有服务器帮忙找回暗号，只能清空<strong>这台设备</strong>上 {selected} 的旧暗号，再重新设一个（不影响对方手机）。
                    </p>
                    <div className="auth__forgot-actions">
                      <button type="button" className="is-plain" onClick={() => setForgotOpen(false)}>
                        再想想
                      </button>
                      <button type="button" className="is-danger" data-action="reset" onClick={onForgotReset}>
                        清空并重新设置
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="auth__link"
                    onClick={() => {
                      setForgotOpen(true);
                      setError('');
                    }}
                  >
                    忘记 {selected} 的暗号了？
                  </button>
                )}
              </>
            ) : (
              <div className="auth__blocked">
                {mode === 'register' && allRegistered ? (
                  <p>两个账号都注册好啦，直接登录就行～</p>
                ) : mode === 'register' ? (
                  <p>
                    <b>{selected}</b> 已经设过暗号啦，输入暗号就能登录。
                  </p>
                ) : (
                  <p>
                    这台设备还没有给 <b>{selected}</b> 设过暗号，第一次来先注册一下。
                  </p>
                )}
                {error && (
                  <p key={errorTick} className="auth__error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  className="btn3d btn3d--ghost btn3d--block auth__switch"
                  data-action="switch"
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                >
                  {mode === 'login' ? '去首次注册' : '去登录'}
                </button>
              </div>
            )}
          </form>
        </section>

        <button
          type="button"
          className={`auth__guest ${inviteCode ? 'is-invite' : ''}`}
          data-action="guest"
          onClick={() => {
            audio.unlock();
            audio.playMusic();
            audio.sfx('tap');
            onGuest();
          }}
        >
          {inviteCode ? `🎁 以游客身份直接加入房间 ${inviteCode} →` : '不是 ailee 或 iailee？先以游客身份体验一下 →'}
        </button>

        <p className="auth__foot">
          这里没有陌生人，只有 ailee 和 iailee <HeartIcon size={11} />
        </p>
      </div>
    </main>
  );
}

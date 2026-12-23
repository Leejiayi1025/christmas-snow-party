import { useEffect, useState } from 'react';
import { ACCOUNTS, isAccountId } from '../data/accounts';
import type { Profile } from '../lib/storage';
import { Avatar } from './Avatar';
import { LockIcon, LogoutIcon } from './icons';
import { Sheet } from './Sheet';

interface AccountSheetProps {
  open: boolean;
  profile: Profile;
  guest: boolean;
  onLogout: () => void;
  onClose: () => void;
}

export function AccountSheet({ open, profile, guest, onLogout, onClose }: AccountSheetProps) {
  const [confirming, setConfirming] = useState(false);
  const def = !guest && isAccountId(profile.id) ? ACCOUNTS[profile.id] : null;

  useEffect(() => {
    if (open) setConfirming(false);
  }, [open]);

  return (
    <Sheet open={open} onClose={onClose} eyebrow={guest ? 'GUEST MODE' : 'MY ACCOUNT'} title={guest ? '游客体验中' : '我的专属账号'}>
      <div className="account">
        <div className="account__card">
          <span className={`account__avatar ${guest ? 'account__avatar--guest' : ''}`}>
            <Avatar value={profile.avatar} alt={`${profile.name} 的头像`} fill />
          </span>
          <div className="account__info">
            <strong className="account__name">{profile.name}</strong>
            <small className="account__tag">{guest ? '临时游客身份' : (def?.tagline ?? '圣诞夜派对成员')}</small>
            <span className={`account__badge ${guest ? 'is-guest' : ''}`}>
              {guest ? (
                <>
                  <LockIcon size={11} /> 游客体验 · 不用登录
                </>
              ) : (
                <>
                  <LockIcon size={11} /> 已登录 · 只属于你们俩
                </>
              )}
            </span>
          </div>
        </div>

        {guest ? (
          <p className="account__note">
            你现在是游客身份，14 款小游戏和联机房间都能随便玩，名字和头像只是临时随机生成的。想换上专属的猫咪头像，就退出体验，用 <b>ailee</b> 或 <b>iailee</b> 的暗号登录。
          </p>
        ) : (
          <p className="account__note">
            名字和头像已经和账号绑定好啦。创建或加入房间后，<b>{profile.name}</b> 的猫咪头像和名字会出现在 TA 的手机上，14 款小游戏里也一直用它。
          </p>
        )}

        {confirming ? (
          <div className="account__confirm" role="group" aria-label={guest ? '确认退出体验' : '确认退出登录'}>
            <p>{guest ? '退出后游客身份会消失，回到登录页；可以用 ailee 或 iailee 的暗号登录，也可以再点游客体验。' : '退出后要重新输入暗号才能进来，正在进行的房间也会离开哦。'}</p>
            <div className="account__actions">
              <button type="button" className="is-plain" onClick={() => setConfirming(false)}>
                再玩一会儿
              </button>
              <button
                type="button"
                className="is-danger"
                data-action="logout-confirm"
                onClick={() => {
                  setConfirming(false);
                  onLogout();
                }}
              >
                <LogoutIcon size={15} /> {guest ? '退出体验' : '退出登录'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn3d btn3d--ghost btn3d--block account__logout" data-action="logout" onClick={() => setConfirming(true)}>
            {guest ? (
              <>
                <LockIcon size={17} /> 去登录专属账号
              </>
            ) : (
              <>
                <LogoutIcon size={17} /> 退出登录
              </>
            )}
          </button>
        )}
      </div>
    </Sheet>
  );
}

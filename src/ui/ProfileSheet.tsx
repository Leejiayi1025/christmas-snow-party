import { useEffect, useState } from 'react';
import { AVATARS, FUN_NAMES } from '../data/content';
import type { Profile } from '../lib/storage';
import { Sheet } from './Sheet';
import { DiceIcon } from './icons';

interface ProfileSheetProps {
  open: boolean;
  profile: Profile;
  onSave: (patch: { name: string; avatar: string }) => void;
  onClose: () => void;
}

export function ProfileSheet({ open, profile, onSave, onClose }: ProfileSheetProps) {
  const [avatar, setAvatar] = useState(profile.avatar);
  const [name, setName] = useState(profile.name);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setAvatar(profile.avatar);
      setName(profile.name);
      setError('');
    }
  }, [open, profile.avatar, profile.name]);

  const shuffle = () => {
    setAvatar(AVATARS[Math.floor(Math.random() * AVATARS.length)]);
    setName(FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)]);
    setError('');
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('先给自己起个昵称吧，TA 会看到它。');
      return;
    }
    onSave({ name: trimmed.slice(0, 8), avatar });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} eyebrow="YOUR CHARACTER" title="选个头像，起个昵称">
      <div className="profile-form">
        <div className="avatar-grid" role="radiogroup" aria-label="选择头像">
          {AVATARS.map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={avatar === item}
              className={`avatar-option ${avatar === item ? 'is-active' : ''}`}
              onClick={() => setAvatar(item)}
            >
              <span>{item}</span>
            </button>
          ))}
        </div>
        <div className="profile-name-row">
          <input
            className="text-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value.slice(0, 8));
              setError('');
            }}
            placeholder="例如：姜饼人"
            maxLength={8}
            aria-label="昵称"
          />
          <button type="button" className="icon-btn profile-shuffle" onClick={shuffle} aria-label="随机一个">
            <DiceIcon size={20} />
          </button>
        </div>
        {error && <p className="form-msg form-msg--error">{error}</p>}
        <p className="form-msg">最多 8 个字。昵称只显示在这个房间里，不会上传到别的地方。</p>
        <button type="button" className="btn3d btn3d--lg btn3d--block" onClick={submit}>
          就叫这个
        </button>
      </div>
    </Sheet>
  );
}

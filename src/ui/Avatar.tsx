import { avatarSrc } from '../data/accounts';

interface AvatarProps {
  /** Profile.avatar / PlayerInfo.avatar：cat:ailee、cat:iailee，或旧的 emoji 兜底 */
  value?: string | null;
  /** 撑满父容器（父容器负责尺寸和圆角） */
  fill?: boolean;
  className?: string;
  /** 传入后读屏器会把它当成图片并读出名字 */
  alt?: string;
}

export function Avatar({ value, fill = false, className = '', alt = '' }: AvatarProps) {
  const src = avatarSrc(value);
  const cls = ['avatar', fill ? 'avatar--fill' : '', src ? 'avatar--photo' : 'avatar--emoji', className].filter(Boolean).join(' ');
  if (src) {
    return (
      <span className={cls} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
        <img src={src} alt="" draggable={false} />
      </span>
    );
  }
  return (
    <span className={cls} aria-hidden="true">
      {value || '🎁'}
    </span>
  );
}

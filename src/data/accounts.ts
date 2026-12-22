export type AccountId = 'ailee' | 'iailee';

export interface AccountDef {
  id: AccountId;
  /** 游戏里展示、同步给对手的名字（固定为账号名） */
  name: string;
  /** 存进 Profile / 联机消息 pa 字段的头像标识 */
  avatar: string;
  /** public/ 下的头像文件 */
  photo: string;
  /** 账号卡片上的一句话描述 */
  tagline: string;
  /** 登录后的小问候 */
  welcome: string;
}

export const ACCOUNT_IDS: AccountId[] = ['ailee', 'iailee'];

export const ACCOUNTS: Record<AccountId, AccountDef> = {
  ailee: {
    id: 'ailee',
    name: 'ailee',
    avatar: 'cat:ailee',
    photo: 'avatars/ailee.jpg',
    tagline: '白色长毛小猫咪',
    welcome: '欢迎回来，ailee ❄',
  },
  iailee: {
    id: 'iailee',
    name: 'iailee',
    avatar: 'cat:iailee',
    photo: 'avatars/iailee.jpg',
    tagline: '狸花加白小猫咪',
    welcome: '欢迎回来，iailee ❄',
  },
};

export function isAccountId(value: unknown): value is AccountId {
  return value === 'ailee' || value === 'iailee';
}

/** 把 avatar 标识（cat:ailee / cat:iailee）解析成可用的图片地址，失败返回 null（走 emoji 兜底） */
export function avatarSrc(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('cat:')) return null;
  const id = value.slice(4);
  if (!isAccountId(id)) return null;
  return `${import.meta.env.BASE_URL}${ACCOUNTS[id].photo}`;
}

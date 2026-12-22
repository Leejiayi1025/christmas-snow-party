import { AVATARS } from '../data/content';

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  soundOn: boolean;
}

const KEY = 'christmas-snow-party-v1';
const GUEST_KEY = 'christmas-snow-party-guest-v1';

const GUEST_NAMES = ['姜饼人', '热可可', '小驯鹿', '棉花糖', '雪媚娘', '松果儿', '糖霜饼', '小铃铛', '肉桂卷', '雪顶乐'];

function randomId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function loadProfile(): Profile {
  const fallback: Profile = { id: randomId(), name: '', avatar: '🦌', soundOn: true };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Profile>;
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : fallback.id,
      name: typeof parsed.name === 'string' ? parsed.name.slice(0, 10) : '',
      avatar: typeof parsed.avatar === 'string' && parsed.avatar ? parsed.avatar : fallback.avatar,
      soundOn: parsed.soundOn !== false,
    };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    /* storage can be unavailable in private mode — the game still works for this session */
  }
}

/* ───────────────────────── 游客体验（不需要账号，任何人都能玩） ───────────────────────── */

/** 当前标签页里是否有一位游客（sessionStorage 只在本次会话里保留，关掉页面就消失） */
export function loadGuestProfile(): Profile | null {
  try {
    const raw = sessionStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Profile>;
    if (typeof parsed.id !== 'string' || !parsed.id.startsWith('guest-')) return null;
    return {
      id: parsed.id,
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name.slice(0, 10) : '游客',
      avatar: typeof parsed.avatar === 'string' && parsed.avatar ? parsed.avatar : '🦌',
      soundOn: parsed.soundOn !== false,
    };
  } catch {
    return null;
  }
}

export function createGuestProfile(soundOn: boolean): Profile {
  const existing = loadGuestProfile();
  if (existing) {
    const same = { ...existing, soundOn };
    try {
      sessionStorage.setItem(GUEST_KEY, JSON.stringify(same));
    } catch {
      /* ignore */
    }
    return same;
  }
  const name = `游客${GUEST_NAMES[Math.floor(Math.random() * GUEST_NAMES.length)]}`;
  const avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const guest: Profile = { id: `guest-${randomId()}`, name, avatar, soundOn };
  try {
    sessionStorage.setItem(GUEST_KEY, JSON.stringify(guest));
  } catch {
    /* ignore */
  }
  return guest;
}

export function clearGuestProfile(): void {
  try {
    sessionStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
}

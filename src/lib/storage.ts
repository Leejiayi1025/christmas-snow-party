export interface Profile {
  id: string;
  name: string;
  avatar: string;
  soundOn: boolean;
}

const KEY = 'christmas-snow-party-v1';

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

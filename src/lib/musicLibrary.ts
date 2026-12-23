/**
 * Local music library for the music box.
 * Imported audio files are stored as Blobs in IndexedDB (per device, never uploaded).
 * The current music selection is saved in localStorage so it survives reloads.
 */

export interface MusicTrack {
  id: string;
  name: string;
  size: number;
  type: string;
  addedAt: number;
}

export interface StoredMusicTrack extends MusicTrack {
  blob: Blob;
}

export interface MusicPrefs {
  source: 'builtin' | 'user';
  carolId: string;
  userTrackId?: string;
  userTrackName?: string;
}

const DB_NAME = 'christmas-snow-party-music';
const DB_VERSION = 1;
const STORE = 'tracks';
const PREFS_KEY = 'christmas-snow-party-music-v1';

export const MAX_TRACK_BYTES = 15 * 1024 * 1024;

const OK_EXTENSIONS = ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.oga', '.opus', '.flac', '.weba', '.webm', '.mp4'];

export function isSupportedAudioFile(file: { name: string; type: string }): boolean {
  const lower = file.name.toLowerCase();
  if (OK_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  return file.type.startsWith('audio/');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持本地音乐存储'));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      reject(new Error('当前浏览器不支持本地音乐存储'));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('本地音乐库打不开，请检查浏览器隐私模式设置'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('本地音乐保存失败，可能是存储空间不足'));
    tx.onabort = () => reject(new Error('本地音乐保存失败，可能是存储空间不足'));
  });
}

export async function listTracks(): Promise<MusicTrack[]> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      const rows = await new Promise<StoredMusicTrack[]>((resolve, reject) => {
        req.onsuccess = () => resolve((req.result as StoredMusicTrack[]) || []);
        req.onerror = () => reject(new Error('读取本地音乐失败'));
      });
      return rows
        .map((row) => ({ id: row.id, name: row.name, size: row.size, type: row.type, addedAt: row.addedAt }))
        .sort((a, b) => b.addedAt - a.addedAt);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function addTrack(file: File): Promise<MusicTrack> {
  if (!isSupportedAudioFile(file)) {
    throw new Error('只支持 mp3 / m4a / wav / ogg / flac 等音频文件');
  }
  if (file.size > MAX_TRACK_BYTES) {
    throw new Error(`文件太大了，单首请控制在 ${Math.round(MAX_TRACK_BYTES / 1024 / 1024)}MB 以内`);
  }
  if (file.size === 0) {
    throw new Error('这个文件是空的，换一首试试');
  }
  const id = `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredMusicTrack = {
    id,
    name: file.name.replace(/\.[^.]+$/, '') || '我的音乐',
    size: file.size,
    type: file.type || 'audio/mpeg',
    addedAt: Date.now(),
    blob: file,
  };
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    await txDone(tx);
  } finally {
    db.close();
  }
  return { id, name: record.name, size: record.size, type: record.type, addedAt: record.addedAt };
}

export async function getTrackBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      const row = await new Promise<StoredMusicTrack | undefined>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as StoredMusicTrack | undefined);
        req.onerror = () => reject(new Error('读取本地音乐失败'));
      });
      return row?.blob ?? null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function deleteTrack(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export function loadMusicPrefs(): MusicPrefs {
  const fallback: MusicPrefs = { source: 'builtin', carolId: 'jingle' };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MusicPrefs> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const source = parsed.source === 'user' && typeof parsed.userTrackId === 'string' ? 'user' : 'builtin';
    return {
      source,
      carolId: typeof parsed.carolId === 'string' && parsed.carolId ? parsed.carolId : fallback.carolId,
      userTrackId: typeof parsed.userTrackId === 'string' ? parsed.userTrackId : undefined,
      userTrackName: typeof parsed.userTrackName === 'string' ? parsed.userTrackName : undefined,
    };
  } catch {
    return fallback;
  }
}

export function saveMusicPrefs(prefs: MusicPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage may be blocked — selection just won't persist */
  }
}

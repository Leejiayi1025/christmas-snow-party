import { ACCOUNTS, ACCOUNT_IDS, isAccountId, type AccountId } from '../data/accounts';
import type { Profile } from './storage';

/**
 * 纯前端账号门禁：
 * - 只有 ailee / iailee 两个账号，界面不提供注册别的名字；
 * - 每个浏览器（每台手机）各自在 localStorage 里保存加盐派生的密码摘要和登录会话；
 * - 没有任何后端，所以这是「只属于我们俩」的使用门槛，不是跨设备的强安全认证。
 */

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

type Scheme = 'pbkdf2' | 'js';

interface StoredUser {
  scheme: Scheme;
  salt: string;
  hash: string;
  updatedAt: number;
}

interface AuthStore {
  users: Partial<Record<AccountId, StoredUser>>;
  session: AccountId | null;
}

const AUTH_KEY = 'christmas-snow-party-auth-v1';
const PBKDF2_ITERATIONS = 150000;
const JS_ROUNDS = 2500;
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 48;

const encoder = new TextEncoder();

/* ───────────────────────── SHA-256 (pure JS fallback) ───────────────────────── */

const K256 = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Hex(input: string): string {
  const bytes = encoder.encode(input);
  const len = bytes.length;
  const total = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  const bitLen = len * 8;
  dv.setUint32(total - 8, Math.floor(bitLen / 0x100000000));
  dv.setUint32(total - 4, bitLen >>> 0);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const x = w[i - 15];
      const y = w[i - 2];
      const s0 = (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
      const s1 = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((n) => n.toString(16).padStart(8, '0')).join('');
}

/* ───────────────────────── password hashing ───────────────────────── */

function subtleAvailable(): boolean {
  return typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle !== 'undefined' && typeof globalThis.crypto.subtle.deriveBits === 'function';
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function derivePassword(password: string, salt: string, scheme: Scheme): Promise<string> {
  if (scheme === 'pbkdf2') {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      throw new AuthError('这个浏览器环境暂时没法校验暗号，换用 https 链接或普通浏览器试试吧');
    }
    const key = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt: encoder.encode(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      key,
      256,
    );
    return toHex(bits);
  }
  let digest = sha256Hex(`${salt}:${password}`);
  for (let i = 1; i < JS_ROUNDS; i += 1) digest = sha256Hex(`${salt}:${digest}`);
  return digest;
}

function sameDigest(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ───────────────────────── store ───────────────────────── */

function readStore(): AuthStore {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return { users: {}, session: null };
    const parsed = JSON.parse(raw) as Partial<AuthStore> | null;
    const users: Partial<Record<AccountId, StoredUser>> = {};
    for (const id of ACCOUNT_IDS) {
      const u = parsed?.users?.[id];
      if (u && typeof u === 'object' && typeof u.salt === 'string' && typeof u.hash === 'string' && (u.scheme === 'pbkdf2' || u.scheme === 'js')) {
        users[id] = { scheme: u.scheme, salt: u.salt, hash: u.hash, updatedAt: typeof u.updatedAt === 'number' ? u.updatedAt : 0 };
      }
    }
    const session = isAccountId(parsed?.session) && users[parsed.session] ? parsed.session : null;
    return { users, session };
  } catch {
    return { users: {}, session: null };
  }
}

function writeStore(store: AuthStore): void {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(store));
  } catch {
    /* 无痕模式 / 存储不可用时仍然可以做这一次登录，只是刷新后需要重新登录 */
  }
}

/* ───────────────────────── public API ───────────────────────── */

/** 当前浏览器里已经设过暗号的账号（按 ailee、iailee 的固定顺序） */
export function registeredAccounts(): AccountId[] {
  const { users } = readStore();
  return ACCOUNT_IDS.filter((id) => Boolean(users[id]));
}

/** 仍有效的登录会话（账号必须已经设过暗号） */
export function loadSession(): AccountId | null {
  return readStore().session;
}

export function accountProfile(id: AccountId, soundOn: boolean): Profile {
  const def = ACCOUNTS[id];
  return { id: def.id, name: def.name, avatar: def.avatar, soundOn };
}

function checkPasswordShape(password: string): void {
  if (!password) throw new AuthError('先设一个专属暗号吧');
  if (!password.trim()) throw new AuthError('暗号不能全是空格哦');
  if (password.length < MIN_PASSWORD) throw new AuthError(`暗号至少 ${MIN_PASSWORD} 位，设一个好记又不容易被猜到的吧`);
  if (password.length > MAX_PASSWORD) throw new AuthError(`暗号太长啦，最多 ${MAX_PASSWORD} 位`);
}

/** 首次注册：给 ailee / iailee 中的一个设密码，并自动登录 */
export async function registerAccount(id: AccountId, password: string, confirm: string): Promise<AccountId> {
  if (!isAccountId(id)) throw new AuthError('这里只认识 ailee 和 iailee 两个账号哦');
  const store = readStore();
  if (store.users[id]) throw new AuthError(`${id} 已经设过暗号啦，直接登录就好`);
  checkPasswordShape(password);
  if (password !== confirm) throw new AuthError('两次输入的暗号不一样，再检查一下');
  let scheme: Scheme = 'pbkdf2';
  if (!subtleAvailable()) scheme = 'js';
  const salt = randomSalt();
  let hash: string;
  try {
    hash = await derivePassword(password, salt, scheme);
  } catch (err) {
    if (err instanceof AuthError) throw err;
    // 某些浏览器在非安全上下文里会隐藏 subtle，退回到纯 JS 方案
    scheme = 'js';
    hash = await derivePassword(password, salt, scheme);
  }
  store.users[id] = { scheme, salt, hash, updatedAt: Date.now() };
  store.session = id;
  writeStore(store);
  return id;
}

/** 登录：只接受已经在本设备注册过的 ailee / iailee */
export async function loginAccount(id: AccountId, password: string): Promise<AccountId> {
  if (!isAccountId(id)) throw new AuthError('这里只认识 ailee 和 iailee 两个账号哦');
  const store = readStore();
  const user = store.users[id];
  if (!user) throw new AuthError(`这台设备还没有给 ${id} 设过暗号，先点「首次注册」吧`);
  if (!password) throw new AuthError('先输入暗号');
  const hash = await derivePassword(password, user.salt, user.scheme);
  if (!sameDigest(hash, user.hash)) throw new AuthError('暗号不对，再想一想～');
  store.session = id;
  writeStore(store);
  return id;
}

export function logoutAccount(): void {
  const store = readStore();
  store.session = null;
  writeStore(store);
}

/** 忘记暗号时清空本设备上的这个账号（不影响另一台设备），之后可重新注册 */
export function resetAccount(id: AccountId): void {
  const store = readStore();
  delete store.users[id];
  if (store.session === id) store.session = null;
  writeStore(store);
}

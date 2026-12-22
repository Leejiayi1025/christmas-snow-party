import mqtt, { type MqttClient } from 'mqtt';
import type { GameId } from '../data/content';

export interface PlayerInfo {
  id: string;
  name: string;
  avatar: string;
}

export type ConnState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type TransportKind = 'relay' | 'direct';

export interface StartInfo {
  game: GameId;
  seed: number;
  round: number;
}

export interface RoomFlags {
  game: GameId | null;
}

type EventMap = {
  conn: { state: ConnState; transport: TransportKind; detail?: string };
  peer: { player: PlayerInfo | null; online: boolean; joined: boolean };
  room: RoomFlags;
  game: { game: GameId; kind: string; data: Record<string, unknown>; from: string };
  joinTimeout: undefined;
  closed: { reason: string };
};

type RawMsg = Record<string, unknown> & { t?: string; f?: string; m?: string; pn?: string; pa?: string };

const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081'];
const TOPIC_PREFIX = 'xmas-snow-party/v1';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.miwifi.com:3478', 'stun:stun.qq.com:3478', 'stun:stun.cloudflare.com:3478'] },
];
const HEARTBEAT_MS = 1200;
const PEER_TIMEOUT_MS = 7000;
const JOIN_TIMEOUT_MS = 9000;

function randomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i += 1) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return code;
}

export function normalizeCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, '0')
    .slice(0, 4);
}

function waitIce(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    };
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icegatheringstatechange', onChange);
    window.setTimeout(finish, timeoutMs);
  });
}

export class RoomClient {
  me: PlayerInfo = { id: '', name: '', avatar: '🦌' };
  code = '';
  isHost = false;
  game: GameId | null = null;
  peer: PlayerInfo | null = null;
  peerOnline = false;
  transport: TransportKind = 'relay';
  connState: ConnState = 'idle';

  private mqttClient: MqttClient | null = null;
  private topic = '';
  private listeners: { [K in keyof EventMap]: Set<(payload: EventMap[K]) => void> } = {
    conn: new Set(),
    peer: new Set(),
    room: new Set(),
    game: new Set(),
    joinTimeout: new Set(),
    closed: new Set(),
  };
  private peerSeen = 0;
  private seq = 0;
  private seen: string[] = [];
  private seenSet = new Set<string>();
  private timers: number[] = [];
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private rtcAttempts = 0;
  private rtcRetryTimer: number | null = null;
  private joinTimer: number | null = null;
  private joinedAt = 0;
  private closed = false;
  private leaving = false;
  private everConnected = false;

  on<K extends keyof EventMap>(event: K, cb: (payload: EventMap[K]) => void): () => void {
    this.listeners[event].add(cb as (payload: EventMap[K]) => void);
    return () => {
      this.listeners[event].delete(cb as (payload: EventMap[K]) => void);
    };
  }

  private emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    this.listeners[event].forEach((cb) => {
      try {
        cb(payload);
      } catch (error) {
        console.error('room listener error', error);
      }
    });
  }

  private setConn(state: ConnState, detail?: string): void {
    this.connState = state;
    this.emit('conn', { state, transport: this.transport, detail });
  }

  async create(me: PlayerInfo): Promise<string> {
    this.me = { ...me };
    this.isHost = true;
    this.code = randomCode();
    this.topic = `${TOPIC_PREFIX}/${this.code}`;
    await this.connectMqtt();
    this.begin();
    this.publish({ t: 'hello', h: 1 });
    this.publishSync();
    return this.code;
  }

  async join(rawCode: string, me: PlayerInfo): Promise<void> {
    this.me = { ...me };
    this.isHost = false;
    this.code = normalizeCode(rawCode);
    this.topic = `${TOPIC_PREFIX}/${this.code}`;
    this.joinedAt = Date.now();
    await this.connectMqtt();
    this.begin();
    this.publish({ t: 'hello', h: 0 });
    this.joinTimer = window.setTimeout(() => {
      if (!this.peer && !this.closed) this.emit('joinTimeout', undefined);
    }, JOIN_TIMEOUT_MS);
  }

  /** Stop waiting for the host after a joinTimeout (keeps the connection for a retry). */
  retryJoin(): void {
    if (this.isHost || this.closed) return;
    this.joinedAt = Date.now();
    this.publish({ t: 'hello', h: 0 });
    if (this.joinTimer) window.clearTimeout(this.joinTimer);
    this.joinTimer = window.setTimeout(() => {
      if (!this.peer && !this.closed) this.emit('joinTimeout', undefined);
    }, JOIN_TIMEOUT_MS);
  }

  updateMe(me: PlayerInfo): void {
    this.me = { ...me };
    if (this.mqttClient?.connected) this.publish({ t: 'hello', h: this.isHost ? 1 : 0 });
  }

  selectGame(game: GameId | null): void {
    if (!this.isHost) return;
    this.game = game;
    this.publishSync();
    this.emit('room', { game: this.game });
  }

  sendGame(game: GameId, kind: string, data: Record<string, unknown> = {}): void {
    this.publish({ t: 'g', g: game, k: kind, d: data }, true);
  }

  leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    try {
      this.pub({ t: 'bye', f: this.me.id, m: `bye-${this.me.id.slice(0, 6)}-${Date.now()}` }, true);
    } catch {
      /* ignore */
    }
    this.closed = true;
    this.teardownRtc();
    this.timers.forEach((id) => window.clearInterval(id));
    this.timers = [];
    if (this.joinTimer) window.clearTimeout(this.joinTimer);
    if (this.rtcRetryTimer) window.clearTimeout(this.rtcRetryTimer);
    const client = this.mqttClient;
    this.mqttClient = null;
    window.setTimeout(() => {
      try {
        client?.end(true);
      } catch {
        /* ignore */
      }
    }, 240);
  }

  /* ───────────────────────── transport ───────────────────────── */

  private async connectMqtt(): Promise<void> {
    this.setConn('connecting');
    let lastError: unknown = null;
    for (const url of BROKERS) {
      try {
        const client = await this.openBroker(url);
        if (this.closed) {
          client.end(true);
          throw new Error('closed');
        }
        this.mqttClient = client;
        this.setConn('connected');
        return;
      } catch (error) {
        lastError = error;
      }
    }
    this.setConn('error', lastError instanceof Error ? lastError.message : '无法连接到联机服务器');
    throw lastError instanceof Error ? lastError : new Error('connect-failed');
  }

  private openBroker(url: string): Promise<MqttClient> {
    return new Promise((resolve, reject) => {
      const clientId = `xsp_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
      const client = mqtt.connect(url, {
        clientId,
        clean: true,
        keepalive: 25,
        reconnectPeriod: 1600,
        connectTimeout: 6500,
        protocolVersion: 4,
        resubscribe: true,
      });
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          client.end(true);
        } catch {
          /* ignore */
        }
        reject(new Error('timeout'));
      }, 7200);
      client.on('connect', () => {
        if (settled) {
          // already connected through this broker after a reconnect
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        client.subscribe(this.topic, { qos: 0 }, () => {
          resolve(client);
        });
        this.bindBrokerEvents(client);
      });
      client.on('error', (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try {
          client.end(true);
        } catch {
          /* ignore */
        }
        reject(error);
      });
    });
  }

  private bindBrokerEvents(client: MqttClient): void {
    client.on('message', (_topic, payload) => {
      this.handleRaw(payload.toString());
    });
    client.on('reconnect', () => {
      if (this.closed || this.leaving) return;
      if (this.transport !== 'direct') this.setConn('reconnecting');
    });
    client.on('close', () => {
      if (this.closed || this.leaving) return;
      if (this.transport !== 'direct') this.setConn('reconnecting');
    });
    client.on('connect', () => {
      if (this.closed || this.leaving) return;
      // re-announce ourselves after a reconnect so the other side updates presence immediately
      if (this.everConnected) {
        this.publish({ t: 'hello', h: this.isHost ? 1 : 0 });
        if (this.isHost) this.publishSync();
      }
    });
    client.on('error', () => {
      /* reconnect logic is handled by mqtt.js */
    });
    this.everConnected = true;
  }

  private pub(msg: RawMsg, viaDc = false): void {
    if (this.closed) return;
    if (viaDc && this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(msg));
      } catch {
        /* fall through to MQTT */
      }
    }
    this.publishMqtt(msg);
  }

  private publishMqtt(msg: RawMsg): void {
    const client = this.mqttClient;
    if (!client || !client.connected) return;
    client.publish(this.topic, JSON.stringify(msg), { qos: 0 });
  }

  private publish(msg: RawMsg, viaDc = false): void {
    this.seq += 1;
    const stamped: RawMsg = { ...msg, f: this.me.id, m: `${this.me.id.slice(0, 6)}-${this.seq}`, pn: this.me.name, pa: this.me.avatar };
    this.pub(stamped, viaDc);
  }

  private publishSync(): void {
    this.publish({ t: 'sync', g: this.game, r: this.rtcEpoch, inGame: false });
  }

  private rtcEpoch = 0;

  /* ───────────────────────── loops ───────────────────────── */

  private begin(): void {
    this.timers.push(
      window.setInterval(() => {
        if (this.closed) return;
        if (this.isHost) {
          this.publishSync();
        } else if (!this.peer) {
          if (Date.now() - this.joinedAt > JOIN_TIMEOUT_MS) return;
          this.publish({ t: 'hello', h: 0 });
        } else {
          this.publish({ t: 'ping' });
        }
      }, HEARTBEAT_MS),
      window.setInterval(() => {
        if (this.closed) return;
        if (this.peer && this.peerOnline && Date.now() - this.peerSeen > PEER_TIMEOUT_MS) {
          this.peerOnline = false;
          this.emit('peer', { player: this.peer, online: false, joined: false });
        }
      }, 500),
    );
  }

  /* ───────────────────────── incoming ───────────────────────── */

  private handleRaw(raw: string): void {
    if (this.closed || !raw) return;
    let msg: RawMsg;
    try {
      msg = JSON.parse(raw) as RawMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || msg.f === this.me.id) return;
    if (msg.m) {
      if (this.seenSet.has(msg.m)) return;
      this.seenSet.add(msg.m);
      this.seen.push(msg.m);
      if (this.seen.length > 260) {
        const old = this.seen.shift();
        if (old) this.seenSet.delete(old);
      }
    }

    const sender: PlayerInfo = {
      id: String(msg.f || ''),
      name: typeof msg.pn === 'string' && msg.pn ? msg.pn : 'TA',
      avatar: typeof msg.pa === 'string' && msg.pa ? msg.pa : '🎁',
    };

    switch (msg.t) {
      case 'hello': {
        if (!sender.id) return;
        this.markPeer(sender, true);
        if (this.isHost) {
          this.publishSync();
          this.scheduleRtc(500);
        } else if (!this.peer || this.peer.id === sender.id) {
          this.clearJoinTimer();
        }
        return;
      }
      case 'sync': {
        if (this.isHost) return;
        const g = typeof msg.g === 'string' ? (msg.g as GameId) : null;
        if (g !== this.game) {
          this.game = g;
          this.emit('room', { game: this.game });
        }
        this.markPeer(sender, true);
        this.clearJoinTimer();
        return;
      }
      case 'ping': {
        if (!sender.id) return;
        this.markPeer(sender, true);
        return;
      }
      case 'bye': {
        if (this.peer && this.peer.id === sender.id) {
          this.peer = null;
          this.peerOnline = false;
          this.peerSeen = 0;
          this.teardownRtc();
          this.rtcAttempts = 0;
          this.emit('peer', { player: null, online: false, joined: false });
        }
        return;
      }
      case 'rtc-offer': {
        if (this.isHost) return;
        this.markPeer(sender, true);
        void this.handleOffer(String(msg.sdp || ''));
        return;
      }
      case 'rtc-answer': {
        if (!this.isHost || !this.pc) return;
        this.markPeer(sender, true);
        void this.pc
          .setRemoteDescription({ type: 'answer', sdp: String(msg.sdp || '') })
          .catch(() => this.teardownRtc());
        return;
      }
      case 'g': {
        if (!sender.id || !msg.g) return;
        this.markPeer(sender, true);
        this.emit('game', {
          game: msg.g as GameId,
          kind: String(msg.k || ''),
          data: (msg.d && typeof msg.d === 'object' ? msg.d : {}) as Record<string, unknown>,
          from: sender.id,
        });
        return;
      }
      default:
        return;
    }
  }

  private clearJoinTimer(): void {
    if (this.joinTimer) {
      window.clearTimeout(this.joinTimer);
      this.joinTimer = null;
    }
  }

  private markPeer(sender: PlayerInfo, online: boolean): void {
    this.peerSeen = Date.now();
    const isNew = !this.peer || this.peer.id !== sender.id;
    const wasOnline = this.peerOnline;
    if (isNew || this.peer?.name !== sender.name || this.peer?.avatar !== sender.avatar) {
      if (isNew) this.teardownRtc();
      this.peer = sender;
    }
    this.peerOnline = online;
    if (isNew || !wasOnline) {
      if (isNew) {
        this.rtcAttempts = 0;
        this.clearJoinTimer();
      }
      this.emit('peer', { player: this.peer, online: true, joined: isNew });
    }
  }

  /* ───────────────────────── WebRTC fast path ───────────────────────── */

  private scheduleRtc(delay: number): void {
    if (!this.isHost || this.closed || this.dc) return;
    if (this.rtcRetryTimer) window.clearTimeout(this.rtcRetryTimer);
    this.rtcRetryTimer = window.setTimeout(() => {
      this.rtcRetryTimer = null;
      if (this.closed || !this.isHost || !this.peer || this.dc) return;
      if (typeof RTCPeerConnection === 'undefined') return;
      if (this.rtcAttempts >= 4) return;
      this.rtcAttempts += 1;
      void this.startOffer();
    }, delay);
  }

  private async startOffer(): Promise<void> {
    this.teardownRtc();
    try {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      this.pc = pc;
      const dc = pc.createDataChannel('gift', { ordered: true });
      this.bindDc(dc);
      pc.oniceconnectionstatechange = () => {
        if (pc !== this.pc) return;
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') this.teardownRtc();
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIce(pc, 1600);
      if (pc !== this.pc) return;
      this.rtcEpoch += 1;
      this.publish({ t: 'rtc-offer', sdp: pc.localDescription?.sdp || '', e: this.rtcEpoch });
      // if the data channel doesn't open in time, drop it and try again later
      window.setTimeout(() => {
        if (this.pc === pc && !this.dc) {
          this.teardownRtc();
          this.scheduleRtc(9000);
        }
      }, 9000);
    } catch {
      this.teardownRtc();
      this.scheduleRtc(9000);
    }
  }

  private async handleOffer(sdp: string): Promise<void> {
    if (!sdp) return;
    this.teardownRtc();
    try {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      this.pc = pc;
      pc.ondatachannel = (event) => {
        if (pc === this.pc) this.bindDc(event.channel);
      };
      pc.oniceconnectionstatechange = () => {
        if (pc !== this.pc) return;
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') this.teardownRtc();
      };
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIce(pc, 1600);
      if (pc !== this.pc) return;
      this.publish({ t: 'rtc-answer', sdp: pc.localDescription?.sdp || '' });
    } catch {
      this.teardownRtc();
    }
  }

  private bindDc(dc: RTCDataChannel): void {
    dc.onopen = () => {
      if (this.closed) {
        try {
          dc.close();
        } catch {
          /* ignore */
        }
        return;
      }
      this.dc = dc;
      this.transport = 'direct';
      this.setConn('connected');
    };
    dc.onmessage = (event) => {
      if (typeof event.data === 'string') this.handleRaw(event.data);
    };
    dc.onclose = () => {
      if (this.dc === dc) this.teardownRtc();
    };
    dc.onerror = () => {
      if (this.dc === dc) this.teardownRtc();
    };
  }

  private teardownRtc(): void {
    const hadDirect = this.transport === 'direct';
    const dc = this.dc;
    const pc = this.pc;
    this.dc = null;
    this.pc = null;
    if (dc) {
      dc.onopen = null;
      dc.onmessage = null;
      dc.onclose = null;
      dc.onerror = null;
      try {
        dc.close();
      } catch {
        /* ignore */
      }
    }
    if (pc) {
      pc.ondatachannel = null;
      pc.oniceconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        /* ignore */
      }
    }
    if (hadDirect) {
      this.transport = 'relay';
      if (!this.closed) this.setConn(this.connState === 'connected' ? 'connected' : this.connState);
      if (this.isHost && this.peer) this.scheduleRtc(4000);
    }
  }
}

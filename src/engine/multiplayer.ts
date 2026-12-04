export interface PlayerSnapshot {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
}

export type LobbyConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface LobbyStatus {
  state: LobbyConnectionState;
  playerCount: number;
  brokerLabel: string;
}

interface TrackedRemotePlayer {
  snapshot: PlayerSnapshot;
  lastSeenAt: number;
}

const LOBBY_TOPIC_ROOT = 'twilight-courtyard/v1/lobby';
const PLAYER_NAME_STORAGE_KEY = 'twilight_courtyard_player_name_v1';
const MAX_REMOTE_PLAYERS = 24;
const HEARTBEAT_MS = 1500;
const MOVE_INTERVAL_MS = 66; // ~15 Hz
const PEER_TTL_MS = 4500;
const KEEP_ALIVE_SEC = 25;
const PING_INTERVAL_MS = 14_000;

const BROKER_ENDPOINTS = [
  { url: 'wss://broker.emqx.io:8084/mqtt', label: 'EMQX WSS Relay' },
  { url: 'wss://broker.hivemq.com:8884/mqtt', label: 'HiveMQ WSS Relay' },
] as const;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function createSessionId(): string {
  const bytes = new Uint8Array(6);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function colorFromHue(hue: number): number {
  const saturation = 0.78;
  const lightness = 0.62;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const segment = hue / 60;
  const secondary = chroma * (1 - Math.abs((segment % 2) - 1));
  const rgb =
    segment < 1
      ? [chroma, secondary, 0]
      : segment < 2
      ? [secondary, chroma, 0]
      : segment < 3
      ? [0, chroma, secondary]
      : segment < 4
      ? [0, secondary, chroma]
      : segment < 5
      ? [secondary, 0, chroma]
      : [chroma, 0, secondary];
  const offset = lightness - chroma / 2;
  return rgb.reduce((value, channel) => (value << 8) | Math.round((channel + offset) * 255), 0);
}

export function loadSavedPlayerName(): string {
  try {
    const saved = localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
    const cleaned = sanitizeName(saved ?? '');
    if (cleaned) return cleaned;
  } catch {
    // Ignore storage read restrictions
  }
  return 'Wanderer';
}

export function savePlayerName(name: string): string {
  const cleaned = sanitizeName(name) || 'Wanderer';
  try {
    localStorage.setItem(PLAYER_NAME_STORAGE_KEY, cleaned);
  } catch {
    // Ignore storage write restrictions
  }
  return cleaned;
}

function sanitizeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 24);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function encodeMqttString(str: string): Uint8Array<ArrayBuffer> {
  const utf8 = textEncoder.encode(str);
  const out = new Uint8Array(new ArrayBuffer(2 + utf8.length));
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

function encodeRemainingLength(length: number): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  let remaining = length;
  do {
    let encoded = remaining % 128;
    remaining = Math.floor(remaining / 128);
    if (remaining > 0) encoded |= 128;
    bytes.push(encoded);
  } while (remaining > 0);
  return new Uint8Array(bytes);
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function buildMqttConnectPacket(
  clientId: string,
  willTopic: string,
  willMessage: string
): Uint8Array<ArrayBuffer> {
  const variableHeader = new Uint8Array([
    0x00,
    0x04,
    0x4d,
    0x51,
    0x54,
    0x54, // "MQTT"
    0x04, // MQTT 3.1.1
    0x06, // Clean Session (0x02) + Will Flag (0x04)
    (KEEP_ALIVE_SEC >> 8) & 0xff,
    KEEP_ALIVE_SEC & 0xff,
  ]);
  const payload = concatBytes(
    encodeMqttString(clientId),
    encodeMqttString(willTopic),
    encodeMqttString(willMessage)
  );
  const remLen = encodeRemainingLength(variableHeader.length + payload.length);
  return concatBytes(new Uint8Array([0x10]), remLen, variableHeader, payload);
}

function buildMqttSubscribePacket(packetId: number, topicFilter: string): Uint8Array<ArrayBuffer> {
  const variableHeader = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const payload = concatBytes(encodeMqttString(topicFilter), new Uint8Array([0x00]));
  const remLen = encodeRemainingLength(variableHeader.length + payload.length);
  return concatBytes(new Uint8Array([0x82]), remLen, variableHeader, payload);
}

function buildMqttPublishPacket(topic: string, message: string): Uint8Array<ArrayBuffer> {
  const variableHeader = encodeMqttString(topic);
  const payload = textEncoder.encode(message);
  const remLen = encodeRemainingLength(variableHeader.length + payload.length);
  return concatBytes(new Uint8Array([0x30]), remLen, variableHeader, payload);
}

const MQTT_PINGREQ_PACKET = new Uint8Array([0xc0, 0x00]);
const MQTT_DISCONNECT_PACKET = new Uint8Array([0xe0, 0x00]);

function validateRemoteSnapshot(raw: unknown): PlayerSnapshot | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Partial<PlayerSnapshot>;
  if (typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{4,48}$/.test(p.id)) return null;
  if (typeof p.name !== 'string') return null;
  if (
    typeof p.color !== 'number' ||
    !Number.isInteger(p.color) ||
    p.color < 0 ||
    p.color > 0xffffff
  ) {
    return null;
  }
  if (
    typeof p.x !== 'number' ||
    !Number.isFinite(p.x) ||
    typeof p.y !== 'number' ||
    !Number.isFinite(p.y) ||
    typeof p.z !== 'number' ||
    !Number.isFinite(p.z) ||
    typeof p.yaw !== 'number' ||
    !Number.isFinite(p.yaw)
  ) {
    return null;
  }
  const speed = typeof p.speed === 'number' && Number.isFinite(p.speed) ? clamp(p.speed, 0, 18) : 0;
  const grounded = typeof p.grounded === 'boolean' ? p.grounded : true;
  const name = sanitizeName(p.name) || 'Wanderer';

  return {
    id: p.id,
    name,
    color: p.color,
    x: clamp(p.x, -140, 140),
    y: clamp(p.y, -20, 60),
    z: clamp(p.z, -140, 140),
    yaw: p.yaw,
    speed,
    grounded,
  };
}

export class PublicLobbyController {
  private localPlayer: PlayerSnapshot;
  private connectionState: LobbyConnectionState = 'offline';
  private brokerIndex = 0;
  private socket: WebSocket | null = null;
  private rxBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  private remotePlayers = new Map<string, TrackedRemotePlayer>();

  private desiredConnected = false;
  private subscribed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private pruneTimer: number | null = null;
  private lastSentAt = 0;
  private lastSentSignature = '';
  private disposed = false;

  constructor(
    private readonly onPlayersChange: (players: PlayerSnapshot[]) => void,
    private readonly onStatusChange: (status: LobbyStatus) => void,
    initialName = loadSavedPlayerName()
  ) {
    const id = createSessionId();
    const hash = [...id].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 0);
    this.localPlayer = {
      id,
      name: sanitizeName(initialName) || 'Wanderer',
      color: colorFromHue(hash % 360),
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      grounded: true,
    };

    window.addEventListener('pagehide', this.handlePageUnload);
    window.addEventListener('beforeunload', this.handlePageUnload);
  }

  public getLocalPlayer(): PlayerSnapshot {
    return { ...this.localPlayer };
  }

  public setPlayerName(name: string): void {
    const clean = sanitizeName(name) || 'Wanderer';
    if (clean === this.localPlayer.name) return;
    this.localPlayer = { ...this.localPlayer, name: clean };
    this.sendLocalState(true);
  }

  public connect(): void {
    if (this.disposed) return;
    this.desiredConnected = true;
    this.clearReconnectTimer();
    this.startPruneLoop();

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.openSocket();
  }

  public goOffline(): void {
    this.desiredConnected = false;
    this.clearReconnectTimer();
    this.publishLeavePacket();
    this.teardownSocket(true);
    this.remotePlayers.clear();
    this.connectionState = 'offline';
    this.onPlayersChange([]);
    this.notifyStatus();
  }

  public updateLocalState(
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    grounded: boolean
  ): void {
    this.localPlayer = {
      ...this.localPlayer,
      x: roundCoord(x),
      y: roundCoord(y),
      z: roundCoord(z),
      yaw: roundCoord(yaw),
      speed: Math.round(speed * 100) / 100,
      grounded,
    };
    if (!this.subscribed) return;

    const now = performance.now();
    const sig = `${this.localPlayer.x}|${this.localPlayer.y}|${this.localPlayer.z}|${Math.round(yaw * 50)}|${grounded ? 1 : 0}|${speed > 0.25 ? Math.round(speed * 2) : 0}`;
    const moved = sig !== this.lastSentSignature;

    if ((moved && now - this.lastSentAt >= MOVE_INTERVAL_MS) || now - this.lastSentAt >= HEARTBEAT_MS) {
      this.sendLocalState(false, sig);
    }
  }

  public close(): void {
    this.disposed = true;
    window.removeEventListener('pagehide', this.handlePageUnload);
    window.removeEventListener('beforeunload', this.handlePageUnload);
    this.stopPruneLoop();
    this.goOffline();
  }

  private handlePageUnload = () => {
    this.publishLeavePacket();
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(MQTT_DISCONNECT_PACKET);
      } catch {
        // Ignore errors during tab teardown
      }
    }
  };

  private openSocket(): void {
    if (this.disposed || !this.desiredConnected) return;

    const endpoint = BROKER_ENDPOINTS[this.brokerIndex % BROKER_ENDPOINTS.length];
    this.connectionState = this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting';
    this.subscribed = false;
    this.rxBuffer = new Uint8Array(0);
    this.notifyStatus();

    let ws: WebSocket;
    try {
      ws = new WebSocket(endpoint.url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.socket = ws;

    ws.onopen = () => {
      if (this.socket !== ws || this.disposed) {
        ws.close();
        return;
      }
      const clientId = `tc_${this.localPlayer.id}`;
      const willTopic = `${LOBBY_TOPIC_ROOT}/leave/${this.localPlayer.id}`;
      const willMsg = JSON.stringify({ id: this.localPlayer.id });
      ws.send(buildMqttConnectPacket(clientId, willTopic, willMsg));
    };

    ws.onmessage = (event) => {
      if (this.socket !== ws || this.disposed) return;
      if (!(event.data instanceof ArrayBuffer)) return;
      this.ingestBytes(new Uint8Array(event.data));
    };

    ws.onerror = () => {
      // onclose handles reconnect transition cleanly
    };

    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.teardownSocket(false);
      if (this.desiredConnected && !this.disposed) {
        this.scheduleReconnect();
      }
    };
  }

  private teardownSocket(sendDisconnect: boolean): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.subscribed = false;
    const ws = this.socket;
    this.socket = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          if (sendDisconnect) ws.send(MQTT_DISCONNECT_PACKET);
          ws.close();
        } catch {
          // Ignore socket close failure
        }
      } else if (ws.readyState === WebSocket.CONNECTING) {
        try {
          ws.close();
        } catch {
          // Ignore
        }
      }
    }
  }

  private scheduleReconnect(): void {
    if (!this.desiredConnected || this.disposed || this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    if (this.reconnectAttempts % 2 === 0) {
      this.brokerIndex = (this.brokerIndex + 1) % BROKER_ENDPOINTS.length;
    }
    this.connectionState = 'reconnecting';
    this.notifyStatus();
    const delayMs = Math.min(8000, 1200 * Math.pow(1.6, Math.min(this.reconnectAttempts - 1, 5)));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private startPruneLoop(): void {
    if (this.pruneTimer !== null) return;
    this.pruneTimer = window.setInterval(() => {
      const now = performance.now();
      let changed = false;
      for (const [id, entry] of this.remotePlayers) {
        if (now - entry.lastSeenAt > PEER_TTL_MS) {
          this.remotePlayers.delete(id);
          changed = true;
        }
      }
      if (changed) {
        this.emitPlayers();
      }
    }, 1000);
  }

  private stopPruneLoop(): void {
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
  }

  private ingestBytes(chunk: Uint8Array): void {
    this.rxBuffer = concatBytes(this.rxBuffer, chunk);

    while (this.rxBuffer.length >= 2) {
      const header = this.rxBuffer[0];
      let multiplier = 1;
      let remLen = 0;
      let lenBytes = 0;
      let incompleteHeader = false;

      for (let i = 1; i < Math.min(this.rxBuffer.length, 5); i++) {
        const byte = this.rxBuffer[i];
        remLen += (byte & 0x7f) * multiplier;
        lenBytes++;
        if ((byte & 0x80) === 0) break;
        multiplier *= 128;
        if (i === this.rxBuffer.length - 1) {
          incompleteHeader = true;
        }
      }

      if (incompleteHeader || lenBytes === 0) break;
      const totalPacketLen = 1 + lenBytes + remLen;
      if (this.rxBuffer.length < totalPacketLen) break;

      const body = this.rxBuffer.subarray(1 + lenBytes, totalPacketLen);
      this.rxBuffer = this.rxBuffer.slice(totalPacketLen);
      this.handleMqttPacket(header, body);
    }
  }

  private handleMqttPacket(header: number, body: Uint8Array): void {
    const packetType = (header >> 4) & 0x0f;

    if (packetType === 2) {
      // CONNACK
      if (body.length >= 2 && body[1] === 0 && this.socket?.readyState === WebSocket.OPEN) {
        this.reconnectAttempts = 0;
        this.socket.send(buildMqttSubscribePacket(1, `${LOBBY_TOPIC_ROOT}/#`));
        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(MQTT_PINGREQ_PACKET);
          }
        }, PING_INTERVAL_MS);
      } else {
        this.teardownSocket(false);
        this.scheduleReconnect();
      }
      return;
    }

    if (packetType === 9) {
      // SUBACK
      this.subscribed = true;
      this.connectionState = 'connected';
      this.sendLocalState(true);
      this.notifyStatus();
      return;
    }

    if (packetType === 3) {
      // PUBLISH
      if (body.length < 2) return;
      const topicLen = (body[0] << 8) | body[1];
      let offset = 2 + topicLen;
      if (offset > body.length) return;
      const topic = textDecoder.decode(body.subarray(2, offset));
      const qos = (header >> 1) & 0x03;
      if (qos > 0) offset += 2;
      if (offset > body.length) return;
      const payloadStr = textDecoder.decode(body.subarray(offset));
      this.handleLobbyMessage(topic, payloadStr);
    }
  }

  private handleLobbyMessage(topic: string, payloadStr: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(payloadStr);
    } catch {
      return;
    }

    if (topic.startsWith(`${LOBBY_TOPIC_ROOT}/leave/`)) {
      if (typeof parsed === 'object' && parsed !== null && 'id' in parsed && typeof parsed.id === 'string') {
        if (this.remotePlayers.delete(parsed.id)) {
          this.emitPlayers();
        }
      }
      return;
    }

    if (!topic.startsWith(`${LOBBY_TOPIC_ROOT}/state/`)) return;

    const snapshot = validateRemoteSnapshot(parsed);
    if (!snapshot || snapshot.id === this.localPlayer.id) return;

    if (!this.remotePlayers.has(snapshot.id) && this.remotePlayers.size >= MAX_REMOTE_PLAYERS) {
      return;
    }

    const hadPlayer = this.remotePlayers.has(snapshot.id);
    this.remotePlayers.set(snapshot.id, {
      snapshot,
      lastSeenAt: performance.now(),
    });
    if (!hadPlayer) {
      // Newly appeared peer: share our own position promptly within rate limit
      this.sendLocalState(false);
    }
    this.emitPlayers();
  }

  private sendLocalState(force: boolean, signature?: string): void {
    if (!this.subscribed || this.socket?.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (!force && now - this.lastSentAt < MOVE_INTERVAL_MS) return;

    this.lastSentAt = now;
    if (signature) this.lastSentSignature = signature;

    const topic = `${LOBBY_TOPIC_ROOT}/state/${this.localPlayer.id}`;
    const payload = JSON.stringify(this.localPlayer);
    try {
      this.socket.send(buildMqttPublishPacket(topic, payload));
    } catch {
      // Closed socket triggers reconnect handler
    }
  }

  private publishLeavePacket(): void {
    if (!this.subscribed || this.socket?.readyState !== WebSocket.OPEN) return;
    const topic = `${LOBBY_TOPIC_ROOT}/leave/${this.localPlayer.id}`;
    try {
      this.socket.send(buildMqttPublishPacket(topic, JSON.stringify({ id: this.localPlayer.id })));
    } catch {
      // Ignore leave error on closing socket
    }
  }

  private emitPlayers(): void {
    const list = [...this.remotePlayers.values()].map((entry) => entry.snapshot);
    this.onPlayersChange(list);
    this.notifyStatus();
  }

  private notifyStatus(): void {
    const endpoint = BROKER_ENDPOINTS[this.brokerIndex % BROKER_ENDPOINTS.length];
    this.onStatusChange({
      state: this.connectionState,
      playerCount: this.connectionState === 'offline' ? 1 : 1 + this.remotePlayers.size,
      brokerLabel: endpoint.label,
    });
  }
}

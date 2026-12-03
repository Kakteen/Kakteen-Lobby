export interface PlayerSnapshot {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface PeerRoomStatus {
  role: 'offline' | 'host' | 'guest';
  connectedPeers: number;
  playerCount: number;
}

interface PeerLink {
  connection: RTCPeerConnection;
  channel: RTCDataChannel | null;
}

interface SignalMessage {
  version: 1;
  roomId: string;
  peerId: string;
  description: {
    type: 'offer' | 'answer';
    sdp: string;
  };
}

const DATA_CHANNEL_NAME = 'courtyard-players';
const MAX_PLAYERS = 16;
const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function colorFromHue(hue: number): number {
  const saturation = 0.78;
  const lightness = 0.64;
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

function createPlayer(name: string): PlayerSnapshot {
  const id = createId();
  const hash = [...id].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
  return { id, name, color: colorFromHue(hash % 360), x: 0, y: 0, z: 0, yaw: 0 };
}

function parseSignal(value: string, type: 'offer' | 'answer'): SignalMessage {
  if (value.length > 200_000) {
    throw new Error('That connection code is too large.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('Connection code must be valid JSON.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('version' in parsed) ||
    parsed.version !== 1 ||
    !('roomId' in parsed) ||
    typeof parsed.roomId !== 'string' ||
    !('peerId' in parsed) ||
    typeof parsed.peerId !== 'string' ||
    !('description' in parsed) ||
    typeof parsed.description !== 'object' ||
    parsed.description === null ||
    !('type' in parsed.description) ||
    parsed.description.type !== type ||
    !('sdp' in parsed.description) ||
    typeof parsed.description.sdp !== 'string'
  ) {
    throw new Error(`This is not a valid player ${type} code.`);
  }
  return parsed as SignalMessage;
}

function waitForIceGathering(connection: RTCPeerConnection): Promise<void> {
  if (connection.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Network setup timed out while gathering connection details.'));
    }, 25_000);
    const onStateChange = () => {
      if (connection.iceGatheringState === 'complete') {
        cleanup();
        resolve();
      }
    };
    const onConnectionStateChange = () => {
      if (
        connection.connectionState === 'closed' ||
        connection.connectionState === 'failed'
      ) {
        cleanup();
        reject(new Error('Network setup was interrupted. Try creating a fresh connection code.'));
      }
    };
    const cleanup = () => {
      window.clearTimeout(timeout);
      connection.removeEventListener('icegatheringstatechange', onStateChange);
      connection.removeEventListener('connectionstatechange', onConnectionStateChange);
    };
    connection.addEventListener('icegatheringstatechange', onStateChange);
    connection.addEventListener('connectionstatechange', onConnectionStateChange);
    onStateChange();
    onConnectionStateChange();
  });
}

function parsePacket(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function isPlayerSnapshot(value: unknown): value is PlayerSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const player = value as Partial<PlayerSnapshot>;
  return (
    typeof player.id === 'string' &&
    typeof player.name === 'string' &&
    player.name.length <= 24 &&
    typeof player.color === 'number' &&
    Number.isInteger(player.color) &&
    player.color >= 0 &&
    player.color <= 0xffffff &&
    typeof player.x === 'number' &&
    Number.isFinite(player.x) &&
    typeof player.y === 'number' &&
    Number.isFinite(player.y) &&
    typeof player.z === 'number' &&
    Number.isFinite(player.z) &&
    typeof player.yaw === 'number' &&
    Number.isFinite(player.yaw)
  );
}

export class PeerRoomController {
  private localPlayer: PlayerSnapshot;
  private roomId: string | null = null;
  private role: PeerRoomStatus['role'] = 'offline';
  private readonly pendingAnswers = new Map<string, RTCPeerConnection>();
  private readonly links = new Map<string, PeerLink>();
  private readonly remotePlayers = new Map<string, PlayerSnapshot>();
  private lastSentAt = 0;

  constructor(
    private readonly onPlayersChange: (players: PlayerSnapshot[]) => void,
    private readonly onStatusChange: (status: PeerRoomStatus) => void,
    name = 'Wanderer'
  ) {
    this.localPlayer = createPlayer(name);
  }

  setPlayerName(name: string): void {
    const cleanName = name.trim().slice(0, 24) || 'Wanderer';
    this.localPlayer = { ...this.localPlayer, name: cleanName };
    this.publishRoster();
    this.sendLocalState();
  }

  async createInvite(): Promise<string> {
    if (this.role !== 'host') {
      this.closeConnections();
      this.role = 'host';
      this.roomId = createId();
      this.notifyStatus();
    }

    if (this.links.size >= MAX_PLAYERS - 1) {
      throw new Error(`A room can have up to ${MAX_PLAYERS} players.`);
    }

    const roomId = this.roomId;
    if (!roomId) throw new Error('Could not create a multiplayer room.');
    const peerId = createId();
    const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: PeerLink = { connection, channel: null };
    this.links.set(peerId, link);
    this.attachHostChannel(peerId, link, connection.createDataChannel(DATA_CHANNEL_NAME));
    this.watchConnection(peerId, link);

    try {
      await connection.setLocalDescription(await connection.createOffer());
      await waitForIceGathering(connection);
      const description = connection.localDescription;
      if (!description?.sdp) throw new Error('The browser did not create an invitation.');
      this.pendingAnswers.set(peerId, connection);
      return JSON.stringify({
        version: 1,
        roomId,
        peerId,
        description: { type: 'offer', sdp: description.sdp },
      } satisfies SignalMessage);
    } catch (error) {
      this.dropPeer(peerId);
      throw error;
    }
  }

  async acceptAnswer(value: string): Promise<void> {
    const answer = parseSignal(value, 'answer');
    if (answer.roomId !== this.roomId || this.role !== 'host') {
      throw new Error('This answer belongs to a different room.');
    }
    const connection = this.pendingAnswers.get(answer.peerId);
    if (!connection) {
      throw new Error('No pending invitation matches this answer. Create a fresh invitation.');
    }
    await connection.setRemoteDescription(answer.description);
    this.pendingAnswers.delete(answer.peerId);
    this.notifyStatus();
  }

  async joinWithInvite(value: string): Promise<string> {
    const invite = parseSignal(value, 'offer');
    this.closeConnections();
    this.role = 'guest';
    this.roomId = invite.roomId;
    this.localPlayer = { ...this.localPlayer, id: invite.peerId };
    this.notifyStatus();

    const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: PeerLink = { connection, channel: null };
    this.links.set(invite.peerId, link);
    connection.ondatachannel = (event) => {
      this.attachGuestChannel(invite.peerId, link, event.channel);
    };
    this.watchConnection(invite.peerId, link);

    try {
      await connection.setRemoteDescription(invite.description);
      await connection.setLocalDescription(await connection.createAnswer());
      await waitForIceGathering(connection);
      const description = connection.localDescription;
      if (!description?.sdp) throw new Error('The browser did not create an answer.');
      return JSON.stringify({
        version: 1,
        roomId: invite.roomId,
        peerId: invite.peerId,
        description: { type: 'answer', sdp: description.sdp },
      } satisfies SignalMessage);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  updateLocalPosition(x: number, y: number, z: number, yaw: number): void {
    this.localPlayer = { ...this.localPlayer, x, y, z, yaw };
    const now = performance.now();
    if (now - this.lastSentAt < 100) return;
    this.lastSentAt = now;
    this.sendLocalState();
  }

  close(): void {
    this.closeConnections();
    this.role = 'offline';
    this.roomId = null;
    this.localPlayer = createPlayer(this.localPlayer.name);
    this.onPlayersChange([]);
    this.notifyStatus();
  }

  private closeConnections(): void {
    for (const connection of this.pendingAnswers.values()) connection.close();
    this.pendingAnswers.clear();
    for (const link of this.links.values()) {
      link.channel?.close();
      link.connection.close();
    }
    this.links.clear();
    this.remotePlayers.clear();
    this.onPlayersChange([]);
  }

  private watchConnection(peerId: string, link: PeerLink): void {
    link.connection.onconnectionstatechange = () => {
      if (
        link.connection.connectionState === 'failed' ||
        link.connection.connectionState === 'closed'
      ) {
        this.dropPeer(peerId);
      }
      this.notifyStatus();
    };
  }

  private attachHostChannel(peerId: string, link: PeerLink, channel: RTCDataChannel): void {
    link.channel = channel;
    channel.onopen = () => {
      this.publishRoster();
      this.notifyStatus();
    };
    channel.onmessage = (event) => {
      const packet = parsePacket(String(event.data));
      if (
        typeof packet === 'object' &&
        packet !== null &&
        'type' in packet &&
        packet.type === 'state' &&
        'player' in packet &&
        isPlayerSnapshot(packet.player) &&
        packet.player.id === peerId
      ) {
        this.remotePlayers.set(peerId, packet.player);
        this.publishRoster();
      }
    };
    channel.onclose = () => this.dropPeer(peerId);
    if (channel.readyState === 'open') channel.onopen(new Event('open'));
  }

  private attachGuestChannel(peerId: string, link: PeerLink, channel: RTCDataChannel): void {
    link.channel = channel;
    channel.onopen = () => {
      this.sendLocalState();
      this.notifyStatus();
    };
    channel.onmessage = (event) => {
      const packet = parsePacket(String(event.data));
      if (
        typeof packet !== 'object' ||
        packet === null ||
        !('type' in packet) ||
        packet.type !== 'roster' ||
        !('players' in packet) ||
        !Array.isArray(packet.players)
      ) {
        return;
      }
      const players = packet.players.filter(isPlayerSnapshot).slice(0, MAX_PLAYERS);
      this.remotePlayers.clear();
      for (const player of players) {
        if (player.id !== this.localPlayer.id) this.remotePlayers.set(player.id, player);
      }
      this.onPlayersChange([...this.remotePlayers.values()]);
      this.notifyStatus();
    };
    channel.onclose = () => this.dropPeer(peerId);
    if (channel.readyState === 'open') channel.onopen(new Event('open'));
  }

  private sendLocalState(): void {
    if (this.role === 'host') {
      this.publishRoster();
      return;
    }
    if (this.role !== 'guest') return;
    const hostLink = this.links.values().next().value as PeerLink | undefined;
    if (hostLink?.channel?.readyState === 'open') {
      hostLink.channel.send(JSON.stringify({ type: 'state', player: this.localPlayer }));
    }
  }

  private publishRoster(): void {
    if (this.role === 'host') {
      const players = [this.localPlayer, ...this.remotePlayers.values()];
      const message = JSON.stringify({ type: 'roster', players });
      for (const link of this.links.values()) {
        if (link.channel?.readyState === 'open') link.channel.send(message);
      }
      this.onPlayersChange([...this.remotePlayers.values()]);
    }
    this.notifyStatus();
  }

  private dropPeer(peerId: string): void {
    const link = this.links.get(peerId);
    if (!link) return;
    this.links.delete(peerId);
    this.pendingAnswers.delete(peerId);
    link.channel?.close();
    link.connection.close();
    this.remotePlayers.delete(peerId);
    if (this.role === 'host') this.publishRoster();
    else {
      this.remotePlayers.clear();
      this.onPlayersChange([...this.remotePlayers.values()]);
      this.notifyStatus();
    }
  }

  private notifyStatus(): void {
    const connectedPeers = [...this.links.values()].filter(
      (link) => link.channel?.readyState === 'open'
    ).length;
    this.onStatusChange({
      role: this.role,
      connectedPeers,
      playerCount:
        this.role === 'host'
          ? connectedPeers + 1
          : this.role === 'guest'
            ? this.remotePlayers.size + 1
            : 1,
    });
  }
}

// One WebRTC link between the host and one guest (the host keeps one per guest,
// a star). Connection setup messages travel through the Game Hub page, which
// stores them with prop_hunt_signal. If no direct link opens within
// WEBRTC_TIMEOUT_MS, the host moves that guest to the Game Hub relay.
//
// Every message carries a random epoch per attempt, so a reloaded frame or a
// stale answer never mixes with a newer connection.
import { WEBRTC_TIMEOUT_MS } from '../shared/constants';

export interface Setup {
  kind: 'ready' | 'offer' | 'answer' | 'relay' | 'relay-ready';
  from: string;
  to?: string;
  sdp?: string;
  candidates?: RTCIceCandidateInit[];
}

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
const MAX_PACKET = 32000;
const MAX_CANDIDATES = 24;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isSetup(value: unknown): value is Setup {
  const m = value as Setup;
  return !!m && typeof m === 'object' && typeof m.from === 'string' && UUID.test(m.from)
    && ['ready', 'offer', 'answer', 'relay', 'relay-ready'].includes(m.kind)
    && (m.to === undefined || (typeof m.to === 'string' && UUID.test(m.to)));
}

export interface PeerLinkEvents {
  /** Direct channels or the relay are usable. Fires again after a reconnect. */
  open(relayed: boolean): void;
  /** The link stopped working (it may come back). */
  close(): void;
  packet(data: unknown): void;
  status(text: string): void;
}

export class PeerLink {
  /** This side's current attempt. Guests keep one for the life of the page. */
  epoch = crypto.randomUUID();
  /** Host: the guest attempt being served. Guest: the host offer accepted. */
  remote = '';
  relayed = false;
  opened = false;
  on: Partial<PeerLinkEvents> = {};
  private connection?: RTCPeerConnection;
  private state?: RTCDataChannel;
  private events?: RTCDataChannel;
  private relayEpoch = '';
  private relayLane = false;
  private remoteCandidates = new Set<string>();
  private queue = Promise.resolve();
  private fallbackTimer = 0;
  private ended = false;

  constructor(
    readonly isHost: boolean,
    private signal: (message: Setup) => void,
    private wantRelay: () => void,
    /** Host: the one epoch stamped on the shared relay lane, the same for every guest. */
    private laneEpoch = '',
  ) {
    if (!isHost) this.signal({ kind: 'ready', from: this.epoch });
  }

  /** The hub's relay lanes for this link are joined (true) or lost (false). */
  setRelayLane(open: boolean) {
    this.relayLane = open;
    if (open) this.negotiateRelay();
    else if (this.relayed && this.opened) { this.opened = false; this.on.close?.(); }
  }

  /** Relay epoch to stamp on relay packets this side sends. */
  get relayStamp() { return this.isHost ? this.relayEpoch : this.epoch; }
  /** Relay epoch expected on packets from the other side. */
  get relayExpect() { return this.isHost ? this.remote : this.relayEpoch; }

  receive(message: Setup) {
    this.queue = this.queue.then(() => this.handle(message)).catch(() => {
      if (this.isHost) this.requestRelay();
      else this.on.status?.('Waiting for the host to try the Game Hub relay…');
    });
  }

  private async handle(message: Setup) {
    if (this.ended) return;
    if (this.isHost) {
      if (message.from !== this.remote) {
        // A new guest attempt (first contact, or the guest's frame reloaded).
        if (message.kind !== 'ready' && message.kind !== 'answer' && message.kind !== 'relay-ready') return;
        this.restart(message.from);
        const pc = this.makeConnection();
        this.bind(pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 }), 'state', pc);
        this.bind(pc.createDataChannel('events'), 'events', pc);
        await this.describe(pc, 'offer', this.epoch, message.from);
      } else if (message.kind === 'relay-ready' && message.to === this.relayEpoch && this.relayLane) {
        this.relayed = true;
        this.markOpen();
      } else if (message.kind === 'answer' && message.to === this.epoch && message.sdp && this.connection) {
        const pc = this.connection;
        if (pc.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp: message.sdp });
        await this.addCandidates(pc, message);
      }
      return;
    }
    if (message.kind === 'relay' && message.to === this.epoch) {
      if (this.relayEpoch === message.from) return;
      this.closeConnection();
      this.relayEpoch = message.from;
      this.relayed = false;
      if (this.opened) { this.opened = false; this.on.close?.(); }
      this.on.status?.('Connecting through the Game Hub relay…');
      this.wantRelay();
      this.negotiateRelay();
    } else if (message.kind === 'offer' && message.to === this.epoch && message.sdp) {
      if (this.remote === message.from) {
        if (this.connection) await this.addCandidates(this.connection, message);
        return;
      }
      this.remote = message.from;
      this.relayEpoch = '';
      this.relayed = false;
      if (this.opened) { this.opened = false; this.on.close?.(); }
      const pc = this.makeConnection();
      pc.ondatachannel = ({ channel }) => {
        if (this.connection === pc && (channel.label === 'state' || channel.label === 'events')) this.bind(channel, channel.label, pc);
        else channel.close();
      };
      await pc.setRemoteDescription({ type: 'offer', sdp: message.sdp });
      await this.addCandidates(pc, message);
      await this.describe(pc, 'answer', this.epoch, message.from);
    }
  }

  private restart(remote: string) {
    if (this.opened) { this.opened = false; this.on.close?.(); }
    this.remote = remote;
    this.epoch = crypto.randomUUID();
    this.relayEpoch = '';
    this.relayed = false;
    clearTimeout(this.fallbackTimer);
    const epoch = this.epoch;
    this.fallbackTimer = window.setTimeout(() => { if (this.epoch === epoch && !this.opened) this.requestRelay(); }, WEBRTC_TIMEOUT_MS);
  }

  private makeConnection() {
    this.closeConnection();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.connection = pc;
    pc.onconnectionstatechange = () => {
      if (this.connection !== pc || this.ended) return;
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.on.status?.('Connection interrupted. Reconnecting…');
        if (this.isHost) {
          clearTimeout(this.fallbackTimer);
          const epoch = this.epoch;
          this.fallbackTimer = window.setTimeout(() => {
            if (this.epoch === epoch && this.connection === pc && pc.connectionState !== 'connected') this.requestRelay();
          }, pc.connectionState === 'failed' ? 0 : 5000);
        }
      } else if (pc.connectionState === 'connected') {
        this.on.status?.('');
      }
    };
    return pc;
  }

  private closeConnection() {
    this.connection?.close();
    this.connection = undefined;
    this.state = undefined;
    this.events = undefined;
    this.remoteCandidates.clear();
  }

  private bind(channel: RTCDataChannel, label: 'state' | 'events', pc: RTCPeerConnection) {
    if (label === 'state') this.state = channel; else this.events = channel;
    channel.onopen = () => {
      if (this.ended || this.connection !== pc || this.relayed) return;
      if (this.state?.readyState === 'open' && this.events?.readyState === 'open') {
        clearTimeout(this.fallbackTimer);
        this.markOpen();
      }
    };
    channel.onclose = () => {
      if (this.connection === pc && !this.relayed && this.opened) { this.opened = false; this.on.close?.(); }
    };
    channel.onmessage = event => {
      if (this.ended || this.relayed || this.connection !== pc || typeof event.data !== 'string' || event.data.length > MAX_PACKET) return;
      let data: unknown;
      try { data = JSON.parse(event.data); } catch { return; }
      this.on.packet?.(data);
    };
  }

  private markOpen() {
    this.on.status?.('');
    if (!this.opened) { this.opened = true; this.on.open?.(this.relayed); }
  }

  /** Host: give up on WebRTC for this guest and use the relay. */
  requestRelay() {
    if (!this.isHost || this.ended || !this.remote || this.relayEpoch) return;
    clearTimeout(this.fallbackTimer);
    this.closeConnection();
    if (this.opened) { this.opened = false; this.on.close?.(); }
    this.relayEpoch = this.laneEpoch || crypto.randomUUID();
    this.on.status?.('Connecting through the Game Hub relay…');
    this.wantRelay();
    this.negotiateRelay();
  }

  private negotiateRelay() {
    if (this.ended || !this.relayLane || !this.relayEpoch) return;
    if (this.isHost) {
      if (!this.relayed) this.signal({ kind: 'relay', from: this.relayEpoch, to: this.remote });
    } else {
      this.signal({ kind: 'relay-ready', from: this.epoch, to: this.relayEpoch });
      this.relayed = true;
      this.markOpen();
    }
  }

  /** A packet that arrived on the relay lane, already matched to this link. */
  relayPacket(data: unknown) {
    if (!this.ended && this.relayed) this.on.packet?.(data);
  }

  private async describe(pc: RTCPeerConnection, kind: 'offer' | 'answer', from: string, to: string) {
    const description = kind === 'offer' ? await pc.createOffer() : await pc.createAnswer();
    if (this.connection !== pc || this.ended) return;
    const candidates: RTCIceCandidateInit[] = [];
    let published = false;
    let flushTimer = 0;
    const publish = () => {
      flushTimer = 0;
      if (!published || this.connection !== pc || this.ended) return;
      this.signal({ kind, from, to, sdp: pc.localDescription?.sdp ?? description.sdp, candidates: [...candidates] });
    };
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || this.connection !== pc || candidates.length >= MAX_CANDIDATES) return;
      candidates.push(candidate.toJSON());
      if (!flushTimer) flushTimer = window.setTimeout(publish, 100);
    };
    await pc.setLocalDescription(description);
    published = true;
    clearTimeout(flushTimer);
    publish();
  }

  private async addCandidates(pc: RTCPeerConnection, message: Setup) {
    if (!Array.isArray(message.candidates)) return;
    for (const candidate of message.candidates.slice(0, MAX_CANDIDATES)) {
      if (this.connection !== pc || this.ended) return;
      if (!candidate || typeof candidate.candidate !== 'string' || candidate.candidate.length > 1024) continue;
      const key = candidate.candidate;
      if (this.remoteCandidates.has(key) || pc.remoteDescription?.sdp.includes(key)) continue;
      this.remoteCandidates.add(key);
      try { await pc.addIceCandidate(candidate); } catch { /* An interface vanished while gathering. */ }
    }
  }

  /** Direct send. Returns false when the direct channel cannot take it (relay links send elsewhere). */
  send(data: object, reliable: boolean) {
    const channel = reliable ? this.events : this.state;
    if (this.relayed || channel?.readyState !== 'open') return false;
    if (!reliable && channel.bufferedAmount > MAX_PACKET) return false; // latest-wins: drop when backed up
    const text = JSON.stringify(data);
    if (text.length > MAX_PACKET) return false;
    try { channel.send(text); } catch { return false; }
    return true;
  }

  close() {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.fallbackTimer);
    this.closeConnection();
  }
}

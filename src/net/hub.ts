// Game Hub launch: the hub page opens this game in an iframe with
// #game-hub=<launch id>&parent=<hub origin>, answers our ready message with a
// MessagePort, and from then on carries connection setup (prop_hunt_signal),
// roster changes, relay packets and the end of the lobby over that port.
//
// Port messages, hub -> game:
//   prop-hunt-connect {launch, host, self, hostId, members}   (window message, carries the port)
//   roster {members: [{id, name}]}        current lobby members
//   signal {peer, message}                setup message from that member
//   relay-open {peers}  relay-wait        Realtime lanes joined / lost
//   relay-packet {peer, envelope}         relay packet from that member's lane
//   ended {message}  error {message}
// game -> hub:
//   signal {peer, message}  relay-start  relay-packet {envelope}  exit
import { MAX_PACKET_CHARS, MAX_PLAYERS, RELAY_HZ } from '../shared/constants';
import type { RosterEntry } from '../shared/types';
import { isSetup, PeerLink, type Setup } from './peers';
import type { Transport, TransportEvents } from './transport';

const PUBLISHED_HUB = 'https://kumori1313.github.io';
const LOCAL_HUBS = ['http://127.0.0.1:5173', 'http://127.0.0.1:4175'];
const HANDSHAKE_MS = 12000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface Member { id: string; name: string }
export interface Launch { launch: string; host: boolean; self: string; hostId: string; members: Member[] }

/** Packets between game transports. `m` wraps a game message; `r` tells a guest its seat and the roster. */
type Wire = { k: 'm'; d: unknown } | { k: 'r'; seat: number; roster: RosterEntry[] };
/** The host's shared relay lane: the latest relay snapshot plus queued messages for relayed guests. */
type LanePacket = { k: 'b'; s?: unknown; d?: { to: string; w: Wire }[] };

export function hubUrl(): string {
  const parent = new URLSearchParams(location.hash.slice(1)).get('parent');
  if (location.hostname === '127.0.0.1' && parent === 'http://127.0.0.1:4175') return parent + '/game-hub/';
  if (import.meta.env.DEV) return 'http://127.0.0.1:5173/game-hub/';
  return location.hostname === 'vortezler.github.io' ? 'https://kumori1313.github.io/game-hub/' : '/game-hub/';
}

export function inHubFrame() {
  return window.parent !== window && new URLSearchParams(location.hash.slice(1)).has('game-hub');
}

/** After leaving: inside the hub the hub removes this frame; opened directly, go to the hub. */
export function exitToHub() {
  if (!inHubFrame()) location.href = hubUrl() + '?game=prop-hunt';
}

export function cleanMembers(value: unknown): Member[] {
  if (!Array.isArray(value)) return [];
  const out: Member[] = [];
  for (const m of value.slice(0, MAX_PLAYERS)) {
    if (m && typeof m.id === 'string' && UUID.test(m.id) && !out.some(o => o.id === m.id)) {
      out.push({ id: m.id, name: String(m.name ?? 'Player').slice(0, 24) || 'Player' });
    }
  }
  return out;
}

export function allowedHubOrigins(hostname = location.hostname) {
  return [PUBLISHED_HUB, ...(hostname === '127.0.0.1' ? LOCAL_HUBS : [])];
}

export function connectHubLaunch(): Promise<Transport> | null {
  const params = new URLSearchParams(location.hash.slice(1));
  const launchParam = params.get('game-hub');
  if (!launchParam) return null;
  const launch: string = launchParam;
  const origin = params.get('parent') ?? '';
  const parent = window.parent !== window ? window.parent : (window.opener as Window | null);
  if (!parent || !allowedHubOrigins().includes(origin)) {
    return Promise.reject(new Error('Open the match from its Game Hub lobby.'));
  }
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', accept);
      reject(new Error('The lobby did not respond. Reopen the match from Game Hub.'));
    }, HANDSHAKE_MS);
    function accept(event: MessageEvent) {
      const d = event.data;
      if (event.origin !== origin || event.source !== parent || d?.type !== 'prop-hunt-connect' || d.launch !== launch
        || event.ports.length !== 1 || typeof d.host !== 'boolean'
        || typeof d.self !== 'string' || !UUID.test(d.self) || typeof d.hostId !== 'string' || !UUID.test(d.hostId)) return;
      clearTimeout(timer);
      window.removeEventListener('message', accept);
      resolve(new HubTransport(event.ports[0], {
        launch, host: d.host, self: d.self, hostId: d.hostId, members: cleanMembers(d.members),
      }));
    }
    window.addEventListener('message', accept);
    parent.postMessage({ type: 'prop-hunt-ready', launch }, origin);
  });
}

export class HubTransport implements Transport {
  readonly isHost: boolean;
  readonly hostSeat = 1;
  seat: number;
  roster: RosterEntry[] = [];
  on: Partial<TransportEvents> = {};
  private members: Member[];
  /** Host: user id -> seat, kept for the whole lobby so a returning player gets their seat back. */
  private seats = new Map<string, number>();
  /** Host: one link per guest. Guest: one link, keyed by the host's id. */
  private links = new Map<string, PeerLink>();
  private relayLanes = new Set<string>();
  private relayStarted = false;
  private laneEpoch = crypto.randomUUID();
  private laneSnapshot: unknown = null;
  private laneQueue: { to: string; w: Wire }[] = [];
  private laneTimer = 0;
  private slowTimer = 0;
  private closed = false;

  constructor(private port: MessagePort, private launch: Launch) {
    this.isHost = launch.host;
    this.members = launch.members;
    this.seat = this.isHost ? 1 : 0;
    port.onmessage = ({ data }) => this.fromHub(data);
    if (this.isHost) {
      this.seats.set(launch.self, 1);
      this.laneTimer = window.setInterval(() => this.flushLane(), 1000 / RELAY_HZ);
      queueMicrotask(() => this.updateRoster());
    } else {
      this.links.set(launch.hostId, this.makeLink(launch.hostId));
      this.slowTimer = window.setTimeout(() => {
        if (!this.seat && !this.closed) this.on.status?.('Still connecting. Make sure the host has the match open.');
      }, 25000);
    }
    addEventListener('pagehide', () => this.close());
  }

  // ------------------------------------------------------------- hub port

  private fromHub(data: { type?: string; [k: string]: unknown }) {
    if (this.closed || !data || typeof data !== 'object') return;
    switch (data.type) {
      case 'roster':
        this.members = cleanMembers(data.members);
        if (this.isHost) this.updateRoster();
        break;
      case 'signal': {
        const peer = String(data.peer ?? '');
        if (!isSetup(data.message)) return;
        if (this.isHost) {
          if (peer === this.launch.self || !this.members.some(m => m.id === peer)) return;
          let link = this.links.get(peer);
          if (!link) {
            if (!this.seatFor(peer)) return; // lobby full
            link = this.makeLink(peer);
            this.links.set(peer, link);
          }
          link.receive(data.message);
        } else if (peer === this.launch.hostId) {
          this.links.get(peer)?.receive(data.message);
        }
        break;
      }
      case 'relay-open': {
        const peers = Array.isArray(data.peers) ? data.peers.map(String) : [];
        this.relayLanes = new Set(peers);
        for (const [id, link] of this.links) link.setRelayLane(this.relayLanes.has(id));
        if ([...this.links.values()].every(l => !l.relayed || l.opened)) this.on.status?.('');
        break;
      }
      case 'relay-wait':
        this.relayLanes.clear();
        for (const link of this.links.values()) link.setRelayLane(false);
        if ([...this.links.values()].some(l => l.relayed)) this.on.status?.('Reconnecting to the Game Hub relay…');
        break;
      case 'relay-packet':
        this.fromLane(String(data.peer ?? ''), data.envelope);
        break;
      case 'ended':
        this.on.ended?.(String(data.message || 'The lobby ended.').slice(0, 200));
        this.close();
        break;
      case 'error':
        this.on.status?.('Game Hub could not exchange connection details. Check the lobby tab.');
        break;
    }
  }

  private makeLink(peer: string) {
    const link = new PeerLink(
      this.isHost,
      (message: Setup) => { if (!this.closed) this.port.postMessage({ type: 'signal', peer, message }); },
      () => {
        if (!this.relayStarted && !this.closed) { this.relayStarted = true; this.port.postMessage({ type: 'relay-start' }); }
      },
      this.isHost ? this.laneEpoch : '',
    );
    link.setRelayLane(this.relayLanes.has(peer));
    link.on.status = text => this.on.status?.(text);
    link.on.packet = data => this.fromPeer(peer, data);
    link.on.open = () => {
      if (!this.isHost) return;
      const seat = this.seats.get(peer);
      if (!seat) return;
      this.updateRoster();
      this.on.peer?.(seat, true);
    };
    link.on.close = () => {
      if (!this.isHost) return;
      const seat = this.seats.get(peer);
      this.updateRoster();
      if (seat) this.on.peer?.(seat, false);
    };
    return link;
  }

  // ------------------------------------------------------------- roster (host)

  private seatFor(id: string) {
    let seat = this.seats.get(id);
    if (seat) return seat;
    const used = new Set(this.seats.values());
    for (let s = 2; s <= MAX_PLAYERS; s++) if (!used.has(s)) { seat = s; break; }
    if (seat) this.seats.set(id, seat);
    return seat ?? 0;
  }

  private updateRoster() {
    if (!this.isHost || this.closed) return;
    // Members who left the lobby: drop their link (their seat number stays reserved).
    for (const [id, link] of [...this.links]) {
      if (this.members.some(m => m.id === id)) continue;
      const wasOpen = link.opened;
      link.close();
      this.links.delete(id);
      const seat = this.seats.get(id);
      if (wasOpen && seat) this.on.peer?.(seat, false);
    }
    const self = this.members.find(m => m.id === this.launch.self);
    const roster: RosterEntry[] = [{ seat: 1, name: self?.name ?? 'Host', connected: true }];
    for (const m of this.members) {
      if (m.id === this.launch.self) continue;
      const seat = this.seatFor(m.id);
      if (seat) roster.push({ seat, name: m.name, connected: !!this.links.get(m.id)?.opened });
    }
    roster.sort((a, b) => a.seat - b.seat);
    this.roster = roster;
    this.on.roster?.(roster.map(r => ({ ...r })));
    for (const [id, link] of this.links) {
      const seat = this.seats.get(id);
      if (seat && link.opened) this.deliver(id, { k: 'r', seat, roster }, true);
    }
  }

  // ------------------------------------------------------------- packets

  private fromPeer(peer: string, raw: unknown) {
    const wire = raw as Wire;
    if (!wire || typeof wire !== 'object') return;
    if (this.isHost) {
      const seat = this.seats.get(peer);
      if (seat && wire.k === 'm') this.on.message?.(seat, wire.d);
      return;
    }
    if (wire.k === 'r') {
      if (!Number.isInteger(wire.seat) || wire.seat < 2 || wire.seat > MAX_PLAYERS || !Array.isArray(wire.roster)) return;
      const first = !this.seat;
      this.seat = wire.seat;
      this.roster = wire.roster.slice(0, MAX_PLAYERS).map(r => ({
        seat: Number(r.seat), name: String(r.name).slice(0, 24), connected: !!r.connected,
      }));
      if (first) { clearTimeout(this.slowTimer); this.on.status?.(''); }
      this.on.roster?.(this.roster.map(r => ({ ...r })));
    } else if (wire.k === 'm') {
      this.on.message?.(this.hostSeat, wire.d);
    }
  }

  private fromLane(peer: string, envelope: unknown) {
    const env = envelope as { epoch?: string; packet?: unknown };
    if (!env || typeof env.epoch !== 'string') return;
    const link = this.links.get(peer);
    if (!link?.relayed || env.epoch !== link.relayExpect) return;
    if (this.isHost) { link.relayPacket(env.packet); return; }
    const lane = env.packet as LanePacket;
    if (!lane || lane.k !== 'b') return;
    for (const item of Array.isArray(lane.d) ? lane.d : []) {
      if (item?.to === this.launch.self) link.relayPacket(item.w);
    }
    if (lane.s && this.seat) link.relayPacket({ k: 'm', d: lane.s } satisfies Wire);
  }

  /** Send one wire packet to a member, directly or through the relay. */
  private deliver(id: string, wire: Wire, reliable: boolean) {
    const link = this.links.get(id);
    if (!link || !link.opened) return;
    if (!link.relayed) { link.send(wire, reliable); return; }
    if (this.isHost) {
      if (!reliable) return; // lossy state for relayed guests rides in the shared snapshot
      // Replace an older roster packet for the same guest instead of queueing both.
      if (wire.k === 'r') this.laneQueue = this.laneQueue.filter(q => !(q.to === id && q.w.k === 'r'));
      this.laneQueue.push({ to: id, w: wire });
    } else {
      this.port.postMessage({ type: 'relay-packet', envelope: { epoch: link.relayStamp, packet: wire } });
    }
  }

  /** Host: at most RELAY_HZ packets on the shared lane, each under MAX_PACKET_CHARS. */
  private flushLane() {
    if (this.closed || (!this.laneSnapshot && !this.laneQueue.length)) return;
    if (![...this.links.values()].some(l => l.relayed && l.opened)) { this.laneSnapshot = null; this.laneQueue = []; return; }
    const packet: LanePacket = { k: 'b' };
    if (this.laneSnapshot) packet.s = this.laneSnapshot;
    let size = JSON.stringify(packet).length;
    const sent: { to: string; w: Wire }[] = [];
    while (this.laneQueue.length) {
      const add = JSON.stringify(this.laneQueue[0]).length + 1;
      if (size + add > MAX_PACKET_CHARS - 200) break;
      sent.push(this.laneQueue.shift()!);
      size += add;
    }
    if (sent.length) packet.d = sent;
    this.laneSnapshot = null;
    this.port.postMessage({ type: 'relay-packet', envelope: { epoch: this.laneEpoch, packet } });
  }

  send(seat: number, data: object, reliable: boolean) {
    if (this.closed) return;
    if (!this.isHost) { this.deliver(this.launch.hostId, { k: 'm', d: data }, reliable); return; }
    for (const [id, s] of this.seats) if (s === seat) this.deliver(id, { k: 'm', d: data }, reliable);
  }

  broadcastRelay(data: object) {
    if (this.isHost) this.laneSnapshot = data;
  }

  isRelayed(seat: number) {
    if (!this.isHost) return !!this.links.get(this.launch.hostId)?.relayed;
    for (const [id, s] of this.seats) if (s === seat) return !!this.links.get(id)?.relayed;
    return false;
  }

  leave() {
    if (!this.closed) this.port.postMessage({ type: 'exit' });
    this.close();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.laneTimer);
    clearTimeout(this.slowTimer);
    for (const link of this.links.values()) link.close();
    this.links.clear();
    this.port.close();
  }
}

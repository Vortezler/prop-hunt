// Dev/test stand-in for the hub: tabs on one origin talk over a BroadcastChannel.
// ?dev=local&host=1 is the lobby creator (seat 1); ?dev=local tabs join as guests.
// Optional: &name=Ann, &lag=150 (ms one way), &loss=5 (% of lossy packets), &relay=1 (guest uses
// the shared relay lane), &room=xyz (separate channels for parallel tests).
import { MAX_PLAYERS } from '../shared/constants';
import type { RosterEntry } from '../shared/types';
import type { Transport, TransportEvents } from './transport';

type Wire =
  | { k: 'join'; id: string; name: string; relay: boolean }
  | { k: 'bye'; id: string }
  | { k: 'hb'; id: string }
  | { k: 'roster'; entries: RosterEntry[]; seats: Record<string, number> }
  | { k: 'msg'; from: number; to: number; data: unknown }
  | { k: 'relay'; to?: number; data: unknown }
  | { k: 'end'; message: string };

const HEARTBEAT_MS = 1000;
const TIMEOUT_MS = 4000;

export interface LocalOptions { host: boolean; name: string; lag: number; loss: number; relay: boolean; room: string }

export function localOptions(params: URLSearchParams): LocalOptions {
  const num = (k: string, max: number) => Math.max(0, Math.min(max, Number(params.get(k)) || 0));
  return {
    host: params.get('host') === '1',
    name: (params.get('name') || (params.get('host') === '1' ? 'Host' : 'Guest')).slice(0, 24),
    lag: num('lag', 1000), loss: num('loss', 50), relay: params.get('relay') === '1',
    room: (params.get('room') || 'default').replace(/[^a-z0-9-]/gi, '').slice(0, 32),
  };
}

export class LocalTransport implements Transport {
  readonly isHost: boolean;
  seat = 0;
  readonly hostSeat = 1;
  roster: RosterEntry[] = [];
  on: Partial<TransportEvents> = {};
  private channel: BroadcastChannel;
  private id: string;
  private seen = new Map<string, number>(); // host: id -> last heartbeat
  private seats: Record<string, number> = {};
  private relayed = new Set<number>();
  private relayIds = new Set<string>();
  private hostSeenAt = Date.now();
  private timer = 0;
  private closed = false;

  constructor(private opts: LocalOptions) {
    this.isHost = opts.host;
    const stored = sessionStorage.getItem('prop-hunt-local-id');
    this.id = stored ?? crypto.randomUUID();
    sessionStorage.setItem('prop-hunt-local-id', this.id);
    this.channel = new BroadcastChannel('prop-hunt-local-' + opts.room);
    this.channel.onmessage = ({ data }) => this.receive(data as Wire);
    if (this.isHost) {
      this.seat = 1;
      this.seats[this.id] = 1;
      this.roster = [{ seat: 1, name: opts.name, connected: true }];
      this.timer = window.setInterval(() => this.hostSweep(), HEARTBEAT_MS);
      queueMicrotask(() => { this.on.roster?.(this.roster); this.post({ k: 'roster', entries: this.roster, seats: this.seats }); });
    } else {
      this.post({ k: 'join', id: this.id, name: opts.name, relay: opts.relay });
      this.timer = window.setInterval(() => {
        this.post({ k: 'hb', id: this.id });
        if (this.seat && Date.now() - this.hostSeenAt > TIMEOUT_MS * 2) this.on.ended?.('The host left the match.');
      }, HEARTBEAT_MS);
    }
    addEventListener('pagehide', () => this.close());
  }

  private post(msg: Wire, lossy = false) {
    if (this.closed) return;
    if (lossy && Math.random() * 100 < this.opts.loss) return;
    if (this.opts.lag > 0) setTimeout(() => !this.closed && this.channel.postMessage(msg), this.opts.lag);
    else this.channel.postMessage(msg);
  }

  private receive(msg: Wire) {
    if (this.closed || !msg || typeof msg !== 'object') return;
    if (this.isHost) {
      if (msg.k === 'join' || msg.k === 'hb') {
        const known = this.seats[msg.id];
        if (msg.k === 'join' && !known) {
          const used = new Set(Object.values(this.seats));
          let seat = 0;
          for (let s = 2; s <= MAX_PLAYERS; s++) if (!used.has(s)) { seat = s; break; }
          if (!seat) return; // full
          this.seats[msg.id] = seat;
          this.roster.push({ seat, name: msg.name, connected: true });
          if (msg.relay) this.relayIds.add(msg.id);
        }
        if (msg.k === 'join' && msg.relay) this.relayIds.add(msg.id);
        const seat = this.seats[msg.id];
        if (!seat) return;
        if (this.relayIds.has(msg.id)) this.relayed.add(seat);
        const was = this.seen.has(msg.id);
        this.seen.set(msg.id, Date.now());
        const entry = this.roster.find(r => r.seat === seat)!;
        if (!was || !entry.connected || msg.k === 'join') {
          entry.connected = true;
          if (msg.k === 'join') entry.name = msg.name;
          this.publishRoster();
          this.on.peer?.(seat, true);
        }
      } else if (msg.k === 'bye') {
        this.drop(msg.id);
      } else if (msg.k === 'msg' && msg.to === this.seat) {
        this.on.message?.(msg.from, msg.data);
      }
    } else {
      if (msg.k === 'roster') {
        this.hostSeenAt = Date.now();
        const seat = msg.seats[this.id];
        if (seat && !this.seat) this.seat = seat;
        if (!seat) { this.on.status?.('This lobby is full.'); return; }
        this.roster = msg.entries;
        this.on.roster?.(this.roster);
      } else if (msg.k === 'msg' && msg.to === this.seat) {
        this.hostSeenAt = Date.now();
        if (!this.opts.relay) this.on.message?.(msg.from, msg.data);
      } else if (msg.k === 'relay' && this.opts.relay && this.seat && (msg.to === undefined || msg.to === this.seat)) {
        this.hostSeenAt = Date.now();
        this.on.message?.(this.hostSeat, msg.data);
      } else if (msg.k === 'end') {
        this.on.ended?.(msg.message);
      } else if (msg.k === 'hb') {
        // another guest
      }
    }
  }

  private drop(id: string) {
    const seat = this.seats[id];
    this.seen.delete(id);
    const entry = this.roster.find(r => r.seat === seat);
    if (!entry || !entry.connected) return;
    entry.connected = false;
    this.publishRoster();
    this.on.peer?.(seat, false);
  }

  private hostSweep() {
    const now = Date.now();
    for (const [id, at] of this.seen) if (now - at > TIMEOUT_MS) this.drop(id);
    this.publishRoster();
  }

  private publishRoster() {
    this.post({ k: 'roster', entries: this.roster, seats: this.seats });
    this.on.roster?.(this.roster.map(r => ({ ...r })));
  }

  send(seat: number, data: object, reliable: boolean) {
    const to = this.isHost ? seat : this.hostSeat;
    if (this.isHost && this.relayed.has(seat)) {
      // Relayed guests only hear the shared lane; reliable messages ride it addressed to one seat.
      if (reliable) this.post({ k: 'relay', to: seat, data: JSON.parse(JSON.stringify(data)) });
      return;
    }
    this.post({ k: 'msg', from: this.seat, to, data: JSON.parse(JSON.stringify(data)) }, !reliable);
  }

  broadcastRelay(data: object) {
    this.post({ k: 'relay', data: JSON.parse(JSON.stringify(data)) }, false);
  }

  isRelayed(seat: number) {
    return this.isHost ? this.relayed.has(seat) : this.opts.relay;
  }

  leave() {
    if (this.isHost) this.post({ k: 'end', message: 'The host left the match.' });
    else this.post({ k: 'bye', id: this.id });
    this.close();
  }

  close() {
    if (this.closed) return;
    if (!this.isHost) this.channel.postMessage({ k: 'bye', id: this.id });
    else this.channel.postMessage({ k: 'end', message: 'The host left the match.' });
    this.closed = true;
    clearInterval(this.timer);
    this.channel.close();
  }
}

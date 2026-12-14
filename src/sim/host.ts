// Host authority: validates guest messages, runs the rules at TICK_HZ, and
// builds per-recipient snapshots. Transport-agnostic: delivery goes through
// the HostLink callbacks so this file imports nothing from the network.
import { MAX_PACKET_CHARS, RELAY_EVENT_REPEATS, RELAY_HZ, SNAP_HZ, TICK_HZ, ROUND_LENGTHS } from '../shared/constants';
import type {
  GameEvent, HostMessage, InputState, MapId, RosterEntry, Settings, SnapPlayer, SnapRound, WireEvent,
} from '../shared/types';
import {
  createMatch, disguise, player, reload, setConnected, setInput, shoot, startMatch, step, turning,
  type MapResolver, type MatchState,
} from './world';

export interface HostLink {
  /** Reliable, ordered delivery to one seat (direct) — relayed seats get events inside snapshots. */
  sendReliable(seat: number, msg: HostMessage): void;
  /** Lossy, latest-wins delivery to one direct seat. */
  sendState(seat: number, msg: HostMessage): void;
  /** One shared lane for every relayed guest. */
  broadcastRelay(msg: HostMessage): void;
  isRelayed(seat: number): boolean;
}

interface Ack { seq: number; appliedTick: number }

const INPUT_RATE = 90; // messages per second per guest before drops
const SHOOT_RATE = 12;

export class HostSim {
  readonly state: MatchState;
  tick = 0;
  private eventId = 0;
  private acks = new Map<number, Ack>();
  private recent: { ev: WireEvent; until: number }[] = [];
  private buckets = new Map<number, { input: number; shoot: number; other: number; at: number }>();
  private snapAccum = 0;
  private relayAccum = 0;
  private names: Record<number, string> = {};

  constructor(
    readonly settings: Settings,
    roster: RosterEntry[],
    readonly hostSeat: number,
    maps: MapResolver,
    private link: HostLink,
    seed = Date.now(),
  ) {
    this.state = createMatch(settings, roster, maps, seed);
    for (const r of roster) this.names[r.seat] = r.name;
  }

  start() {
    this.emit(startMatch(this.state));
    for (const p of this.state.players) if (p.seat !== this.hostSeat && p.connected) this.welcome(p.seat);
  }

  mapId(): MapId {
    return this.state.round?.map ?? (this.settings.map === 'rotate' ? 'house' : this.settings.map);
  }

  welcome(seat: number) {
    this.link.sendReliable(seat, {
      t: 'welcome', settings: this.settings, mapId: this.mapId(), seat, names: { ...this.names }, phase: this.state.phase,
    });
  }

  /** Roster from the hub: names and who is connected. New seats are ignored (no joining mid-match). */
  roster(entries: RosterEntry[]) {
    let renamed = false;
    for (const entry of entries) {
      const p = player(this.state, entry.seat);
      if (!p) continue;
      const name = String(entry.name).slice(0, 24);
      if (p.name !== name) { p.name = name; this.names[entry.seat] = name; renamed = true; }
    }
    for (const p of this.state.players) {
      if (p.seat === this.hostSeat) continue;
      const entry = entries.find(e => e.seat === p.seat);
      this.peer(p.seat, !!entry?.connected);
    }
    if (renamed) this.broadcastReliable({ t: 'roster', names: { ...this.names } });
  }

  /** Transport-level connection change for one guest seat. */
  peer(seat: number, connected: boolean) {
    const p = player(this.state, seat);
    if (!p || p.connected === connected) return;
    this.emit(setConnected(this.state, seat, connected));
    if (connected) { this.acks.delete(seat); this.welcome(seat); }
  }

  /** Validate and apply one guest message. The seat comes from the connection, never the payload. */
  receive(seat: number, raw: unknown) {
    const p = player(this.state, seat);
    if (!p || !p.connected || !raw || typeof raw !== 'object') return;
    if (seat !== this.hostSeat && JSON.stringify(raw).length > 512) return;
    const msg = raw as Record<string, unknown>;
    if (!this.allow(seat, msg.t === 'input' ? 'input' : msg.t === 'shoot' ? 'shoot' : 'other')) return;
    switch (msg.t) {
      case 'input': {
        const { seq, aim } = msg;
        if (!Number.isInteger(seq) || (seq as number) < 0 || typeof aim !== 'number' || !Number.isFinite(aim)) return;
        const prev = this.acks.get(seat);
        if (prev && (seq as number) <= prev.seq) return; // stale or duplicate
        const input: InputState = {
          up: msg.up === true, down: msg.down === true, left: msg.left === true, right: msg.right === true, aim,
        };
        setInput(this.state, seat, input);
        this.acks.set(seat, { seq: seq as number, appliedTick: this.tick + 1 });
        return;
      }
      case 'disguise':
        if (typeof msg.propIndex === 'number') disguise(this.state, seat, msg.propIndex);
        return;
      case 'shoot':
        if (typeof msg.aim === 'number') this.emit(shoot(this.state, seat, msg.aim));
        return;
      case 'reload':
        this.emit(reload(this.state, seat));
        return;
      case 'hello':
        this.welcome(seat);
        return;
    }
  }

  private allow(seat: number, kind: 'input' | 'shoot' | 'other') {
    if (seat === this.hostSeat) return true;
    const now = this.state.now;
    let b = this.buckets.get(seat);
    if (!b || now - b.at >= 1000) { b = { input: 0, shoot: 0, other: 0, at: now }; this.buckets.set(seat, b); }
    b[kind]++;
    return kind === 'input' ? b.input <= INPUT_RATE : kind === 'shoot' ? b.shoot <= SHOOT_RATE : b.other <= 20;
  }

  /** Advance one fixed tick. */
  update(dt = 1 / TICK_HZ) {
    this.tick++;
    this.emit(step(this.state, dt));
    this.recent = this.recent.filter(r => r.until > this.tick);
    this.snapAccum += dt;
    this.relayAccum += dt;
    if (this.snapAccum >= 1 / SNAP_HZ - 1e-6) {
      this.snapAccum -= 1 / SNAP_HZ;
      for (const p of this.state.players) {
        if (p.seat === this.hostSeat || !p.connected || this.link.isRelayed(p.seat)) continue;
        this.link.sendState(p.seat, this.snapshotFor(p.seat));
      }
    }
    if (this.relayAccum >= 1 / RELAY_HZ - 1e-6) {
      this.relayAccum -= 1 / RELAY_HZ;
      if (this.state.players.some(p => p.seat !== this.hostSeat && p.connected && this.link.isRelayed(p.seat))) {
        this.link.broadcastRelay(this.relaySnapshot());
      }
    }
  }

  private emit(events: GameEvent[]) {
    for (const event of events) {
      const ev = { id: ++this.eventId, ...event } as WireEvent;
      this.lastEvents.push(ev);
      this.recent.push({ ev, until: this.tick + Math.ceil(TICK_HZ / RELAY_HZ) * RELAY_EVENT_REPEATS + 1 });
      for (const p of this.state.players) {
        if (p.seat === this.hostSeat || !p.connected || this.link.isRelayed(p.seat)) continue;
        this.link.sendReliable(p.seat, { t: 'event', ...ev });
      }
    }
  }

  /** Events since the host's own view last drained them. */
  lastEvents: WireEvent[] = [];
  drainEvents() {
    const out = this.lastEvents;
    this.lastEvents = [];
    return out;
  }

  private broadcastReliable(msg: HostMessage) {
    for (const p of this.state.players) {
      if (p.seat !== this.hostSeat && p.connected) this.link.sendReliable(p.seat, msg);
    }
  }

  ackFor(seat: number) {
    const ack = this.acks.get(seat);
    if (!ack) return -1;
    return ack.seq + Math.max(0, this.tick - ack.appliedTick);
  }

  snapRound(): SnapRound {
    const s = this.state;
    const r = s.round;
    const lengths = ROUND_LENGTHS[this.settings.length];
    return {
      i: r?.index ?? 0, m: this.mapId(), p: s.phase,
      left: r ? Math.max(0, Math.ceil(r.endsAt - s.now)) : lengths.hide * 1000,
      hp: r?.seekerHealth ?? 0, ammo: r?.ammo ?? 0,
      rl: r && r.reloadingUntil > 0 ? Math.max(0, Math.ceil(r.reloadingUntil - s.now)) : 0,
      res: r?.result ?? null, seeker: r?.seekerSeat ?? 0, total: s.order.length,
      ...(this.settings.mode === 'infection' ? { inf: 1 as const } : {}),
    };
  }

  /** Cooldown is sent only to the hider it belongs to (relay snapshots: every relayed seat). */
  private snapPlayers(hideFrom: number | null, cooldownFor: (seat: number) => boolean = () => false): SnapPlayer[] {
    const hiding = this.state.phase === 'hiding';
    const seeking = this.state.phase === 'seeking';
    return this.state.players.map(p => {
      const hidden = hiding && hideFrom !== null && p.role === 'hider';
      const sp: SnapPlayer = {
        s: p.seat, r: p.role === 'seeker' ? 1 : 0,
        x: hidden ? 0 : Math.round(p.x * 10) / 10, y: hidden ? 0 : Math.round(p.y * 10) / 10,
        a: Math.round(p.aim * 1000) / 1000, d: hidden ? null : p.disguise,
        f: p.found ? 1 : 0, c: p.connected ? 1 : 0, sc: p.score,
      };
      if (hidden) sp.h = 1;
      const cd = seeking ? Math.ceil((this.state.disguiseReadyAt[p.seat] ?? 0) - this.state.now) : 0;
      if (cd > 0 && cooldownFor(p.seat)) sp.cd = cd;
      if (this.settings.mode === 'infection' && p.role === 'seeker') {
        sp.am = this.state.ammoLeft[p.seat] ?? 0;
        if (turning(this.state, p.seat)) sp.tu = 1;
      }
      return sp;
    });
  }

  /** Direct snapshot for one seat. During hiding the seeker gets no hider positions. */
  snapshotFor(seat: number): HostMessage & { t: 'snap' } {
    const seeker = this.state.round?.seekerSeat === seat;
    return {
      t: 'snap', tick: this.tick, ackSeq: this.ackFor(seat),
      players: this.snapPlayers(seeker ? seat : null, s => s === seat), round: this.snapRound(),
    };
  }

  /** Shared relay snapshot: carries every relayed seat's ack and the last few events. */
  relaySnapshot(): HostMessage & { t: 'snap' } {
    const acks: Record<number, number> = {};
    for (const p of this.state.players) if (this.link.isRelayed(p.seat)) acks[p.seat] = this.ackFor(p.seat);
    const snap: HostMessage & { t: 'snap' } = {
      t: 'snap', tick: this.tick, ackSeq: -1, acks,
      players: this.snapPlayers(null, s => this.link.isRelayed(s)), round: this.snapRound(),
      ev: this.recent.map(r => r.ev),
    };
    while (JSON.stringify(snap).length > MAX_PACKET_CHARS && snap.ev!.length) snap.ev!.shift();
    return snap;
  }
}

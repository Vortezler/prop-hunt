// Client-side view of a match: own-movement prediction with reconciliation,
// interpolation of everyone else, and event de-duplication. No Phaser here.
import { ARMED_DELAY, FIRE_DELAY, INFECTION_AMMO, KNIFE_DELAY, KNIFE_DURABILITY, REVOLVER_DELAY, REVOLVER_MAG, INTERP_DELAY_MS, MAG_SIZE, RELAY_INTERP_DELAY_MS, TICK_HZ } from '../shared/constants';
import type {
  GameMode, HostMessage, InputState, MapId, Phase, Settings, SnapPlayer, SnapRound, WireEvent,
} from '../shared/types';
import { getMap } from '../maps/index';
import { HIDER_SPEED, SEEKER_SPEED } from '../shared/constants';
import { stepBody, type CompiledMap } from '../sim/world';

interface Sample { t: number; x: number; y: number; a: number }
export interface View {
  seat: number; role: 'seeker' | 'hider'; x: number; y: number; aim: number;
  disguise: string | null; found: boolean; connected: boolean; score: number; hidden: boolean;
}

const TICK_MS = 1000 / TICK_HZ;

export class GameClient {
  seat: number;
  names: Record<number, string> = {};
  settings: Settings | null = null;
  map: CompiledMap;
  phase: Phase = 'lobby';
  round: SnapRound | null = null;
  roundReceivedAt = 0;
  players = new Map<number, SnapPlayer>();
  private samples = new Map<number, Sample[]>();
  private clockOffset = Infinity; // local ms - host tick ms (min filter)
  private offsetSamples: number[] = [];
  private seenEvents = new Set<number>();
  private lastSnapTick = -1;
  events: WireEvent[] = [];

  // Prediction
  seq = 0;
  x = 0; y = 0;
  private haveSelf = false;
  private history: { seq: number; input: InputState; x: number; y: number }[] = [];
  smoothX = 0; smoothY = 0; // visual correction offset
  /** performance.now() when this hider may change disguise again while seeking. */
  disguiseReadyAt = 0;
  lastShotAt = -Infinity;
  relayed = false;

  constructor(seat: number, mapId: MapId) {
    this.seat = seat;
    this.map = getMap(mapId);
  }

  welcome(msg: Extract<HostMessage, { t: 'welcome' }>) {
    this.seat = msg.seat;
    this.names = msg.names;
    this.settings = msg.settings;
    this.setMap(msg.mapId);
    this.phase = msg.phase;
    this.haveSelf = false;
    this.history = [];
    this.lastSnapTick = -1;
  }

  setMap(id: MapId) {
    if (this.map.id !== id) { this.map = getMap(id); this.haveSelf = false; this.samples.clear(); }
  }

  me(): SnapPlayer | undefined { return this.players.get(this.seat); }
  /** Seeker right now: in Infection, found hiders become seekers mid-round. */
  isSeeker() { const me = this.me(); return me ? me.r === 1 : this.round?.seeker === this.seat; }
  get infection() { return !!this.round?.inf; }
  get knife() { return this.round?.kn !== undefined; }
  get mode(): GameMode { return this.round?.mo ?? 'classic'; }
  get magSize() { return this.mode === 'revolver' ? REVOLVER_MAG : MAG_SIZE; }

  canMove(): boolean {
    const me = this.me();
    if (!me || !me.c || me.f || me.tu) return false;
    if (this.phase === 'hiding') return me.r === 0;
    return this.phase === 'seeking';
  }

  /** Time left in the current phase, counting down locally between snapshots. */
  timeLeft(now = performance.now()) {
    if (!this.round) return 0;
    return Math.max(0, this.round.left - (now - this.roundReceivedAt));
  }

  receive(msg: HostMessage, now = performance.now()) {
    if (msg.t === 'snap') this.snap(msg, now);
    else if (msg.t === 'event') this.event(msg);
    else if (msg.t === 'roster') this.names = msg.names;
  }

  event(ev: WireEvent) {
    if (this.seenEvents.has(ev.id)) return;
    this.seenEvents.add(ev.id);
    if (this.seenEvents.size > 500) this.seenEvents = new Set([...this.seenEvents].slice(-250));
    this.events.push(ev);
  }

  private snap(msg: Extract<HostMessage, { t: 'snap' }>, now: number) {
    if (msg.tick <= this.lastSnapTick) return; // out of order
    this.lastSnapTick = msg.tick;
    for (const ev of msg.ev ?? []) this.event(ev);
    const hostMs = msg.tick * TICK_MS;
    const offset = now - hostMs;
    this.offsetSamples.push(offset);
    if (this.offsetSamples.length > 40) this.offsetSamples.shift();
    this.clockOffset = Math.min(...this.offsetSamples);
    const roundChanged = this.round?.i !== msg.round.i;
    this.setMap(msg.round.m);
    this.phase = msg.round.p;
    this.round = msg.round;
    this.roundReceivedAt = now;
    // Keep the input history: inputs the host has not used yet still apply in the new round.
    if (roundChanged) { this.haveSelf = false; this.samples.clear(); }

    for (const p of msg.players) {
      this.players.set(p.s, p);
      if (p.s === this.seat || p.h) continue;
      let buf = this.samples.get(p.s);
      if (!buf) this.samples.set(p.s, buf = []);
      buf.push({ t: hostMs, x: p.x, y: p.y, a: p.a });
      while (buf.length > 30) buf.shift();
    }

    const me = this.players.get(this.seat);
    if (!me) return;
    this.disguiseReadyAt = me.cd ? now + me.cd : 0;
    const ack = msg.acks ? msg.acks[this.seat] ?? -1 : msg.ackSeq;
    if (!this.haveSelf || !this.canMove()) {
      // Take the host's position, plus any inputs already sent that it has not used yet.
      const first = !this.haveSelf;
      this.x = me.x; this.y = me.y; this.haveSelf = true;
      this.history = this.history.filter(h => h.seq > ack);
      if (first && this.canMove()) { this.reconcile(me.x, me.y, ack); this.smoothX = 0; this.smoothY = 0; }
      return;
    }
    if (ack < 0) return; // the host has not used any of our inputs yet: keep predicting
    this.reconcile(me.x, me.y, ack);
  }

  private reconcile(sx: number, sy: number, ack: number) {
    this.history = this.history.filter(h => h.seq > ack);
    const beforeX = this.x, beforeY = this.y;
    let x = sx, y = sy;
    const speed = this.speed();
    for (const h of this.history) {
      [x, y] = stepBody(this.map, x, y, h.input, speed, 1 / TICK_HZ);
      h.x = x; h.y = y;
    }
    const dx = beforeX - x, dy = beforeY - y;
    if (Math.hypot(dx, dy) > 96) { this.smoothX = 0; this.smoothY = 0; }
    else { this.smoothX += dx; this.smoothY += dy; }
    this.x = x; this.y = y;
  }

  private speed() { return (this.isSeeker() ? SEEKER_SPEED : HIDER_SPEED) * (this.me()?.sp ?? 1); }

  /** One fixed 30 Hz input tick: predict and return the packet to send. */
  inputTick(input: InputState) {
    this.seq++;
    if (this.canMove() && this.haveSelf) {
      [this.x, this.y] = stepBody(this.map, this.x, this.y, input, this.speed(), 1 / TICK_HZ);
    }
    this.history.push({ seq: this.seq, input: { ...input }, x: this.x, y: this.y });
    if (this.history.length > 120) this.history.shift();
    return { t: 'input' as const, seq: this.seq, ...input };
  }

  /** Decay the visual correction; returns the position to draw for self. */
  selfDraw(dt: number): [number, number] {
    const k = Math.exp(-dt * 12);
    this.smoothX *= k; this.smoothY *= k;
    return [this.x + this.smoothX, this.y + this.smoothY];
  }

  /** Interpolated position of another player, ~100 ms (relay: 350 ms) behind the host. */
  sample(seat: number, now = performance.now()): Sample | null {
    const buf = this.samples.get(seat);
    if (!buf || !buf.length) return null;
    const delay = this.relayed ? RELAY_INTERP_DELAY_MS : INTERP_DELAY_MS;
    const t = now - this.clockOffset - delay;
    if (t <= buf[0].t) return buf[0];
    for (let i = buf.length - 1; i >= 0; i--) {
      if (buf[i].t <= t) {
        const a = buf[i], b = buf[i + 1];
        if (!b) return a;
        const f = (t - a.t) / (b.t - a.t);
        let da = b.a - a.a;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: a.a + da * f };
      }
    }
    return buf[buf.length - 1];
  }

  /** Every player as it should be drawn now. */
  views(now = performance.now(), dt = 0): View[] {
    const out: View[] = [];
    for (const p of this.players.values()) {
      let x = p.x, y = p.y, aim = p.a;
      if (p.s === this.seat && this.haveSelf) [x, y] = this.selfDraw(dt);
      else if (!p.h) { const s = this.sample(p.s, now); if (s) { x = s.x; y = s.y; aim = s.a; } }
      out.push({
        seat: p.s, role: p.r ? 'seeker' : 'hider', x, y, aim, disguise: p.d, found: !!p.f,
        connected: !!p.c, score: p.sc, hidden: !!p.h,
      });
    }
    return out;
  }

  canShoot(now: number) {
    const r = this.round;
    const me = this.me();
    if (!r || this.phase !== 'seeking') return false;
    // Chaos 'armed': a hider with a weapon may fire or stab at the seeker.
    if (!this.isSeeker()) {
      if (!me?.wp || me.f || now - this.lastShotAt < ARMED_DELAY * 1000) return false;
      return me.wp === 'knife' || (me.ws ?? 0) > 0;
    }
    if ((r.sn ?? 0) > 0) return false; // stunned
    const delay = r.kn !== undefined ? KNIFE_DELAY : this.mode === 'revolver' ? REVOLVER_DELAY : FIRE_DELAY;
    if (now - this.lastShotAt < delay * (r.cx === 'freeShots' ? 0.5 : 1) * 1000) return false;
    if (r.kn !== undefined) return r.kn > 0;
    if (me?.hl === 0) return false; // Infection: out of health
    return r.inf ? !!me && !me.tu && (me.am ?? 0) > 0 : r.ammo > 0 && r.rl <= 0;
  }

  /** Locally count a shot so the HUD reacts before the next snapshot. */
  noteShot(now: number) {
    this.lastShotAt = now;
    const me = this.me();
    if (me?.wp) { if (me.wp === 'gun' && me.ws) me.ws--; return; } // an armed hider
    if (this.round?.kn !== undefined) return; // a stab uses no ammo; durability comes from the host
    if (this.round?.inf) { if (me && me.am) me.am--; }
    else if (this.round) {
      this.round.ammo = Math.max(0, this.round.ammo - 1);
      if (this.round.ammo === 0) this.round.rl = this.mode === 'revolver' ? 2000 : 1500;
    }
  }

  ammoText() {
    const r = this.round;
    if (!r) return '';
    if (r.kn !== undefined) return `Knife ${r.kn} / ${KNIFE_DURABILITY}`;
    if (r.inf) { const left = this.me()?.am ?? 0; return left > 0 ? `Bullets ${left} / ${INFECTION_AMMO}` : 'Out of bullets'; }
    return r.rl > 0 ? 'Reloading…' : `${r.ammo} / ${this.magSize}`;
  }

  drainEvents() { const e = this.events; this.events = []; return e; }
}

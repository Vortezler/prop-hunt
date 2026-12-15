import { describe, expect, it } from 'vitest';
import { HostSim, type HostLink } from '../../src/sim/host';
import { compileMap } from '../../src/sim/world';
import type { MapDef } from '../../src/maps/types';
import type { HostMessage } from '../../src/shared/types';
import { ROUND_LENGTHS, TICK_HZ } from '../../src/shared/constants';

const def: MapDef = {
  id: 'house', name: 'Test',
  grid: ['##########', '#........#', '#........#', '#........#', '#........#', '##########'],
  props: [['box', 6, 2], ['chair', 2, 3]],
  seekerSpawn: [1, 1], hiderSpawns: [[4, 3], [5, 3]],
};
const map = compileMap(def);

function setup(relayed = new Set<number>(), mode: 'classic' | 'infection' = 'classic') {
  const sent: { seat: number; kind: string; msg: HostMessage }[] = [];
  const link: HostLink = {
    sendReliable: (seat, msg) => sent.push({ seat, kind: 'reliable', msg }),
    sendState: (seat, msg) => sent.push({ seat, kind: 'state', msg }),
    broadcastRelay: msg => sent.push({ seat: 0, kind: 'relay', msg }),
    isRelayed: seat => relayed.has(seat),
  };
  const host = new HostSim({ map: 'house', length: 'short', mode }, [
    { seat: 1, name: 'Host', connected: true },
    { seat: 2, name: 'Guest', connected: true },
    { seat: 3, name: 'Third', connected: true },
  ], 1, () => map, link, 7);
  host.start();
  return { host, sent };
}

describe('HostSim', () => {
  it('welcomes guests and sends direct snapshots at 20 Hz', () => {
    const { host, sent } = setup();
    expect(sent.filter(s => s.msg.t === 'welcome').map(s => s.seat)).toEqual([2, 3]);
    sent.length = 0;
    for (let i = 0; i < TICK_HZ; i++) host.update();
    expect(sent.filter(s => s.kind === 'state' && s.seat === 2)).toHaveLength(20);
  });

  it('hides hider positions from the seeker during hiding only', () => {
    const { host } = setup();
    host.state.round!.seekerSeat = 2; // pretend guest 2 seeks
    host.state.players[0].role = 'hider';
    host.state.players[1].role = 'seeker';
    const forSeeker = host.snapshotFor(2);
    expect(forSeeker.players.filter(p => p.r === 0).every(p => p.h === 1 && p.x === 0)).toBe(true);
    const forHider = host.snapshotFor(3);
    expect(forHider.players.every(p => !p.h)).toBe(true);
  });

  it('ignores the seat field in payloads and rejects malformed messages', () => {
    const { host } = setup();
    for (let i = 0; i < ROUND_LENGTHS.short.hide * TICK_HZ + 2; i++) host.update();
    expect(host.state.phase).toBe('seeking');
    host.receive(2, { t: 'shoot', aim: 0, seat: 1 }); // guest 2 is a hider
    expect(host.state.round!.ammo).toBe(17);
    host.receive(1, { t: 'shoot', aim: 'x' });
    host.receive(1, { t: 'shoot', aim: Infinity });
    expect(host.state.round!.ammo).toBe(17);
    host.receive(2, { t: 'input', seq: -1, aim: 0 });
    host.receive(2, { t: 'input', seq: 1.5, aim: 0 });
    host.receive(2, { t: 'input', seq: 1, aim: 0, pad: 'x'.repeat(600) });
    expect(host.ackFor(2)).toBe(-1);
  });

  it('uses each direct input exactly once, in order, and acknowledges the last one used', () => {
    const { host } = setup();
    const input = (seq: number) => ({ t: 'input' as const, seq, up: true, down: false, left: false, right: false, aim: 0 });
    host.receive(2, input(10));
    host.update();
    expect(host.ackFor(2)).toBe(10);
    host.update(); host.update(); // nothing new arrived: no guessing
    expect(host.ackFor(2)).toBe(10);
    // A burst of three lands at once: one per tick, none lost.
    host.receive(2, input(11)); host.receive(2, input(12)); host.receive(2, input(13));
    host.update(); expect(host.ackFor(2)).toBe(11);
    host.update(); expect(host.ackFor(2)).toBe(12);
    host.update(); expect(host.ackFor(2)).toBe(13);
    host.receive(2, input(9));
    host.update();
    expect(host.ackFor(2)).toBe(13); // stale seq ignored
  });

  it('repeats a relayed guest\'s last input between its change-only messages', () => {
    const { host } = setup(new Set([3]));
    host.receive(3, { t: 'input', seq: 10, up: true, down: false, left: false, right: false, aim: 0 });
    host.update();
    expect(host.ackFor(3)).toBe(10);
    host.update(); host.update();
    expect(host.ackFor(3)).toBe(12);
  });

  it('puts relayed guests on one shared lane at 5 Hz with repeated events', () => {
    const { host, sent } = setup(new Set([3]));
    sent.length = 0;
    for (let i = 0; i < TICK_HZ; i++) host.update();
    expect(sent.filter(s => s.kind === 'relay')).toHaveLength(5);
    expect(sent.filter(s => s.seat === 3)).toHaveLength(0);
    for (let i = 0; i < ROUND_LENGTHS.short.hide * TICK_HZ; i++) host.update();
    const relays = sent.filter(s => s.kind === 'relay').map(s => s.msg as HostMessage & { t: 'snap' });
    const withPhase = relays.filter(r => r.ev?.some(e => e.kind === 'phase' && e.phase === 'seeking'));
    expect(withPhase.length).toBeGreaterThanOrEqual(3);
  });

  it('keeps the match running when a guest drops and ends it when one player is left', () => {
    const { host } = setup();
    host.peer(3, false);
    expect(host.state.phase).toBe('hiding');
    host.peer(2, false);
    expect(host.state.phase).toBe('matchEnd');
  });

  it('sends the disguise cooldown only to the hider it belongs to', () => {
    const { host } = setup();
    const st = host.state;
    st.round!.endsAt = st.now;
    host.update(); // seeking
    expect(st.phase).toBe('seeking');
    const hider = st.players.find(p => p.role === 'hider')!;
    const other = st.players.find(p => p.role === 'hider' && p.seat !== hider.seat)!;
    hider.x = map.props[1].x + 32; hider.y = map.props[1].y;
    if (hider.disguise === 'chair') { hider.x = map.props[0].x - 32; hider.y = map.props[0].y; }
    const target = hider.disguise === 'chair' ? 0 : 1;
    host.receive(hider.seat, { t: 'disguise', propIndex: target });
    expect(hider.disguise).toBe(map.props[target].type.id);
    const own = host.snapshotFor(hider.seat).players.find(p => p.s === hider.seat)!;
    expect(own.cd).toBeGreaterThan(4900);
    expect(host.snapshotFor(other.seat).players.find(p => p.s === hider.seat)!.cd).toBeUndefined();
    expect(host.snapshotFor(st.round!.seekerSeat).players.find(p => p.s === hider.seat)!.cd).toBeUndefined();
  });

  it('marks Infection snapshots and sends each seeker\'s bullets', () => {
    const { host } = setup(new Set(), 'infection');
    const st = host.state;
    st.round!.endsAt = st.now;
    host.update();
    const seeker = st.round!.seekerSeat;
    const snap = host.snapshotFor(2);
    expect(snap.round.inf).toBe(1);
    expect(snap.players.find(p => p.s === seeker)!.am).toBe(20);
    expect(snap.players.find(p => p.s !== seeker)!.am).toBeUndefined();
    expect(setup().host.snapshotFor(2).round.inf).toBeUndefined();
  });
});

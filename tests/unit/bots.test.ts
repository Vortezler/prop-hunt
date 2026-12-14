import { describe, expect, it } from 'vitest';
import { getMap } from '../../src/maps';
import { BotDriver, outOfPlace, seededRng } from '../../src/bots/bots';
import { centerOf, navFor, pathTo, reach } from '../../src/bots/nav';
import { HostSim } from '../../src/sim/host';
import { TICK_HZ, TILE } from '../../src/shared/constants';
import type { MapId, RosterEntry } from '../../src/shared/types';

const link = { sendReliable() {}, sendState() {}, broadcastRelay() {}, isRelayed: () => false };

/** Seats 1..bots are bots (seat 1 seeks first); the last seat is a "human" the test drives. */
function match(map: MapId, bots: number, seed = 7) {
  const roster: RosterEntry[] = [];
  for (let s = 1; s <= bots + 1; s++) roster.push({ seat: s, name: 'P' + s, connected: true });
  const human = bots + 1;
  const host = new HostSim({ map, length: 'normal' }, roster, human, getMap, link, seed);
  const driver = new BotDriver(host, roster.slice(0, bots).map(r => r.seat), seededRng(seed));
  host.start();
  let seq = 0;
  const step = (n = 1, humanInput?: { up?: boolean; down?: boolean; left?: boolean; right?: boolean }) => {
    for (let i = 0; i < n; i++) {
      if (humanInput) host.receive(human, { t: 'input', seq: ++seq, up: false, down: false, left: false, right: false, aim: 0, ...humanInput });
      driver.tick();
      host.update();
      driver.hear(host.drainEvents());
    }
  };
  const p = (seat: number) => host.state.players.find(q => q.seat === seat)!;
  return { host, driver, step, p, human };
}

describe('bot navigation', () => {
  it('finds a path from every hider spawn to the seeker spawn on every map', () => {
    for (const id of ['house', 'school', 'warehouse'] as MapId[]) {
      const map = getMap(id);
      const nav = navFor(map);
      for (const spawn of map.def.hiderSpawns) {
        const path = pathTo(nav, reach(nav, spawn as [number, number]), map.def.seekerSpawn as [number, number]);
        expect(path, `${id} ${spawn}`).not.toBeNull();
      }
    }
  });
});

describe('hider bots', () => {
  for (const id of ['house', 'school', 'warehouse'] as MapId[]) {
    it(`pick a spot, copy a nearby object and blend in on ${id}`, () => {
      const m = match(id, 5); // seat 1 seeks, bots 2-5 hide
      m.step(30 * TICK_HZ - 5);
      expect(m.host.state.phase).toBe('hiding');
      const map = getMap(id);
      const nav = navFor(map);
      const spots = new Set<string>();
      for (const seat of [2, 3, 4, 5]) {
        const bot = m.p(seat);
        expect(bot.disguise, `seat ${seat}`).not.toBeNull();
        expect(outOfPlace(map, nav, bot), `seat ${seat} at ${bot.x},${bot.y}`).toBe(false);
        spots.add(`${Math.floor(bot.x / TILE)},${Math.floor(bot.y / TILE)}`);
      }
      expect(spots.size).toBe(4);
      // They stay put while the seeker looks.
      m.step(TICK_HZ);
      const before = [2, 3, 4, 5].map(s => [m.p(s).x, m.p(s).y]);
      m.step(5 * TICK_HZ);
      expect([2, 3, 4, 5].map(s => [m.p(s).x, m.p(s).y])).toEqual(before);
    });
  }
});

describe('seeker bot', () => {
  it('shoots a hider that moves in view', () => {
    const m = match('house', 1); // seat 1 bot seeks, seat 2 is the human hider
    m.step(30 * TICK_HZ + 2);
    expect(m.host.state.phase).toBe('seeking');
    const seeker = m.p(1), hider = m.p(2);
    // Put the hider in the open, two tiles right of the seeker, and keep it walking.
    hider.x = seeker.x + 2 * TILE; hider.y = seeker.y;
    let found = false;
    for (let i = 0; i < 4 * TICK_HZ && !found; i++) {
      m.step(1, i % 40 < 20 ? { down: true } : { up: true });
      found = m.p(2).found;
    }
    expect(found).toBe(true);
  });

  it('ignores a well-placed hider that stays still and quiet', () => {
    const m = match('house', 1);
    const map = getMap('house');
    const nav = navFor(map);
    // Human hider: stand beside a plant, on the grid, as a plant.
    const plant = map.props.find(p => p.type.id === 'plant')!;
    const [tx, ty] = [Math.floor(plant.x / TILE), Math.floor(plant.y / TILE)];
    const free = [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]
      .find(([x, y]) => !nav.occupied[y * nav.w + x] && !nav.blocked[y * nav.w + x])!;
    m.step(5);
    const h = m.p(2);
    [h.x, h.y] = centerOf(free as [number, number]);
    m.host.receive(2, { t: 'disguise', propIndex: plant.index });
    expect(h.disguise).toBe('plant');
    expect(outOfPlace(map, nav, h)).toBe(false);
    m.step(30 * TICK_HZ);
    expect(m.host.state.phase).toBe('seeking');
    m.step(55 * TICK_HZ); // first whistle is at 60 s
    expect(m.p(2).found).toBe(false);
  });

  it('follows whistles and finds hiding bots, paying health for wrong guesses', () => {
    let found = 0, hiders = 0, healthSpent = 0;
    for (const id of ['house', 'school', 'warehouse'] as MapId[]) for (const seed of [1, 2, 3]) {
      const m = match(id, 4, seed); // seat 1 seeks, bots 2-4 hide, human (5) sits at a spawn point
      m.step(30 * TICK_HZ + 2);
      // Stop at the end of this round: the next round resets who is found.
      for (let i = 0; i < 180 * TICK_HZ && m.host.state.phase === 'seeking'; i++) m.step();
      found += [2, 3, 4].filter(s => m.p(s).found).length;
      hiders += 3;
      healthSpent += 100 - m.host.state.round!.seekerHealth;
    }
    // A fair fight: most still hiders are found after their whistles, and wrong guesses cost health.
    expect(found / hiders).toBeGreaterThan(0.4);
    expect(healthSpent).toBeGreaterThan(0);
  });

  it('flags objects that are clearly out of place', () => {
    const map = getMap('house');
    const nav = navFor(map);
    const plant = map.props.find(p => p.type.id === 'plant')!;
    const base = { seat: 2, name: 'x', role: 'hider' as const, aim: 0, found: false, connected: true, score: 0 };
    expect(outOfPlace(map, nav, { ...base, x: plant.x + TILE + 12, y: plant.y, disguise: 'plant' })).toBe(true); // off grid
    expect(outOfPlace(map, nav, { ...base, x: plant.x, y: plant.y, disguise: 'plant' })).toBe(true); // inside an object
    expect(outOfPlace(map, nav, { ...base, x: plant.x, y: plant.y, disguise: null })).toBe(true); // not disguised
    const [sx, sy] = centerOf(map.def.hiderSpawns[0] as [number, number]);
    const nearType = map.props.find(p => p.type.disguisable && Math.abs(p.x - sx) <= 3 * TILE && Math.abs(p.y - sy) <= 3 * TILE);
    if (nearType) expect(outOfPlace(map, nav, { ...base, x: sx, y: sy, disguise: nearType.type.id })).toBe(true); // left on a spawn point
  });
});

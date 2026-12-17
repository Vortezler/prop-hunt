import { describe, expect, it } from 'vitest';
import {
  castShot, centerOnTile, compileMap, createMatch, disguise, snapAnchor, speedOf, startChaos, moveBody, player, reload, setConnected, setInput,
  shoot, startMatch, step, whistleSchedule, type MatchState,
} from '../../src/sim/world';
import { MAG_SIZE, ROUND_END_SECONDS, ROUND_LENGTHS, TILE } from '../../src/shared/constants';
import type { MapDef } from '../../src/maps/types';
import { MAP_IDS, type ChaosKind, type GameEvent, type RosterEntry, type Settings } from '../../src/shared/types';

const testDef: MapDef = {
  id: 'house', name: 'Test',
  grid: [
    '##############',
    '#............#',
    '#............#',
    '#............#',
    '#.....#......#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '##############',
  ],
  props: [['box', 10, 2], ['chair', 3, 7], ['bed', 10, 5], ['books', 6, 7]],
  seekerSpawn: [1, 1],
  hiderSpawns: [[4, 5], [5, 5], [7, 5], [8, 5], [9, 5]],
};
const map = compileMap(testDef);
const maps = () => map;
const c = (t: number) => (t + 0.5) * TILE;

function roster(n: number): RosterEntry[] {
  return Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: 'P' + (i + 1), connected: true }));
}

function match(n = 3, settings: Settings = { map: 'house', length: 'normal' }): MatchState {
  const state = createMatch(settings, roster(n), maps, 42);
  startMatch(state);
  return state;
}

function run(state: MatchState, seconds: number, dt = 1 / 30): GameEvent[] {
  const events: GameEvent[] = [];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) events.push(...step(state, dt));
  return events;
}

function toSeeking(state: MatchState) {
  run(state, ROUND_LENGTHS[state.settings.length].hide + 0.05);
  expect(state.phase).toBe('seeking');
}

function place(state: MatchState, seat: number, tx: number, ty: number) {
  const p = player(state, seat)!;
  p.x = c(tx); p.y = c(ty);
}

const still = { up: false, down: false, left: false, right: false, aim: 0 };

describe('movement', () => {
  it('moves the seeker at 150 px/s and hiders at 140 px/s', () => {
    const state = match(2);
    toSeeking(state);
    place(state, 1, 2, 2); place(state, 2, 2, 8);
    setInput(state, 1, { ...still, right: true });
    setInput(state, 2, { ...still, right: true });
    run(state, 1);
    expect(player(state, 1)!.x - c(2)).toBeCloseTo(150, 0);
    expect(player(state, 2)!.x - c(2)).toBeCloseTo(140, 0);
  });

  it('stops at walls and slides along them', () => {
    const [x, y] = moveBody(map, c(1), c(1), -20, -10);
    expect(x).toBeCloseTo(TILE + 11, 3);
    expect(y).toBeCloseTo(TILE + 11, 3);
    const [sx, sy] = moveBody(map, c(1), TILE + 11, 10, -5);
    expect(sx).toBeCloseTo(c(1) + 10, 3);
    expect(sy).toBeCloseTo(TILE + 11, 3);
  });

  it('blocks on solid props and passes over non-solid ones', () => {
    // books (non-solid) at 6,7; chair (solid) at 3,7
    const [bx] = moveBody(map, c(5), c(7), 40, 0);
    expect(bx).toBeCloseTo(c(5) + 40, 3);
    const [cx] = moveBody(map, c(2), c(7), 40, 0);
    expect(cx).toBeLessThan(c(3) - 11);
  });

  it('does not let players block each other', () => {
    const state = match(2);
    toSeeking(state);
    place(state, 1, 3, 3); place(state, 2, 4, 3);
    setInput(state, 1, { ...still, right: true });
    run(state, 0.5);
    expect(player(state, 1)!.x).toBeGreaterThan(c(4));
  });

  it('freezes the seeker during hiding', () => {
    const state = match(2);
    const seeker = player(state, 1)!;
    const start = seeker.x;
    setInput(state, 1, { ...still, right: true });
    setInput(state, 2, { ...still, left: true });
    run(state, 1);
    expect(seeker.x).toBe(start);
    expect(player(state, 2)!.x).toBeLessThan(c(4));
  });
});

describe('disguise', () => {
  it('copies a nearby disguisable prop during hiding and allows switching', () => {
    const state = match(2);
    place(state, 2, 10, 3);
    expect(disguise(state, 2, 0)).toBe(true);
    expect(player(state, 2)!.disguise).toBe('box');
    place(state, 2, 3, 6);
    expect(disguise(state, 2, 1)).toBe(true);
    expect(player(state, 2)!.disguise).toBe('chair');
  });

  it('rejects far props and the seeker', () => {
    const state = match(2);
    place(state, 2, 1, 8);
    expect(disguise(state, 2, 0)).toBe(false);
    place(state, 1, 10, 3);
    expect(disguise(state, 1, 0)).toBe(false);
  });

  it('copies big furniture too, measured from the edge of its footprint', () => {
    const state = match(2);
    // The bed covers tiles 10-11, 5-6: its centre is two tiles from 12,7 but its corner is next to it.
    place(state, 2, 12, 7);
    expect(disguise(state, 2, 2)).toBe(true);
    expect(player(state, 2)!.disguise).toBe('bed');
    place(state, 2, 8, 3); // a tile clear of the footprint diagonally: too far
    expect(disguise(state, 2, 1)).toBe(false);
  });

  it('switches freely while hiding', () => {
    const state = match(2);
    for (let i = 0; i < 3; i++) {
      place(state, 2, 10, 3);
      expect(disguise(state, 2, 0)).toBe(true);
      place(state, 2, 3, 6);
      expect(disguise(state, 2, 1)).toBe(true);
    }
  });

  it('allows a switch while seeking, then waits 5 s before the next', () => {
    const state = match(2);
    place(state, 2, 10, 3);
    disguise(state, 2, 0);
    toSeeking(state);
    place(state, 2, 3, 6);
    expect(disguise(state, 2, 1)).toBe(true); // first change after hiding: allowed
    expect(player(state, 2)!.disguise).toBe('chair');
    place(state, 2, 10, 3);
    expect(disguise(state, 2, 0)).toBe(false); // cooling down
    run(state, 4.9);
    place(state, 2, 10, 3);
    expect(disguise(state, 2, 0)).toBe(false);
    run(state, 0.2);
    place(state, 2, 10, 3);
    expect(disguise(state, 2, 0)).toBe(true);
    expect(player(state, 2)!.disguise).toBe('box');
    // Copying what you already are does not use the cooldown.
    run(state, 5.1);
    place(state, 2, 10, 3);
    expect(disguise(state, 2, 0)).toBe(false);
    place(state, 2, 3, 6);
    expect(disguise(state, 2, 1)).toBe(true);
  });

  it('lets hiders move while seeking', () => {
    const state = match(2);
    toSeeking(state);
    setInput(state, 2, { ...still, up: true });
    const y = player(state, 2)!.y;
    run(state, 0.2);
    expect(player(state, 2)!.y).toBeLessThan(y);
  });

  it('gives hiders without a disguise a random disguisable prop from the map', () => {
    const state = match(3);
    toSeeking(state);
    for (const seat of [2, 3]) expect(['box', 'chair', 'books']).toContain(player(state, seat)!.disguise);
  });
});

describe('shooting', () => {
  function armed(n = 3) {
    const state = match(n);
    toSeeking(state);
    place(state, 1, 5, 2);
    place(state, 2, 1, 8); place(state, 3, 1, 7);
    if (n > 3) place(state, 4, 1, 6);
    return state;
  }

  it('costs 5 health when a shot hits a real object', () => {
    const state = armed();
    const events = shoot(state, 1, 0); // right toward the box at 10,2
    expect(events[0]).toMatchObject({ kind: 'shot', hit: 'prop' });
    expect(state.round!.seekerHealth).toBe(95);
  });

  it('is free when a shot hits a wall', () => {
    const state = armed();
    expect(shoot(state, 1, -Math.PI / 2)[0]).toMatchObject({ hit: 'wall' });
    expect(state.round!.seekerHealth).toBe(100);
  });

  it('finds a hider for free and scores +1', () => {
    const state = armed();
    place(state, 2, 8, 2);
    const events = shoot(state, 1, 0);
    expect(events.map(e => e.kind)).toEqual(['shot', 'found']);
    expect(player(state, 2)!.found).toBe(true);
    expect(player(state, 1)!.score).toBe(1);
    expect(state.round!.seekerHealth).toBe(100);
  });

  it('hits a hider standing in front of a real prop rather than the prop', () => {
    const state = armed();
    place(state, 2, 10, 2); // exactly on top of the box
    player(state, 2)!.disguise = 'box';
    expect(shoot(state, 1, 0)[0]).toMatchObject({ hit: 'hider' });
    expect(state.round!.seekerHealth).toBe(100);
  });

  it('enforces the fire delay and needs a reload after 17 shots', () => {
    const state = armed();
    expect(shoot(state, 1, -Math.PI / 2)).toHaveLength(1);
    expect(shoot(state, 1, -Math.PI / 2)).toHaveLength(0); // same tick
    for (let i = 1; i < MAG_SIZE; i++) { run(state, 0.25); expect(shoot(state, 1, -Math.PI / 2).length).toBeGreaterThan(0); }
    expect(state.round!.ammo).toBe(0);
    expect(state.round!.reloadingUntil).toBeGreaterThan(0);
    run(state, 0.3);
    expect(shoot(state, 1, -Math.PI / 2)).toHaveLength(0); // 18th shot waits for the reload
    run(state, 1.3);
    expect(state.round!.ammo).toBe(MAG_SIZE);
    expect(shoot(state, 1, -Math.PI / 2)).toHaveLength(1);
  });

  it('reloads on R and rejects shots while reloading', () => {
    const state = armed();
    shoot(state, 1, -Math.PI / 2);
    expect(reload(state, 1)).toHaveLength(1);
    run(state, 0.5);
    expect(shoot(state, 1, -Math.PI / 2)).toHaveLength(0);
    run(state, 1.1);
    expect(state.round!.ammo).toBe(MAG_SIZE);
    expect(reload(state, 1)).toHaveLength(0); // full magazine
  });

  it('rejects shots from hiders and outside seeking', () => {
    const state = match(2);
    expect(shoot(state, 1, 0)).toHaveLength(0);
    toSeeking(state);
    expect(shoot(state, 2, 0)).toHaveLength(0);
  });

  it('finds only the nearest of two stacked hiders with one shot', () => {
    const state = armed(4);
    place(state, 2, 7, 2); place(state, 3, 8, 2);
    const events = shoot(state, 1, 0);
    expect(events.filter(e => e.kind === 'found')).toEqual([{ kind: 'found', seat: 2, by: 1 }]);
    expect(player(state, 3)!.found).toBe(false);
  });
});

describe('round outcomes and scoring', () => {
  it('gives hiders the win when the seeker reaches 0 health', () => {
    const state = match(3);
    toSeeking(state);
    place(state, 1, 5, 2);
    for (let i = 0; i < 20; i++) {
      state.round!.ammo = MAG_SIZE;
      shoot(state, 1, 0);
      run(state, 0.25);
      if (state.phase !== 'seeking') break;
    }
    expect(state.round!.seekerHealth).toBe(0);
    expect(state.round!.result).toBe('health');
    expect(player(state, 2)!.score).toBe(2);
    expect(player(state, 3)!.score).toBe(2);
  });

  it('gives hiders the win when the timer ends', () => {
    const state = match(2);
    toSeeking(state);
    run(state, ROUND_LENGTHS.normal.seek);
    expect(state.phase).toBe('roundEnd');
    expect(state.round!.result).toBe('timer');
    expect(player(state, 2)!.score).toBe(2);
    expect(player(state, 1)!.score).toBe(0);
  });

  it('gives the seeker +1 per hider and +2 for finding all', () => {
    const state = match(3);
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 8, 2); place(state, 3, 5, 6);
    shoot(state, 1, 0);
    run(state, 0.25);
    const events = shoot(state, 1, Math.PI / 2);
    expect(events.at(-1)).toMatchObject({ kind: 'phase', phase: 'roundEnd', result: 'allFound' });
    expect(player(state, 1)!.score).toBe(4);
  });

  it('rotates the seeker in seat order so each player seeks once, then ends the match', () => {
    const state = match(3, { map: 'rotate', length: 'short' });
    const seekers: number[] = [];
    const maps: string[] = [];
    for (let r = 0; r < 3; r++) {
      expect(state.phase).toBe('hiding');
      seekers.push(state.round!.seekerSeat);
      maps.push(state.mapOrder[state.turn]);
      run(state, ROUND_LENGTHS.short.hide + ROUND_LENGTHS.short.seek + ROUND_END_SECONDS + 0.1);
    }
    expect(seekers).toEqual([1, 2, 3]);
    // Rotate: a shuffled tour, so every round is on a different map.
    expect(new Set(maps).size).toBe(3);
    for (const m of maps) expect(MAP_IDS).toContain(m);
    expect(state.phase).toBe('matchEnd');
  });

  it('ends the round with no points when the seeker disconnects, then moves on', () => {
    const state = match(3);
    toSeeking(state);
    const events = setConnected(state, 1, false);
    expect(events).toEqual([{ kind: 'phase', phase: 'roundEnd', round: 0, result: 'seekerLeft' }]);
    expect(state.players.map(p => p.score)).toEqual([0, 0, 0]);
    run(state, ROUND_END_SECONDS + 0.1);
    expect(state.round!.seekerSeat).toBe(2);
  });

  it('ends the round when the last hider disconnects', () => {
    const state = match(3);
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 8, 2);
    shoot(state, 1, 0);
    setConnected(state, 3, false);
    expect(state.round!.result).toBe('hidersLeft');
    expect(player(state, 1)!.score).toBe(1);
  });

  it('ends the match when one player is left', () => {
    const state = match(2);
    toSeeking(state);
    expect(setConnected(state, 2, false).at(-1)).toMatchObject({ phase: 'matchEnd' });
    expect(state.phase).toBe('matchEnd');
  });

  it('skips the seeker turn of a player who left and continues the match', () => {
    const state = match(4, { map: 'house', length: 'short' });
    setConnected(state, 2, false);
    run(state, ROUND_LENGTHS.short.hide + ROUND_LENGTHS.short.seek + ROUND_END_SECONDS + 0.1);
    expect(state.round!.seekerSeat).toBe(3);
  });
});

describe('whistles', () => {
  it('schedules a whistle per living hider every 60 s, staggered 2 s by seat', () => {
    expect(whistleSchedule([3, 2], ROUND_LENGTHS.short.seek)).toEqual([
      { at: 60, seat: 2 }, { at: 62, seat: 3 },
    ]);
    expect(whistleSchedule([2], ROUND_LENGTHS.normal.seek).map(w => w.at)).toEqual([60, 120]);
    expect(whistleSchedule([2], ROUND_LENGTHS.long.seek).map(w => w.at)).toEqual([60, 120, 180, 240]);
  });

  it('emits whistles with the hider position and skips found hiders', () => {
    const state = match(3);
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 8, 2);
    shoot(state, 1, 0);
    const whistles = run(state, 63).filter(e => e.kind === 'whistle');
    expect(whistles).toHaveLength(1);
    expect(whistles[0]).toMatchObject({ seat: 3, x: player(state, 3)!.x });
  });
});

describe('castShot', () => {
  it('reports wall distance along the ray', () => {
    const result = castShot(map, [], 0, c(1), c(1), Math.PI);
    expect(result.hit).toBe('wall');
    expect(result.t).toBeCloseTo(c(1) - TILE, 3);
  });
});

describe('infection mode', () => {
  const infection: Settings = { map: 'house', length: 'normal', mode: 'infection' };
  const aimAt = (state: MatchState, from: number, to: number) => {
    const a = player(state, from)!, b = player(state, to)!;
    return Math.atan2(b.y - a.y, b.x - a.x);
  };
  function armed(n = 4) {
    const state = match(n, infection);
    toSeeking(state);
    place(state, 1, 5, 2);
    place(state, 2, 1, 8);
    if (n > 2) place(state, 3, 8, 1);
    if (n > 3) place(state, 4, 12, 8);
    return state;
  }

  it('turns a found hider into a seeker where they stand, after a short pause', () => {
    const state = armed();
    const hider = player(state, 2)!;
    const [x, y] = [hider.x, hider.y];
    const events = shoot(state, 1, aimAt(state, 1, 2));
    expect(events.find(e => e.kind === 'found')).toMatchObject({ seat: 2, by: 1 });
    expect(hider).toMatchObject({ role: 'seeker', found: false, disguise: null, x, y });
    expect(state.ammoLeft[2]).toBe(20);
    expect(state.phase).toBe('seeking');
    // Frozen and unable to shoot for 3 s.
    setInput(state, 2, { up: true, down: false, left: false, right: false, aim: 0 });
    run(state, 0.5);
    expect(hider.y).toBe(y);
    expect(shoot(state, 2, aimAt(state, 2, 3))).toEqual([]);
    run(state, 2.6);
    expect(hider.y).toBeLessThan(y);
    setInput(state, 2, { up: false, down: false, left: false, right: false, aim: 0 });
    place(state, 2, 1, 8);
    expect(shoot(state, 2, aimAt(state, 2, 3)).length).toBeGreaterThan(0);
  });

  it('gives each seeker 20 bullets with no reloads and no health cost', () => {
    const state = armed();
    let fired = 0;
    for (let i = 0; i < 25; i++) {
      if (shoot(state, 1, 0).length) fired++; // right, into the box: a real object
      run(state, 0.3);
    }
    expect(fired).toBe(20);
    expect(state.round!.seekerHealth).toBe(100);
    expect(reload(state, 1)).toEqual([]);
  });

  it('ends the round when every seeker is out of bullets, and survivors score', () => {
    const state = armed(3);
    for (let i = 0; i < 20; i++) { shoot(state, 1, 0); run(state, 0.3); }
    expect(state.phase).toBe('roundEnd');
    expect(state.round!.result).toBe('noAmmo');
    expect(player(state, 2)!.score).toBe(2);
    expect(player(state, 3)!.score).toBe(2);
  });

  it('the last hider standing wins the round', () => {
    const state = armed(4);
    shoot(state, 1, aimAt(state, 1, 2));
    run(state, 0.3);
    const events = shoot(state, 1, aimAt(state, 1, 3));
    expect(events.at(-1)).toMatchObject({ kind: 'phase', phase: 'roundEnd', result: 'lastHider' });
    expect(player(state, 4)!.role).toBe('hider');
    expect(player(state, 4)!.score).toBe(3);
    expect(player(state, 1)!.score).toBe(2);
  });

  it('with a single hider, finding them is a seeker win', () => {
    const state = armed(2);
    const events = shoot(state, 1, aimAt(state, 1, 2));
    expect(state.round!.result).toBe('allFound');
    expect(events.at(-1)).toMatchObject({ kind: 'phase', result: 'allFound' });
  });

  it('keeps playing when the first seeker leaves but an infected seeker remains', () => {
    const state = armed(4);
    shoot(state, 1, aimAt(state, 1, 2));
    setConnected(state, 1, false);
    expect(state.phase).toBe('seeking');
    setConnected(state, 2, false);
    expect(state.round!.result).toBe('seekerLeft');
  });

  it('infected players stop whistling', () => {
    const state = armed(4);
    shoot(state, 1, aimAt(state, 1, 2));
    const whistles = run(state, 64).filter(e => e.kind === 'whistle').map(e => (e as { seat: number }).seat);
    expect(whistles).toEqual([3, 4]);
  });
});

describe('centering on the grid', () => {
  it('snaps a hider to the exact centre of a nearby free tile', () => {
    const state = match(2);
    const p = player(state, 2)!;
    p.x = c(4) + 9; p.y = c(3) - 7;
    expect(centerOnTile(state, 2, 5, 3)).toBe(true);
    expect([p.x, p.y]).toEqual([c(5), c(3)]);
    expect(centerOnTile(state, 2, 5, 3)).toBe(true); // already there: harmless
  });

  it('refuses far tiles, walls, solid objects, and the seeker during hiding', () => {
    const state = match(2);
    place(state, 2, 4, 3);
    expect(centerOnTile(state, 2, 7, 3)).toBe(false); // three tiles away
    place(state, 2, 5, 4);
    expect(centerOnTile(state, 2, 6, 4)).toBe(false); // the wall at 6,4
    place(state, 2, 9, 2);
    expect(centerOnTile(state, 2, 10, 2)).toBe(false); // the box
    expect(centerOnTile(state, 1, 1, 2)).toBe(false); // the seeker cannot move while hiding
  });

  it('lines a big disguise up with the grid like the real object', () => {
    const state = match(2);
    const p = player(state, 2)!;
    p.disguise = 'bed'; // 2 x 2: its centre sits on a tile corner
    p.x = c(3) + 5; p.y = c(2) - 3;
    const [ax, ay] = snapAnchor(p.x, p.y, 2, 2);
    expect(centerOnTile(state, 2, ax, ay)).toBe(true);
    expect([p.x % TILE, p.y % TILE]).toEqual([0, 0]);
  });

  it('works for found hiders and seekers only through movement rules', () => {
    const state = match(2);
    toSeeking(state);
    place(state, 2, 4, 3);
    expect(centerOnTile(state, 2, 4, 3)).toBe(true);
    player(state, 2)!.found = true;
    expect(centerOnTile(state, 2, 5, 3)).toBe(false);
  });
});

describe('knife mode', () => {
  const knife: Settings = { map: 'house', length: 'normal', mode: 'knife' };
  function armed(n = 3) {
    const state = match(n, knife);
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 1, 8); place(state, 3, 1, 7);
    return state;
  }

  it('stabs only within reach', () => {
    const state = armed();
    place(state, 2, 7, 2); // two tiles away: out of reach
    expect(shoot(state, 1, 0)[0]).toMatchObject({ kind: 'shot', hit: 'none' });
    run(state, 0.6);
    place(state, 2, 6, 2); // next tile: in reach
    const events = shoot(state, 1, 0);
    expect(events.find(e => e.kind === 'found')).toMatchObject({ seat: 2 });
  });

  it('chips on real objects, breaks after 12, and the hiders win', () => {
    const state = armed();
    place(state, 1, 9, 2); // beside the box
    for (let i = 0; i < 11; i++) { shoot(state, 1, 0); run(state, 0.6); }
    expect(state.round!.knife).toBe(1);
    expect(state.round!.seekerHealth).toBe(100);
    const events = shoot(state, 1, 0);
    expect(events.at(-1)).toMatchObject({ kind: 'phase', result: 'knifeBroke' });
    expect(player(state, 2)!.score).toBe(2);
    expect(reload(state, 1)).toEqual([]);
  });
});

describe('health mode', () => {
  it('takes five hits to find a hider', () => {
    const state = match(3, { map: 'house', length: 'normal', mode: 'health' });
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 7, 2); place(state, 3, 1, 7);
    for (let i = 1; i <= 4; i++) {
      const events = shoot(state, 1, 0);
      expect(events.find(e => e.kind === 'hit')).toMatchObject({ seat: 2, by: 1, hp: 100 - 20 * i });
      run(state, 0.3);
    }
    expect(player(state, 2)!.found).toBe(false);
    expect(shoot(state, 1, 0).find(e => e.kind === 'found')).toMatchObject({ seat: 2 });
    expect(player(state, 1)!.score).toBe(1);
  });
});

describe('revolver mode', () => {
  function armed() {
    const state = match(4, { map: 'house', length: 'normal', mode: 'revolver' });
    toSeeking(state);
    place(state, 1, 1, 2); place(state, 2, 4, 2); place(state, 3, 12, 2); place(state, 4, 1, 8);
    return state;
  }

  it('goes through hiders and real objects to the wall, hurting every hider on the way', () => {
    const state = armed();
    const events = shoot(state, 1, 0); // through hider 2, the box at 10,2, hider 3, into the wall
    expect(events[0]).toMatchObject({ kind: 'shot', hit: 'hider' });
    expect((events[0] as { x2: number }).x2).toBeCloseTo(13 * TILE, 0);
    expect(events.filter(e => e.kind === 'hit').map(e => (e as { seat: number }).seat)).toEqual([2, 3]);
    expect([player(state, 2)!.hp, player(state, 3)!.hp]).toEqual([70, 70]);
    expect(state.round!.seekerHealth).toBe(100); // it found someone: not a miss
  });

  it('has six shots, finds a hider in four hits, and a miss through objects costs 7.5', () => {
    const state = armed();
    expect(state.round!.ammo).toBe(6);
    for (let i = 0; i < 4; i++) { shoot(state, 1, 0); run(state, 0.7); }
    expect(player(state, 2)!.found).toBe(true);
    expect(player(state, 3)!.found).toBe(true);
    // Now nothing but the box on that line.
    shoot(state, 1, 0);
    expect(state.round!.seekerHealth).toBe(92.5);
  });
});

describe('infection extras', () => {
  const settings = (missDamage: number): Settings => ({ map: 'house', length: 'normal', mode: 'infection', missDamage });

  it('a host-set miss damage costs each seeker health; at 0 they cannot shoot', () => {
    const state = match(3, settings(20));
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 1, 8); place(state, 3, 12, 8);
    for (let i = 0; i < 4; i++) { shoot(state, 1, 0); run(state, 0.3); }
    expect(state.seekerHp[1]).toBe(20);
    const events = shoot(state, 1, 0);
    expect(state.seekerHp[1]).toBe(0);
    expect(events.at(-1)).toMatchObject({ kind: 'phase', result: 'noAmmo' }); // the only seeker can no longer shoot
  });

  it('without miss damage, misses cost nothing', () => {
    const state = match(3, settings(0));
    toSeeking(state);
    place(state, 1, 5, 2);
    shoot(state, 1, 0);
    expect(state.seekerHp[1]).toBeUndefined();
    expect(state.phase).toBe('seeking');
  });

  it('the last two hiders move twice as fast and switch disguise without a cooldown', () => {
    const state = match(4, settings(0));
    toSeeking(state);
    const h = player(state, 3)!;
    expect(speedOf(state, h)).toBe(140);
    place(state, 1, 5, 2); place(state, 2, 7, 2);
    shoot(state, 1, 0); // finds 2: two hiders left
    expect(speedOf(state, h)).toBe(280);
    expect(speedOf(state, player(state, 2)!)).toBe(150); // the new seeker is not boosted
    place(state, 3, 10, 3);
    expect(disguise(state, 3, 0)).toBe(true);
    place(state, 3, 3, 6);
    expect(disguise(state, 3, 1)).toBe(true); // no 5 s wait
  });
});

describe('chaos mode', () => {
  it('starts a random event 20 s into seeking, then another every 25-40 s', () => {
    const state = match(3, { map: 'house', length: 'long', mode: 'chaos' });
    toSeeking(state);
    expect(run(state, 19.5).some(e => e.kind === 'chaos')).toBe(false);
    const first = run(state, 1).filter(e => e.kind === 'chaos');
    expect(first).toHaveLength(1);
    const later = run(state, 41).filter(e => e.kind === 'chaos');
    expect(later).toHaveLength(1);
    const kinds = new Set<string>();
    for (let i = 0; i < 12; i++) for (const e of run(state, 41)) if (e.kind === 'chaos') kinds.add(e.event);
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });

  it('applies each event', () => {
    const state = match(3, { map: 'house', length: 'long', mode: 'chaos' });
    toSeeking(state);
    const force = (kind: ChaosKind) => startChaos(state, kind);
    const whistles = force('whistles');
    expect(whistles.filter(e => e.kind === 'whistle').map(e => (e as { seat: number }).seat).sort()).toEqual([2, 3]);
    force('sprint');
    expect(speedOf(state, player(state, 2)!)).toBeCloseTo(140 * 1.6);
    run(state, 15.1);
    expect(speedOf(state, player(state, 2)!)).toBe(140);
    force('freeShots');
    place(state, 1, 5, 2);
    shoot(state, 1, 0);
    expect(state.round!.seekerHealth).toBe(100);
    force('blackout');
    expect(state.chaos.kind).toBe('blackout');
    const before = [player(state, 2)!.disguise, player(state, 3)!.disguise];
    for (let i = 0; i < 6; i++) force('shuffle');
    expect([player(state, 2)!.disguise, player(state, 3)!.disguise]).not.toEqual(before);
  });
});

describe('chaos: armed hiders', () => {
  function armed() {
    const state = match(3, { map: 'house', length: 'long', mode: 'chaos' });
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 7, 2); place(state, 3, 1, 8);
    startChaos(state, 'armed');
    state.armed[2] = { weapon: 'gun', shots: 3 };
    state.armed[3] = { weapon: 'knife', shots: 0 };
    return state;
  }

  it('a hider shot stuns the seeker for 5 s: no moving, no shooting, then a short grace', () => {
    const state = armed();
    const events = shoot(state, 2, Math.PI);
    expect(events[0]).toMatchObject({ kind: 'hiderShot', seat: 2, weapon: 'gun', hit: true });
    expect(events[1]).toMatchObject({ kind: 'stun', seat: 1, by: 2 });
    expect(events.some(e => e.kind === 'shot')).toBe(false); // no tracer from the hider
    expect(speedOf(state, player(state, 1)!)).toBe(0);
    expect(shoot(state, 1, 0)).toEqual([]);
    run(state, 1);
    expect(shoot(state, 2, Math.PI).some(e => e.kind === 'stun')).toBe(false); // already stunned
    run(state, 4.1);
    expect(speedOf(state, player(state, 1)!)).toBe(150);
    run(state, 0.5);
    expect(shoot(state, 2, Math.PI).some(e => e.kind === 'stun')).toBe(false); // grace after a stun
    expect(state.armed[2].shots).toBe(0);
    run(state, 2);
    expect(shoot(state, 2, Math.PI)).toEqual([]); // out of shots
  });

  it('a knife only reaches a tile; real objects stop a shot', () => {
    const state = armed();
    const aim = Math.atan2(player(state, 1)!.y - player(state, 3)!.y, player(state, 1)!.x - player(state, 3)!.x);
    expect(shoot(state, 3, aim)[0]).toMatchObject({ weapon: 'knife', hit: false });
    place(state, 3, 4, 2);
    run(state, 1);
    expect(shoot(state, 3, 0).some(e => e.kind === 'stun')).toBe(true);
    // Gun through the box at 10,2: blocked.
    const s2 = armed();
    place(s2, 1, 11, 2); place(s2, 2, 8, 2);
    expect(shoot(s2, 2, 0)[0]).toMatchObject({ hit: false });
  });

  it('hiders cannot fire outside the event', () => {
    const state = match(3, { map: 'house', length: 'long', mode: 'chaos' });
    toSeeking(state);
    place(state, 1, 5, 2); place(state, 2, 7, 2);
    expect(shoot(state, 2, Math.PI)).toEqual([]);
  });
});

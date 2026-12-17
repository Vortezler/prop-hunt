// Pure game rules. No Phaser, no network. Times are host milliseconds.
import {
  BODY_SIZE, CENTER_RANGE, DISGUISE_COOLDOWN, DISGUISE_RANGE, FIRE_DELAY, FIRE_TOLERANCE, HIDER_SPEED, MAG_SIZE, MISS_COST,
  INFECTION_AMMO, INFECTION_TURN_SECONDS, SCORE_LAST_HIDER, KNIFE_DELAY, KNIFE_DURABILITY, KNIFE_RANGE,
  CHAOS_FIRST_SECONDS, CHAOS_GAP_SECONDS, CHAOS_SECONDS, CHAOS_SPRINT, HIDER_HEALTH, HIT_DAMAGE, LAST_HIDERS,
  LAST_HIDERS_SPEED, REVOLVER_DELAY, ARMED_DELAY, ARMED_GUN_SHOTS, STUN_GRACE_SECONDS, STUN_SECONDS, REVOLVER_FACTOR, REVOLVER_MAG, REVOLVER_RELOAD_SECONDS,
  RELOAD_SECONDS, ROUND_END_SECONDS, ROUND_LENGTHS, SCORE_FIND, SCORE_FIND_ALL, SCORE_SURVIVE,
  SEEKER_HEALTH, SEEKER_SPEED, SHOT_RANGE, TILE, WHISTLE_INTERVAL, WHISTLE_STAGGER, MIN_PLAYERS,
} from '../shared/constants';
import type {
  ChaosKind, GameEvent, GameMode, InputState, MapId, Phase, Player, RosterEntry, Round, RoundResult, Settings,
} from '../shared/types';
import { MAP_IDS } from '../shared/types';
import { propType, type PropType } from '../maps/props';
import { isWall, type MapDef } from '../maps/types';

// ---------------------------------------------------------------- maps

export interface PropInstance { index: number; type: PropType; x: number; y: number }
export interface CompiledMap {
  id: MapId; def: MapDef; w: number; h: number;
  solid: Uint8Array; props: PropInstance[];
  /** Every kind of object on the map (all can be copied); `small` is the one-tile, non-scenery kinds. */
  disguisable: string[]; small: string[];
}

export function compileMap(def: MapDef): CompiledMap {
  const h = def.grid.length;
  const w = def.grid[0].length;
  const solid = new Uint8Array(w * h);
  def.grid.forEach((row, y) => {
    for (let x = 0; x < w; x++) solid[y * w + x] = isWall(row[x]) ? 1 : 0;
  });
  const props = def.props.map(([id, tx, ty], index) => {
    const type = propType(id);
    return { index, type, x: (tx + type.w / 2) * TILE, y: (ty + type.h / 2) * TILE };
  });
  const disguisable = [...new Set(props.filter(p => p.type.disguisable).map(p => p.type.id))].sort();
  const small = [...new Set(props.filter(p => p.type.disguisable && !p.type.scenery).map(p => p.type.id))].sort();
  return { id: def.id, def, w, h, solid, props, disguisable, small };
}

export function wallAt(map: CompiledMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  return map.solid[ty * map.w + tx] === 1;
}

export const tileCenter = ([tx, ty]: [number, number]): [number, number] =>
  [(tx + 0.5) * TILE, (ty + 0.5) * TILE];

// ---------------------------------------------------------------- movement

const EPS = 0.001;

function forEachBlocker(map: CompiledMap, x: number, y: number, half: number,
  visit: (cx: number, cy: number, hw: number, hh: number) => void) {
  const x0 = Math.floor((x - half) / TILE), x1 = Math.floor((x + half) / TILE);
  const y0 = Math.floor((y - half) / TILE), y1 = Math.floor((y + half) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (wallAt(map, tx, ty)) visit((tx + 0.5) * TILE, (ty + 0.5) * TILE, TILE / 2, TILE / 2);
  }
  for (const prop of map.props) {
    if (!prop.type.solid) continue;
    const hw = prop.type.bw / 2, hh = prop.type.bh / 2;
    if (Math.abs(prop.x - x) < half + hw && Math.abs(prop.y - y) < half + hh) visit(prop.x, prop.y, hw, hh);
  }
}

function overlapsBlocker(map: CompiledMap, x: number, y: number, half: number, cx: number, cy: number, hw: number, hh: number) {
  return Math.abs(cx - x) < half + hw - EPS && Math.abs(cy - y) < half + hh - EPS;
}

/** True when a body box at (x, y) touches no wall or solid prop. */
export function bodyFits(map: CompiledMap, x: number, y: number, half = BODY_SIZE / 2) {
  let fits = true;
  forEachBlocker(map, x, y, half, (cx, cy, hw, hh) => { if (overlapsBlocker(map, x, y, half, cx, cy, hw, hh)) fits = false; });
  return fits;
}

/** Footprint in tiles of what a hider looks like: their disguise, or one tile. */
export function shapeOf(disguise: string | null): [number, number] {
  if (!disguise) return [1, 1];
  const type = propType(disguise);
  return [type.w, type.h];
}

/** Top-left tile of the grid-aligned footprint closest to a w x h shape centred at (x, y). */
export function snapAnchor(x: number, y: number, w = 1, h = 1): [number, number] {
  return [Math.round(x / TILE - w / 2), Math.round(y / TILE - h / 2)];
}

/** Centre of a w x h footprint whose top-left tile is (ax, ay): where a real object of that size sits. */
export function anchorCenter(ax: number, ay: number, w = 1, h = 1): [number, number] {
  return [(ax + w / 2) * TILE, (ay + h / 2) * TILE];
}

/**
 * Where a hider may snap to: lined up with the grid exactly like a real object of
 * their shape (top-left tile ax, ay), within CENTER_RANGE and with room to stand. Else null.
 */
export function centerTarget(map: CompiledMap, x: number, y: number, ax: number, ay: number, w = 1, h = 1): [number, number] | null {
  if (!Number.isInteger(ax) || !Number.isInteger(ay)) return null;
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (wallAt(map, ax + dx, ay + dy)) return null;
  const [cx, cy] = anchorCenter(ax, ay, w, h);
  // A little slack covers movement between the guest's drop and the host tick.
  if (Math.hypot(cx - x, cy - y) > CENTER_RANGE + 12 || !bodyFits(map, cx, cy)) return null;
  return [cx, cy];
}

/** Axis-separated move with sliding against walls and solid props. */
export function moveBody(map: CompiledMap, x: number, y: number, dx: number, dy: number,
  half = BODY_SIZE / 2): [number, number] {
  let nx = x + dx;
  if (dx !== 0) {
    forEachBlocker(map, nx, y, half, (cx, cy, hw, hh) => {
      if (!overlapsBlocker(map, nx, y, half, cx, cy, hw, hh)) return;
      if (dx > 0 && cx > x) nx = Math.min(nx, cx - hw - half);
      else if (dx < 0 && cx < x) nx = Math.max(nx, cx + hw + half);
    });
  }
  let ny = y + dy;
  if (dy !== 0) {
    forEachBlocker(map, nx, ny, half, (cx, cy, hw, hh) => {
      if (!overlapsBlocker(map, nx, ny, half, cx, cy, hw, hh)) return;
      if (dy > 0 && cy > y) ny = Math.min(ny, cy - hh - half);
      else if (dy < 0 && cy < y) ny = Math.max(ny, cy + hh + half);
    });
  }
  return [nx, ny];
}

export function inputVector(input: InputState): [number, number] {
  const x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const y = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (x && y) return [x * Math.SQRT1_2, y * Math.SQRT1_2];
  return [x, y];
}

export function stepBody(map: CompiledMap, x: number, y: number, input: InputState, speed: number, dt: number) {
  const [vx, vy] = inputVector(input);
  return moveBody(map, x, y, vx * speed * dt, vy * speed * dt);
}

// ---------------------------------------------------------------- hitscan

function rayBox(ox: number, oy: number, dx: number, dy: number, cx: number, cy: number, hw: number, hh: number) {
  let tmin = -Infinity, tmax = Infinity;
  for (const [o, d, c, h] of [[ox, dx, cx, hw], [oy, dy, cy, hh]]) {
    if (Math.abs(d) < 1e-9) {
      if (o < c - h || o > c + h) return null;
    } else {
      const t1 = (c - h - o) / d, t2 = (c + h - o) / d;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    }
  }
  if (tmax < tmin || tmin < 0) return null; // miss, or origin inside the box
  return tmin;
}

function rayWall(map: CompiledMap, ox: number, oy: number, dx: number, dy: number, range: number) {
  let tx = Math.floor(ox / TILE), ty = Math.floor(oy / TILE);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  let tMaxX = Math.abs(dx) < 1e-9 ? Infinity : ((tx + (dx > 0 ? 1 : 0)) * TILE - ox) / dx;
  let tMaxY = Math.abs(dy) < 1e-9 ? Infinity : ((ty + (dy > 0 ? 1 : 0)) * TILE - oy) / dy;
  const tDeltaX = Math.abs(dx) < 1e-9 ? Infinity : TILE / Math.abs(dx);
  const tDeltaY = Math.abs(dy) < 1e-9 ? Infinity : TILE / Math.abs(dy);
  for (;;) {
    let t: number;
    if (tMaxX < tMaxY) { tx += stepX; t = tMaxX; tMaxX += tDeltaX; }
    else { ty += stepY; t = tMaxY; tMaxY += tDeltaY; }
    if (t > range) return null;
    if (wallAt(map, tx, ty)) return t;
  }
}

/** True when no wall lies on the straight line between two points (props do not block sight). */
export function lineOfSight(map: CompiledMap, x1: number, y1: number, x2: number, y2: number): boolean {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return true;
  if (Math.floor(x1 / TILE) === Math.floor(x2 / TILE) && Math.floor(y1 / TILE) === Math.floor(y2 / TILE)) return true;
  const hit = rayWall(map, x1, y1, (x2 - x1) / len, (y2 - y1) / len, len);
  return hit === null;
}

export function hitBox(player: Player): [number, number] {
  if (player.disguise) {
    const type = propType(player.disguise);
    return [type.bw / 2, type.bh / 2];
  }
  return [BODY_SIZE / 2, BODY_SIZE / 2];
}

export interface ShotResult { hit: 'wall' | 'prop' | 'hider' | 'none'; t: number; seat?: number; prop?: number }

export function castShot(map: CompiledMap, players: Player[], shooter: number,
  ox: number, oy: number, aim: number, range = SHOT_RANGE): ShotResult {
  const dx = Math.cos(aim), dy = Math.sin(aim);
  let best: ShotResult = { hit: 'none', t: range };
  const wall = rayWall(map, ox, oy, dx, dy, range);
  if (wall !== null) best = { hit: 'wall', t: wall };
  for (const prop of map.props) {
    const t = rayBox(ox, oy, dx, dy, prop.x, prop.y, prop.type.bw / 2, prop.type.bh / 2);
    if (t !== null && t < best.t) best = { hit: 'prop', t, prop: prop.index };
  }
  for (const player of players) {
    if (player.seat === shooter || player.role !== 'hider' || player.found || !player.connected) continue;
    const [hw, hh] = hitBox(player);
    const t = rayBox(ox, oy, dx, dy, player.x, player.y, hw, hh);
    // A hider standing on a prop is in front of it, so ties go to the hider.
    if (t !== null && t <= best.t && (best.hit !== 'hider' || t < best.t)) best = { hit: 'hider', t, seat: player.seat };
  }
  return best;
}

// ---------------------------------------------------------------- match state

export type MapResolver = (id: MapId) => CompiledMap;

export interface MatchState {
  now: number;
  settings: Settings;
  phase: Phase;
  players: Player[];
  order: number[];
  mapOrder: MapId[];
  turn: number;
  round: Round | null;
  /** When each seeker last fired (ms). */
  lastShotAt: Record<number, number>;
  /** Infection: bullets left per seeker this round. */
  ammoLeft: Record<number, number>;
  /** Infection: when a newly infected seeker may act (ms). */
  turningUntil: Record<number, number>;
  /** Infection with miss damage: each seeker's health. */
  seekerHp: Record<number, number>;
  /** Chaos: the event running (until when) and when the next one starts (ms). */
  chaos: { kind: ChaosKind | null; until: number; nextAt: number; last: ChaosKind | null };
  /** Chaos 'armed': each hider's weapon and gun shots left. */
  armed: Record<number, { weapon: 'gun' | 'knife'; shots: number }>;
  /** When the seeker's stun ends, and when they can be stunned again (ms). */
  stunnedUntil: number;
  stunImmuneUntil: number;
  inputs: Record<number, InputState>;
  whistles: { at: number; seat: number }[];
  /** While seeking: when each hider may change disguise again (ms). */
  disguiseReadyAt: Record<number, number>;
  rng: number;
  maps: MapResolver;
}

const idle = (): InputState => ({ up: false, down: false, left: false, right: false, aim: 0 });

export function random(state: MatchState): number {
  // mulberry32
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createMatch(settings: Settings, roster: RosterEntry[], maps: MapResolver, seed = Date.now()): MatchState {
  const players = [...roster].sort((a, b) => a.seat - b.seat).map<Player>(entry => ({
    seat: entry.seat, name: entry.name, role: 'hider', x: 0, y: 0, aim: 0,
    disguise: null, found: false, connected: entry.connected, score: 0, hp: HIDER_HEALTH,
  }));
  return {
    now: 0, settings, phase: 'lobby', players, order: [], mapOrder: [], turn: 0, round: null,
    lastShotAt: {}, ammoLeft: {}, turningUntil: {}, seekerHp: {}, inputs: {},
    chaos: { kind: null, until: 0, nextAt: Infinity, last: null }, armed: {}, stunnedUntil: 0, stunImmuneUntil: 0, whistles: [], disguiseReadyAt: {}, rng: seed | 0, maps,
  };
}

export const player = (state: MatchState, seat: number) => state.players.find(p => p.seat === seat);
export const connectedCount = (state: MatchState) => state.players.filter(p => p.connected).length;
export const aliveHiders = (state: MatchState) =>
  state.players.filter(p => p.role === 'hider' && p.connected && !p.found);
export const currentMap = (state: MatchState) => state.round ? state.maps(state.round.map) : null;
export const isInfection = (state: MatchState) => state.settings.mode === 'infection';
export const isKnife = (state: MatchState) => state.settings.mode === 'knife';
export const activeSeekers = (state: MatchState) => state.players.filter(p => p.role === 'seeker' && p.connected);
export const turning = (state: MatchState, seat: number) => state.now < (state.turningUntil[seat] ?? 0);

export function startMatch(state: MatchState): GameEvent[] {
  if (state.phase !== 'lobby') return [];
  state.order = state.players.filter(p => p.connected).map(p => p.seat);
  const choice = state.settings.map;
  // Rotate: a shuffled tour of every map, so each round is somewhere new.
  const tour = [...MAP_IDS];
  for (let i = tour.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [tour[i], tour[j]] = [tour[j], tour[i]];
  }
  state.mapOrder = state.order.map((_, i) => choice === 'rotate' ? tour[i % tour.length] : choice);
  for (const p of state.players) p.score = 0;
  state.turn = 0;
  if (state.order.length < MIN_PLAYERS) return endMatch(state);
  return startRound(state);
}

function startRound(state: MatchState): GameEvent[] {
  while (state.turn < state.order.length && !player(state, state.order[state.turn])?.connected) state.turn++;
  if (state.turn >= state.order.length || connectedCount(state) < MIN_PLAYERS) return endMatch(state);
  const seekerSeat = state.order[state.turn];
  const mapId = state.mapOrder[state.turn];
  const map = state.maps(mapId);
  const lengths = ROUND_LENGTHS[state.settings.length];
  let hiderIndex = 0;
  for (const p of state.players) {
    p.disguise = null;
    p.hp = HIDER_HEALTH;
    p.found = !p.connected; // absent players sit the round out
    p.role = p.seat === seekerSeat ? 'seeker' : 'hider';
    const spot = p.role === 'seeker' ? map.def.seekerSpawn
      : map.def.hiderSpawns[hiderIndex++ % map.def.hiderSpawns.length];
    [p.x, p.y] = tileCenter(spot);
    p.aim = 0;
    state.inputs[p.seat] = idle();
  }
  state.round = {
    index: state.turn, map: mapId, phase: 'hiding', endsAt: state.now + lengths.hide * 1000,
    seekStartedAt: 0, seekerSeat, seekerHealth: SEEKER_HEALTH, ammo: magSize(state), reloadingUntil: 0, result: null,
    startHiders: 0, knife: KNIFE_DURABILITY,
  };
  state.phase = 'hiding';
  state.lastShotAt = {};
  state.ammoLeft = isInfection(state) ? { [seekerSeat]: INFECTION_AMMO } : {};
  state.turningUntil = {};
  state.seekerHp = {};
  state.chaos = { kind: null, until: 0, nextAt: Infinity, last: null };
  state.armed = {};
  state.stunnedUntil = state.stunImmuneUntil = 0;
  state.whistles = [];
  state.disguiseReadyAt = {};
  return [{ kind: 'phase', phase: 'hiding', round: state.turn, result: null }];
}

function beginSeeking(state: MatchState): GameEvent[] {
  const round = state.round!;
  const map = state.maps(round.map);
  const lengths = ROUND_LENGTHS[state.settings.length];
  for (const p of state.players) {
    if (p.role === 'hider' && !p.disguise) {
      // Undecided hiders get a random small object, not a forklift.
      const pool = map.small.length ? map.small : map.disguisable;
      p.disguise = pool[Math.floor(random(state) * pool.length)] ?? null;
    }
  }
  round.phase = 'seeking';
  round.startHiders = aliveHiders(state).length;
  round.seekStartedAt = state.now;
  if (modeOf(state) === 'chaos') state.chaos.nextAt = state.now + CHAOS_FIRST_SECONDS * 1000;
  round.endsAt = state.now + lengths.seek * 1000;
  state.phase = 'seeking';
  state.whistles = whistleSchedule(state.players.filter(p => p.role === 'hider' && !p.found).map(p => p.seat),
    lengths.seek).map(w => ({ at: state.now + w.at * 1000, seat: w.seat }));
  return [{ kind: 'phase', phase: 'seeking', round: round.index, result: null }];
}

/** Whistle times in seconds after seeking starts, staggered by hider seat order. */
export function whistleSchedule(hiderSeats: number[], seekSeconds: number) {
  const out: { at: number; seat: number }[] = [];
  const seats = [...hiderSeats].sort((a, b) => a - b);
  for (let k = 1; k * WHISTLE_INTERVAL < seekSeconds; k++) {
    seats.forEach((seat, i) => {
      const at = k * WHISTLE_INTERVAL + i * WHISTLE_STAGGER;
      if (at < seekSeconds) out.push({ at, seat });
    });
  }
  return out;
}

function endRound(state: MatchState, result: Exclude<RoundResult, null>): GameEvent[] {
  const round = state.round!;
  if (round.phase === 'roundEnd') return [];
  round.phase = 'roundEnd';
  round.result = result;
  round.endsAt = state.now + ROUND_END_SECONDS * 1000;
  round.reloadingUntil = 0;
  state.phase = 'roundEnd';
  state.whistles = [];
  state.chaos = { kind: null, until: 0, nextAt: Infinity, last: null };
  state.armed = {};
  state.stunnedUntil = state.stunImmuneUntil = 0;
  if (result === 'timer' || result === 'health' || result === 'noAmmo' || result === 'knifeBroke') {
    for (const p of aliveHiders(state)) p.score += SCORE_SURVIVE;
  } else if (result === 'lastHider') {
    for (const p of aliveHiders(state)) p.score += SCORE_LAST_HIDER;
  } else if (result === 'allFound') {
    const seeker = player(state, round.seekerSeat);
    if (seeker) seeker.score += SCORE_FIND_ALL;
  }
  return [{ kind: 'phase', phase: 'roundEnd', round: round.index, result }];
}

function endMatch(state: MatchState): GameEvent[] {
  if (state.phase === 'matchEnd') return [];
  state.phase = 'matchEnd';
  if (state.round) state.round.reloadingUntil = 0;
  state.whistles = [];
  return [{ kind: 'phase', phase: 'matchEnd', round: state.round?.index ?? 0, result: state.round?.result ?? null }];
}

// ---------------------------------------------------------------- actions

export function setInput(state: MatchState, seat: number, input: InputState) {
  state.inputs[seat] = input;
}

export function canMove(state: MatchState, p: Player) {
  if (!p.connected || p.found || turning(state, p.seat)) return false;
  if (state.phase === 'hiding') return p.role === 'hider';
  return state.phase === 'seeking';
}

/** Movement speed now: the role's speed times any boost. */
export function speedOf(state: MatchState, p: Player) {
  return (p.role === 'seeker' ? SEEKER_SPEED : HIDER_SPEED) * speedBoost(state, p);
}

export function speedBoost(state: MatchState, p: Player) {
  if (stunned(state, p.seat)) return 0;
  if (lastHiders(state, p)) return LAST_HIDERS_SPEED;
  if (p.role === 'hider' && chaosActive(state, 'sprint')) return CHAOS_SPRINT;
  return 1;
}

/** Distance from a point to the edge of a prop's footprint (0 inside it). */
export function propDistance(prop: PropInstance, x: number, y: number) {
  const dx = Math.max(0, Math.abs(x - prop.x) - prop.type.w * TILE / 2);
  const dy = Math.max(0, Math.abs(y - prop.y) - prop.type.h * TILE / 2);
  return Math.hypot(dx, dy);
}

/** Nearest copyable prop in reach of its footprint, skipping the kind named in `except` (what you already are). */
export function nearestDisguise(map: CompiledMap, x: number, y: number, range = DISGUISE_RANGE, except: string | null = null) {
  let best: PropInstance | null = null;
  let bestD = range;
  for (const prop of map.props) {
    if (!prop.type.disguisable || prop.type.id === except) continue;
    const d = propDistance(prop, x, y);
    if (d <= bestD) { best = prop; bestD = d; }
  }
  return best;
}

export function disguise(state: MatchState, seat: number, propIndex: number): boolean {
  const p = player(state, seat);
  const map = currentMap(state);
  const seeking = state.phase === 'seeking';
  if (!p || !map || (state.phase !== 'hiding' && !seeking) || p.role !== 'hider' || p.found || !p.connected) return false;
  if (!Number.isInteger(propIndex)) return false;
  const prop = map.props[propIndex];
  // A little slack covers movement between the guest's key press and the host tick.
  if (!prop || !prop.type.disguisable || propDistance(prop, p.x, p.y) > DISGUISE_RANGE + 12) return false;
  if (seeking) {
    // Free while hiding; once the seeker is out, each change starts a cooldown.
    if (prop.type.id === p.disguise) return false;
    // Infection's last hiders switch freely.
    if (!lastHiders(state, p)) {
      if (state.now < (state.disguiseReadyAt[seat] ?? 0)) return false;
      state.disguiseReadyAt[seat] = state.now + DISGUISE_COOLDOWN * 1000;
    }
  }
  p.disguise = prop.type.id;
  return true;
}

/**
 * A hider drags themselves onto a nearby spot and lands exactly where a real object of
 * their shape would sit (the centre of a tile for one-tile objects), so hiding
 * well is about choosing the right object and place, not pixel-perfect walking.
 */
export function centerOnTile(state: MatchState, seat: number, tx: number, ty: number): boolean {
  const p = player(state, seat);
  const map = currentMap(state);
  if (!p || !map || p.role !== 'hider' || !canMove(state, p)) return false;
  const target = centerTarget(map, p.x, p.y, tx, ty, ...shapeOf(p.disguise));
  if (!target) return false;
  [p.x, p.y] = target;
  return true;
}

export function shoot(state: MatchState, seat: number, aim: number): GameEvent[] {
  const round = state.round;
  const seeker = player(state, seat);
  const infection = isInfection(state);
  const knife = isKnife(state);
  const revolver = modeOf(state) === 'revolver';
  if (!round || !seeker || state.phase !== 'seeking' || !seeker.connected) return [];
  if (seeker.role === 'hider') return hiderShoot(state, seeker, aim);
  if (stunned(state, seat)) return [];
  if (infection ? seeker.role !== 'seeker' || turning(state, seat) || !canFire(state, seat) : round.seekerSeat !== seat) return [];
  if (!Number.isFinite(aim)) return [];
  if (knife ? round.knife <= 0 : infection ? (state.ammoLeft[seat] ?? 0) <= 0 : round.reloadingUntil > 0 || round.ammo <= 0) return [];
  const delay = (knife ? KNIFE_DELAY : revolver ? REVOLVER_DELAY : FIRE_DELAY) * (chaosActive(state, 'freeShots') ? 0.5 : 1);
  if (state.now - (state.lastShotAt[seat] ?? -Infinity) < (delay - FIRE_TOLERANCE) * 1000) return [];
  state.lastShotAt[seat] = state.now;
  if (infection) state.ammoLeft[seat]--;
  else if (!knife) round.ammo--;
  seeker.aim = aim;
  const map = state.maps(round.map);
  const events: GameEvent[] = [];
  const shotEvent = (t: number, hit: ShotResult['hit']) => events.push({
    kind: 'shot', seat, x1: seeker.x, y1: seeker.y,
    x2: seeker.x + Math.cos(aim) * t, y2: seeker.y + Math.sin(aim) * t, hit,
  });

  let hitHider = false, hitProp = false;
  if (revolver) {
    // The revolver goes through everything, real objects and hiders alike, until a wall.
    const pierce = castPierce(map, state.players, seat, seeker.x, seeker.y, aim);
    shotEvent(pierce.t, pierce.hiders.length ? 'hider' : pierce.props ? 'prop' : pierce.wall ? 'wall' : 'none');
    for (const target of pierce.hiders) hurt(state, player(state, target)!, seeker, HIT_DAMAGE * REVOLVER_FACTOR, events);
    hitHider = pierce.hiders.length > 0;
    hitProp = !hitHider && pierce.props > 0; // only a shot that found no one is a miss
  } else {
    // A knife is a very short shot: only what is within arm's reach.
    const result = castShot(map, state.players, seat, seeker.x, seeker.y, aim, knife ? KNIFE_RANGE : undefined);
    shotEvent(result.t, result.hit);
    if (result.hit === 'hider') {
      hitHider = true;
      const target = player(state, result.seat!)!;
      if (usesHiderHealth(state)) hurt(state, target, seeker, HIT_DAMAGE, events);
      else {
        seeker.score += SCORE_FIND;
        events.push({ kind: 'found', seat: target.seat, by: seat });
        if (infection) infect(state, target);
        else target.found = true;
      }
    }
    hitProp = result.hit === 'prop';
  }

  if (hitHider) {
    const end = infectionEnd(state) ?? (aliveHiders(state).length === 0 ? 'allFound' : null);
    if (end) return [...events, ...endRound(state, end)];
  }
  if (hitProp) {
    const end = missPenalty(state, seat, revolver ? REVOLVER_FACTOR : 1);
    if (end) return [...events, ...endRound(state, end)];
  }
  if (infection) {
    const end = infectionEnd(state);
    if (end) events.push(...endRound(state, end));
  } else if (!knife && round.ammo === 0) {
    round.reloadingUntil = state.now + reloadSeconds(state) * 1000;
    events.push({ kind: 'reload', seat });
  }
  return events;
}

/** Health and Revolver modes: hurt a hider; at 0 health they are found. */
function hurt(state: MatchState, target: Player, by: Player, damage: number, events: GameEvent[]) {
  target.hp = Math.max(0, target.hp - damage);
  if (target.hp > 0) { events.push({ kind: 'hit', seat: target.seat, by: by.seat, hp: target.hp }); return; }
  target.found = true;
  by.score += SCORE_FIND;
  events.push({ kind: 'found', seat: target.seat, by: by.seat });
}

/** A shot or stab into a real object. Returns how the round ends, if it does. */
function missPenalty(state: MatchState, seat: number, factor: number): Exclude<RoundResult, null> | null {
  const round = state.round!;
  if (isKnife(state)) {
    round.knife = Math.max(0, round.knife - 1);
    return round.knife <= 0 ? 'knifeBroke' : null;
  }
  if (isInfection(state)) {
    const cost = state.settings.missDamage ?? 0;
    if (cost > 0) state.seekerHp[seat] = Math.max(0, (state.seekerHp[seat] ?? SEEKER_HEALTH) - cost);
    return infectionEnd(state);
  }
  if (chaosActive(state, 'freeShots')) return null;
  round.seekerHealth = Math.max(0, round.seekerHealth - MISS_COST * factor);
  return round.seekerHealth <= 0 ? 'health' : null;
}

/** Infection: a seeker with health left (when misses cost health). */
export function canFire(state: MatchState, seat: number) {
  return !isInfection(state) || !(state.settings.missDamage ?? 0) || (state.seekerHp[seat] ?? SEEKER_HEALTH) > 0;
}

export const modeOf = (state: MatchState): GameMode => state.settings.mode ?? 'classic';
export const usesHiderHealth = (state: MatchState) => modeOf(state) === 'health' || modeOf(state) === 'revolver';
export const magSize = (state: MatchState) => modeOf(state) === 'revolver' ? REVOLVER_MAG : MAG_SIZE;
const reloadSeconds = (state: MatchState) => modeOf(state) === 'revolver' ? REVOLVER_RELOAD_SECONDS : RELOAD_SECONDS;
export const chaosActive = (state: MatchState, kind: ChaosKind) => state.chaos.kind === kind && state.now < state.chaos.until;

/** Infection: the last few hiders get a speed boost and no disguise cooldown. */
export function lastHiders(state: MatchState, p: Player) {
  return isInfection(state) && state.phase === 'seeking' && p.role === 'hider' && !p.found
    && aliveHiders(state).length <= LAST_HIDERS;
}

/** Everything the shot passes through before a wall: hiders (nearest first) and how many real objects. */
export function castPierce(map: CompiledMap, players: Player[], shooter: number, ox: number, oy: number, aim: number, range = SHOT_RANGE) {
  const dx = Math.cos(aim), dy = Math.sin(aim);
  const wallT = rayWall(map, ox, oy, dx, dy, range);
  const t = wallT ?? range;
  let props = 0;
  for (const prop of map.props) {
    const pt = rayBox(ox, oy, dx, dy, prop.x, prop.y, prop.type.bw / 2, prop.type.bh / 2);
    if (pt !== null && pt < t) props++;
  }
  const hit: { seat: number; t: number }[] = [];
  for (const p of players) {
    if (p.seat === shooter || p.role !== 'hider' || p.found || !p.connected) continue;
    const [hw, hh] = hitBox(p);
    const pt = rayBox(ox, oy, dx, dy, p.x, p.y, hw, hh);
    if (pt !== null && pt < t) hit.push({ seat: p.seat, t: pt });
  }
  return { t, wall: wallT !== null, props, hiders: hit.sort((a, b) => a.t - b.t).map(h => h.seat) };
}

/** Infection: a found hider becomes a seeker where they stand, with a full clip and a short pause. */
function infect(state: MatchState, p: Player) {
  p.role = 'seeker';
  p.disguise = null;
  state.ammoLeft[p.seat] = INFECTION_AMMO;
  state.seekerHp[p.seat] = SEEKER_HEALTH;
  state.turningUntil[p.seat] = state.now + INFECTION_TURN_SECONDS * 1000;
  state.inputs[p.seat] = idle();
}

/** Infection end conditions while seeking, or null to play on. */
function infectionEnd(state: MatchState): Exclude<RoundResult, null> | null {
  if (!isInfection(state) || state.phase !== 'seeking') return null;
  const left = aliveHiders(state).length;
  if (left === 0) return 'allFound';
  // The last hider standing wins (when there were at least two to begin with).
  if (left === 1 && state.round!.startHiders >= 2) return 'lastHider';
  const seekers = activeSeekers(state);
  if (!seekers.length) return 'seekerLeft';
  // Out of bullets, or of health when misses cost health: that seeker cannot shoot any more.
  if (seekers.every(p => (state.ammoLeft[p.seat] ?? 0) <= 0 || !canFire(state, p.seat))) return 'noAmmo';
  return null;
}

export function reload(state: MatchState, seat: number): GameEvent[] {
  const round = state.round;
  if (!round || state.phase !== 'seeking' || round.seekerSeat !== seat || isInfection(state) || isKnife(state)) return [];
  if (round.reloadingUntil > 0 || round.ammo >= magSize(state)) return [];
  round.reloadingUntil = state.now + reloadSeconds(state) * 1000;
  return [{ kind: 'reload', seat }];
}

export function setConnected(state: MatchState, seat: number, connected: boolean): GameEvent[] {
  const p = player(state, seat);
  if (!p || p.connected === connected) return [];
  p.connected = connected;
  if (!connected) state.inputs[seat] = idle();
  if (state.phase === 'lobby' || state.phase === 'matchEnd') return [];
  if (connectedCount(state) < MIN_PLAYERS) return endMatch(state);
  if (state.phase !== 'hiding' && state.phase !== 'seeking') return [];
  if (isInfection(state) && state.phase === 'seeking') {
    const end = infectionEnd(state);
    return end ? endRound(state, end) : [];
  }
  if (!connected && seat === state.round!.seekerSeat) return endRound(state, 'seekerLeft');
  if (aliveHiders(state).length === 0) return endRound(state, 'hidersLeft');
  return [];
}

// ---------------------------------------------------------------- tick

export function step(state: MatchState, dt: number): GameEvent[] {
  state.now += dt * 1000;
  if (state.phase === 'lobby' || state.phase === 'matchEnd' || !state.round) return [];
  const round = state.round;
  const map = state.maps(round.map);
  const events: GameEvent[] = [];

  for (const p of state.players) {
    const input = state.inputs[p.seat];
    if (!input) continue;
    if (p.role === 'seeker' && Number.isFinite(input.aim)) p.aim = input.aim;
    if (!canMove(state, p)) continue;
    [p.x, p.y] = stepBody(map, p.x, p.y, input, speedOf(state, p), dt);
  }

  if (round.reloadingUntil > 0 && state.now >= round.reloadingUntil) {
    round.reloadingUntil = 0;
    round.ammo = magSize(state);
  }
  if (state.phase === 'seeking' && modeOf(state) === 'chaos') events.push(...chaosTick(state));

  if (state.phase === 'seeking') {
    while (state.whistles.length && state.whistles[0].at <= state.now) {
      const { seat } = state.whistles.shift()!;
      const p = player(state, seat);
      if (p && p.connected && !p.found && p.role === 'hider') events.push({ kind: 'whistle', seat, x: p.x, y: p.y });
    }
  }

  if (state.now >= round.endsAt) {
    if (state.phase === 'hiding') events.push(...beginSeeking(state));
    else if (state.phase === 'seeking') events.push(...endRound(state, 'timer'));
    else if (state.phase === 'roundEnd') {
      state.turn++;
      events.push(...startRound(state));
    }
  }
  return events;
}

// ---------------------------------------------------------------- chaos

const CHAOS_KINDS: ChaosKind[] = ['blackout', 'whistles', 'sprint', 'shuffle', 'freeShots', 'armed'];

/** Chaos: end the running event when its time is up, and start a new random one every 25-40 s. */
function chaosTick(state: MatchState): GameEvent[] {
  const c = state.chaos;
  if (c.kind && state.now >= c.until) c.kind = null;
  if (state.now < c.nextAt) return [];
  const pool = CHAOS_KINDS.filter(k => k !== c.last);
  const kind = pool[Math.floor(random(state) * pool.length)];
  const [lo, hi] = CHAOS_GAP_SECONDS;
  c.nextAt = state.now + (lo + random(state) * (hi - lo)) * 1000;
  return startChaos(state, kind);
}

/** Start one Chaos event now. */
export function startChaos(state: MatchState, kind: ChaosKind): GameEvent[] {
  const c = state.chaos;
  c.last = kind;
  const events: GameEvent[] = [{ kind: 'chaos', event: kind }];
  const map = currentMap(state)!;
  if (kind === 'whistles') {
    // Every hider whistles at once.
    for (const p of aliveHiders(state)) events.push({ kind: 'whistle', seat: p.seat, x: p.x, y: p.y });
  } else if (kind === 'shuffle') {
    // Every hider turns into a random small object, wherever they stand.
    for (const p of aliveHiders(state)) p.disguise = map.small[Math.floor(random(state) * map.small.length)] ?? p.disguise;
  } else {
    c.kind = kind;
    c.until = state.now + CHAOS_SECONDS[kind] * 1000;
    // Armed: each hider gets a gun or a knife, at random.
    if (kind === 'armed') {
      state.armed = {};
      for (const p of aliveHiders(state)) {
        state.armed[p.seat] = random(state) < 0.5 ? { weapon: 'gun', shots: ARMED_GUN_SHOTS } : { weapon: 'knife', shots: 0 };
      }
    }
  }
  return events;
}

/** Is this player the seeker and stunned right now? */
export function stunned(state: MatchState, seat: number) {
  return state.round?.seekerSeat === seat && state.now < state.stunnedUntil;
}

/** Chaos 'armed': a hider's weapon, while the event runs. */
export function armedWith(state: MatchState, seat: number) {
  return chaosActive(state, 'armed') ? state.armed[seat] ?? null : null;
}

/**
 * Chaos 'armed': a hider fires (gun, 3 shots) or stabs (knife, arm's reach) at the seeker.
 * Real objects and walls stop it; a hit stuns the seeker for 5 s. Other players only learn
 * where the sound came from: no tracer is sent.
 */
function hiderShoot(state: MatchState, p: Player, aim: number): GameEvent[] {
  const arms = armedWith(state, p.seat);
  const round = state.round!;
  if (!arms || p.found || !Number.isFinite(aim)) return [];
  if (arms.weapon === 'gun' && arms.shots <= 0) return [];
  if (state.now - (state.lastShotAt[p.seat] ?? -Infinity) < (ARMED_DELAY - FIRE_TOLERANCE) * 1000) return [];
  state.lastShotAt[p.seat] = state.now;
  if (arms.weapon === 'gun') arms.shots--;
  const map = state.maps(round.map);
  const seeker = player(state, round.seekerSeat);
  const range = arms.weapon === 'knife' ? KNIFE_RANGE : SHOT_RANGE;
  let hit = false;
  if (seeker?.connected) {
    const t = rayBox(p.x, p.y, Math.cos(aim), Math.sin(aim), seeker.x, seeker.y, BODY_SIZE / 2, BODY_SIZE / 2);
    const blocked = castShot(map, [], p.seat, p.x, p.y, aim, range).t; // walls and real objects
    hit = t !== null && t <= range && t < blocked;
  }
  const events: GameEvent[] = [{ kind: 'hiderShot', seat: p.seat, x: p.x, y: p.y, weapon: arms.weapon, hit }];
  if (hit && state.now >= state.stunImmuneUntil) {
    state.stunnedUntil = state.now + STUN_SECONDS * 1000;
    state.stunImmuneUntil = state.stunnedUntil + STUN_GRACE_SECONDS * 1000;
    events.push({ kind: 'stun', seat: round.seekerSeat, by: p.seat, ms: STUN_SECONDS * 1000 });
  }
  return events;
}

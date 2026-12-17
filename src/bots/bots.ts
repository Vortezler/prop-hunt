// Computer players for solo games. Bots live next to the host simulation and act
// only through the same validated messages a guest sends (input, disguise, shoot,
// reload), so the rules treat them like anyone else.
//
// Hider bots pick one spot during hiding (a free tile beside an object of the
// type they copy), walk there, copy it, and stay still.
//
// The seeker bot only uses what a player could see or hear:
// - movement of a hider on its screen (the same area a player's camera shows,
//   walls block the view),
// - an object that is clearly out of place close by: off the tile grid, standing
//   inside furniture, left on a hider spawn point, or with no object of the same
//   kind anywhere near (it knows the map's real layout, as a regular player would),
// - noise: whistles, and footsteps of a hider moving close by.
// It walks over and shoots the objects nearest to where it heard something, which
// costs it health when it guesses wrong.
import {
  DISGUISE_RANGE, FIRE_DELAY, HIDER_SPEED, KNIFE_DELAY, KNIFE_RANGE, REVOLVER_DELAY, TILE, TICK_HZ,
} from '../shared/constants';
import type { GameEvent, InputState, Player } from '../shared/types';
import type { HostSim } from '../sim/host';
import { armedWith, canFire, castShot, chaosActive, currentMap, isInfection, isKnife, magSize, propDistance, speedOf, usesHiderHealth, lineOfSight, player, turning, type CompiledMap, type PropInstance } from '../sim/world';
import { centerOf, navFor, pathTo, reach, tileOf, walkable, type Nav, type Tile } from './nav';

export const BOT_NAMES = ['Pip', 'Moss', 'Juniper', 'Biscuit', 'Wren', 'Clove', 'Tuck', 'Nell'];

const VIEW_X = 15 * TILE; // about what a player's camera shows: 30 x 17 tiles
const VIEW_Y = 8.5 * TILE;
const NOTICE_RANGE = 6 * TILE; // close enough to spot an out-of-place object
const FOOTSTEP_RANGE = 4 * TILE;
const SHOOT_RANGE = 9 * TILE;
const OFF_GRID = 8; // px from the tile grid that looks wrong
const REACTION_MS: [number, number] = [350, 700];
const SHOT_GAP_MS = 450;
const AIM_ERROR = 0.025; // radians, standard deviation
const LOW_HEALTH = 20;

interface Walker { path: Tile[]; lastX: number; lastY: number; stuck: number }

interface Bot {
  seat: number;
  seq: number;
  round: number;
  walker: Walker;
  // hider
  spot?: Tile;
  copyProp?: number;
  roamAt?: number; // while seeking: when to look for a new spot (ms)
  armedShotAt?: number; // Chaos 'armed': earliest next shot (ms)
  moving: boolean;
  disguiseTryAt: number;
  settleTryAt: number;
  // seeker
  seen: Map<number, { x: number; y: number; d: string | null }>;
  target?: { seat: number; readyAt: number; shots: number; until: number };
  investigate?: { x: number; y: number; budget: number; readyAt: number; arrived: boolean; until: number; candidates?: Candidate[] };
  noises: { x: number; y: number; budget: number }[]; // heard but not yet checked, oldest first
  ignore: Map<number, number>; // seat -> until (ms)
  shotAt: Set<string>; // objects already shot at this round
  lastShotAt: number;
  repathAt: number;
}

interface Candidate { x: number; y: number; key: string; prop?: number; blockedSince?: number }

export type Rng = () => number;

/** Seeded random numbers (mulberry32) so tests can replay a match. */
export function seededRng(seed: number): Rng {
  let t = seed | 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export class BotDriver {
  private bots: Bot[];
  private reserved = new Map<number, Tile[]>(); // round -> spots taken by hider bots
  private heard: { x: number; y: number }[] = [];

  constructor(private host: HostSim, seats: number[], private rng: Rng = Math.random) {
    this.bots = seats.map(seat => ({
      seat, seq: 0, round: -1, walker: { path: [], lastX: 0, lastY: 0, stuck: 0 },
      seen: new Map(), ignore: new Map(), shotAt: new Set(), lastShotAt: -Infinity, repathAt: 0, noises: [],
      moving: false, disguiseTryAt: 0, settleTryAt: 0,
    }));
  }

  private gauss() {
    const u = this.rng() || 1e-9, v = this.rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  private between([a, b]: [number, number]) { return a + this.rng() * (b - a); }

  /** Events from the last host tick: the seeker bot listens for whistles and learns from its own shots. */
  hear(events: GameEvent[]) {
    for (const ev of events) {
      if (ev.kind === 'whistle') {
        this.heard.push({ x: ev.x, y: ev.y });
        // A hider bot that just whistled often moves away soon after.
        const bot = this.bots.find(b => b.seat === ev.seat);
        if (bot && this.rng() < 0.5) bot.roamAt = Math.min(bot.roamAt ?? Infinity, this.host.state.now + this.between([1500, 4000]));
      }
      // A hider's shot or stab (Chaos 'armed') is a noise like a whistle.
      if (ev.kind === 'hiderShot') this.heard.push({ x: ev.x, y: ev.y });
      if (ev.kind === 'found') for (const bot of this.bots) if (bot.target?.seat === ev.seat) bot.target = undefined;
      // Health and Revolver: a bot that wounded something keeps after it.
      if (ev.kind === 'hit') {
        const bot = this.bots.find(b => b.seat === ev.by);
        if (bot) bot.target = { seat: ev.seat, readyAt: this.host.state.now + SHOT_GAP_MS, shots: 0, until: this.host.state.now + 10000 };
      }
      // Chaos shuffle: every object changed at once; that tells a seeker nothing.
      if (ev.kind === 'chaos' && ev.event === 'shuffle') for (const bot of this.bots) bot.seen.clear();
    }
  }

  /** Called once per host tick, before HostSim.update. */
  tick(dt = 1 / TICK_HZ) {
    const state = this.host.state;
    const round = state.round;
    const map = currentMap(state);
    const heard = this.heard;
    this.heard = [];
    if (!round || !map || (state.phase !== 'hiding' && state.phase !== 'seeking')) return;
    const nav = navFor(map);
    for (const bot of this.bots) {
      const me = player(state, bot.seat);
      if (!me || !me.connected) continue;
      if (bot.round !== round.index) this.resetRound(bot, round.index);
      if (me.role === 'hider') this.hider(bot, me, map, nav, dt);
      else this.seeker(bot, me, map, nav, dt, heard);
    }
  }

  private resetRound(bot: Bot, round: number) {
    bot.round = round;
    bot.walker = { path: [], lastX: 0, lastY: 0, stuck: 0 };
    bot.spot = undefined;
    bot.copyProp = undefined;
    bot.roamAt = undefined;
    bot.moving = false;
    bot.disguiseTryAt = 0;
    bot.settleTryAt = 0;
    bot.seen.clear();
    bot.target = undefined;
    bot.investigate = undefined;
    bot.noises = [];
    bot.ignore.clear();
    bot.shotAt.clear();
    bot.lastShotAt = -Infinity;
  }

  private send(bot: Bot, msg: object) {
    this.host.receive(bot.seat, msg);
  }

  private input(bot: Bot, input: InputState) {
    this.send(bot, { t: 'input', seq: ++bot.seq, ...input });
  }

  // ---------------------------------------------------------------- walking

  /** Input that moves one step along the walker's path (one axis at a time, so corners never snag). */
  private walk(bot: Bot, me: Player, speed: number, dt: number, aim: number): InputState {
    const w = bot.walker;
    const input: InputState = { up: false, down: false, left: false, right: false, aim };
    const half = (speed * dt) / 2;
    while (w.path.length) {
      const [cx, cy] = centerOf(w.path[0]);
      const dx = cx - me.x, dy = cy - me.y;
      const ax = Math.abs(dx) > half, ay = Math.abs(dy) > half;
      if (!ax && !ay) { w.path.shift(); continue; }
      // Line up on the smaller axis first, then travel along the larger one.
      const horizontal = ax && ay ? Math.abs(dx) < Math.abs(dy) : ax;
      if (horizontal) { input.right = dx > 0; input.left = dx < 0; }
      else { input.down = dy > 0; input.up = dy < 0; }
      break;
    }
    if (w.path.length) {
      if (Math.hypot(me.x - w.lastX, me.y - w.lastY) < 0.5) w.stuck++;
      else w.stuck = 0;
      if (w.stuck > TICK_HZ) w.path = []; // blocked: let the caller pick again
    }
    w.lastX = me.x;
    w.lastY = me.y;
    return input;
  }

  private goTo(bot: Bot, nav: Nav, me: Player, goal: Tile) {
    const r = reach(nav, tileOf(me.x, me.y));
    bot.walker.path = pathTo(nav, r, goal) ?? [];
    bot.walker.stuck = 0;
    return bot.walker.path.length > 0 || (tileOf(me.x, me.y)[0] === goal[0] && tileOf(me.x, me.y)[1] === goal[1]);
  }

  // ---------------------------------------------------------------- hider

  private hider(bot: Bot, me: Player, map: CompiledMap, nav: Nav, dt: number) {
    const state = this.host.state;
    const round = state.round!;
    const now = state.now;
    const still: InputState = { up: false, down: false, left: false, right: false, aim: 0 };
    if (me.found) { this.input(bot, still); return; }
    if (state.phase === 'hiding') {
      const left = round.endsAt - now;
      if (!bot.spot) this.chooseSpot(bot, me, map, nav, Math.max(3, Math.floor(((left / 1000 - 3) * HIDER_SPEED * 0.85) / TILE)));
      this.input(bot, this.walk(bot, me, speedOf(this.host.state, me), dt, 0));
      if (!bot.walker.path.length) this.settle(bot, me);
      if (!bot.walker.path.length && bot.copyProp !== undefined && map.props[bot.copyProp].type.id !== me.disguise) {
        this.send(bot, { t: 'disguise', propIndex: bot.copyProp });
      }
      // Running out of time: copy whatever is in reach.
      if (!me.disguise && left < 1500) {
        const near = nearestDisguisable(map, me.x, me.y);
        if (near) this.send(bot, { t: 'disguise', propIndex: near.index });
      }
      return;
    }

    // Seeking: now and then move to a new spot, but never while a seeker is in sight.
    // (Infection has several seekers; watch the closest one in view.)
    const seeker = state.players
      .filter(s => s.role === 'seeker' && s.connected && Math.abs(s.x - me.x) <= VIEW_X && Math.abs(s.y - me.y) <= VIEW_Y
        && lineOfSight(map, me.x, me.y, s.x, s.y))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    const seekerSeen = !!seeker;
    // Chaos 'armed': fire at a seeker who comes close, now and then (about once every 2 s).
    const arms = armedWith(state, me.seat);
    if (arms && seeker && seeker.seat === round.seekerSeat && (arms.weapon === 'knife' || arms.shots > 0)) {
      const dist = Math.hypot(seeker.x - me.x, seeker.y - me.y);
      const reach = arms.weapon === 'knife' ? KNIFE_RANGE - 8 : 7 * TILE;
      if (dist <= reach && now >= (bot.armedShotAt ?? 0) && this.rng() < dt / 2) {
        bot.armedShotAt = now + 1000;
        this.send(bot, { t: 'shoot', aim: Math.atan2(seeker.y - me.y, seeker.x - me.x), id: Math.floor(now) });
      }
    }
    bot.roamAt ??= now + this.between([25000, 70000]);
    if (!bot.moving && now >= bot.roamAt) {
      bot.roamAt = now + this.between([40000, 90000]);
      if (!seekerSeen && this.chooseSpot(bot, me, map, nav, 14, 3)) bot.moving = true;
    }
    let input = still;
    if (bot.moving) {
      const close = seekerSeen && Math.hypot(seeker!.x - me.x, seeker!.y - me.y) <= 8 * TILE;
      if (!close) input = this.walk(bot, me, speedOf(this.host.state, me), dt, 0); // freeze while the seeker is close and in sight
      if (!bot.walker.path.length) { bot.moving = false; this.settle(bot, me); }
    }
    this.input(bot, input);
    // Settled at a new spot: copy the object beside it once the cooldown allows.
    if (!bot.moving && bot.copyProp !== undefined && map.props[bot.copyProp].type.id !== me.disguise && now >= bot.disguiseTryAt) {
      bot.disguiseTryAt = now + 500;
      this.send(bot, { t: 'disguise', propIndex: bot.copyProp });
    }
  }

  /** Arrived: stand exactly on the spot's centre, as a human would by dragging. */
  private settle(bot: Bot, me: Player) {
    const now = this.host.state.now;
    if (!bot.spot || now < bot.settleTryAt) return;
    const [cx, cy] = centerOf(bot.spot);
    if (me.x === cx && me.y === cy) return;
    bot.settleTryAt = now + 1000; // at most once a second, so a refused snap cannot use up the message budget
    this.send(bot, { t: 'center', tx: bot.spot[0], ty: bot.spot[1] });
  }

  /** Pick a free tile beside a copyable object, between minTiles and maxTiles away; false when none fits. */
  private chooseSpot(bot: Bot, me: Player, map: CompiledMap, nav: Nav, maxTiles: number, minTiles = 0): boolean {
    const r = reach(nav, tileOf(me.x, me.y));
    const budget = maxTiles;
    const taken = (this.reserved.get(bot.round) ?? []).filter(t => t !== bot.spot);
    const [sx, sy] = map.def.seekerSpawn;
    const options: { tile: Tile; prop: number; weight: number }[] = [];
    for (let ty = 1; ty < nav.h - 1; ty++) for (let tx = 1; tx < nav.w - 1; tx++) {
      const i = ty * nav.w + tx;
      const d = r.dist[i];
      if (d < minTiles || d > budget || nav.occupied[i] || !walkable(nav, tx, ty)) continue;
      if (Math.abs(tx - sx) + Math.abs(ty - sy) < 4) continue;
      if (taken.some(([ox, oy]) => Math.abs(ox - tx) + Math.abs(oy - ty) < 4)) continue;
      for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
        const index = nav.propAt[ny * nav.w + nx];
        if (index < 0) continue;
        const type = map.props[index].type;
        if (!type.disguisable || type.scenery || type.w !== 1 || type.h !== 1) continue;
        // More copies of the same kind nearby blend in better.
        const copies = map.props.filter(p => p.type.id === type.id && Math.abs(p.x - (tx + 0.5) * TILE) <= 3 * TILE
          && Math.abs(p.y - (ty + 0.5) * TILE) <= 3 * TILE).length;
        options.push({ tile: [tx, ty], prop: index, weight: copies });
      }
    }
    if (!options.length) { bot.spot ??= tileOf(me.x, me.y); return false; }
    let pick = this.rng() * options.reduce((s, o) => s + o.weight, 0);
    let choice = options[0];
    for (const o of options) { pick -= o.weight; if (pick <= 0) { choice = o; break; } }
    bot.spot = choice.tile;
    bot.copyProp = choice.prop;
    taken.push(choice.tile);
    this.reserved.set(bot.round, taken);
    bot.walker.path = pathTo(nav, r, choice.tile) ?? [];
    return true;
  }

  // ---------------------------------------------------------------- seeker

  private seeker(bot: Bot, me: Player, map: CompiledMap, nav: Nav, dt: number, heard: { x: number; y: number }[]) {
    const state = this.host.state;
    const round = state.round!;
    const now = state.now;
    const infection = isInfection(state);
    const ammo = infection ? (canFire(state, me.seat) ? state.ammoLeft[me.seat] ?? 0 : 0) : round.ammo;
    const knife = isKnife(state);
    // How close the bot must be to fire: arm's reach with a knife.
    const reachOf = knife ? KNIFE_RANGE - 8 : SHOOT_RANGE;
    const maxShots = usesHiderHealth(state) ? 6 : 3;
    const dark = chaosActive(state, 'blackout');
    if (state.phase !== 'seeking' || turning(state, me.seat)) { this.input(bot, { up: false, down: false, left: false, right: false, aim: me.aim }); return; }
    if (infection && ammo <= 0) {
      // Out of bullets: nothing left to do but wander.
      bot.target = undefined; bot.investigate = undefined; bot.noises = [];
      if (!bot.walker.path.length) this.patrol(bot, me, nav);
      this.input(bot, this.walk(bot, me, speedOf(this.host.state, me), dt, me.aim));
      return;
    }

    // Perception.
    for (const h of state.players) {
      if (h.role !== 'hider' || h.found || !h.connected) { bot.seen.delete(h.seat); continue; }
      const last = bot.seen.get(h.seat);
      bot.seen.set(h.seat, { x: h.x, y: h.y, d: h.disguise });
      if ((bot.ignore.get(h.seat) ?? 0) > now || bot.target?.seat === h.seat) continue;
      const moved = !!last && Math.hypot(h.x - last.x, h.y - last.y) > 0.5;
      // Seeing an object turn into a different object gives a hider away too.
      const changed = !!last && last.d !== h.disguise;
      const dist = Math.hypot(h.x - me.x, h.y - me.y);
      let visible = Math.abs(h.x - me.x) <= VIEW_X && Math.abs(h.y - me.y) <= VIEW_Y && lineOfSight(map, me.x, me.y, h.x, h.y);
      if (visible && dark) {
        // Blackout: only what the flashlight (or the glow around the seeker) shows.
        let off = Math.abs(Math.atan2(h.y - me.y, h.x - me.x) - me.aim) % (Math.PI * 2);
        if (off > Math.PI) off = Math.PI * 2 - off;
        visible = dist <= 2.8 * TILE || (dist <= 10 * TILE && off <= 0.45);
      }
      if (visible && !bot.target && (moved || changed || !h.disguise || (dist <= NOTICE_RANGE && outOfPlace(map, navFor(map), h)))) {
        bot.target = { seat: h.seat, readyAt: now + this.between(REACTION_MS), shots: 0, until: now + 8000 };
        bot.investigate = undefined;
      } else if (moved && dist <= FOOTSTEP_RANGE && !bot.target) {
        this.startInvestigate(bot, h.x + this.gauss() * 10, h.y + this.gauss() * 10, 2, now);
      }
    }
    for (const noise of heard) bot.noises.push({ x: noise.x + this.gauss() * 14, y: noise.y + this.gauss() * 14, budget: 3 });
    if (bot.noises.length > 6) bot.noises.splice(0, bot.noises.length - 6);
    if (!bot.target && !bot.investigate && bot.noises.length) {
      // Check the closest remembered noise first.
      bot.noises.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
      const next = bot.noises.shift()!;
      this.startInvestigate(bot, next.x, next.y, next.budget, now);
    }

    // Reload when quiet.
    if (!infection && !knife && round.ammo < Math.min(5, magSize(state)) && round.reloadingUntil === 0 && !bot.target
      && round.ammo < magSize(state)) this.send(bot, { t: 'reload' });

    let aim = me.aim;
    let move: InputState | null = null;
    if (bot.target) {
      const h = player(state, bot.target.seat);
      if (!h || h.found || !h.connected || h.role !== 'hider' || now > bot.target.until || bot.target.shots >= maxShots) {
        if (h && !h.found) bot.ignore.set(h.seat, now + 20000);
        bot.target = undefined;
      } else {
        const dist = Math.hypot(h.x - me.x, h.y - me.y);
        aim = Math.atan2(h.y - me.y, h.x - me.x);
        if (dist <= reachOf && lineOfSight(map, me.x, me.y, h.x, h.y) && clearShot(map, me, h.x, h.y)) {
          bot.walker.path = [];
          if (now >= bot.target.readyAt && this.fire(bot, round, now, aim + this.gauss() * AIM_ERROR)) {
            bot.target.shots++;
            bot.target.readyAt = now + SHOT_GAP_MS;
          }
        } else if (now >= bot.repathAt || !bot.walker.path.length) {
          bot.repathAt = now + 500;
          this.goTo(bot, nav, me, tileOf(h.x, h.y));
        }
      }
    } else if (bot.investigate) {
      // Infection has no health; low ammo makes the bot just as careful.
      move = this.doInvestigate(bot, me, map, nav, now, infection ? (ammo <= 6 ? 10 : 100) : round.seekerHealth);
      if (move) aim = move.aim;
    }
    if (!bot.target && !bot.investigate && !bot.walker.path.length) this.patrol(bot, me, nav);
    const input = this.walk(bot, me, speedOf(this.host.state, me), dt, aim);
    if (bot.walker.path.length && !bot.target && !(bot.investigate?.arrived)) {
      const [cx, cy] = centerOf(bot.walker.path[0]);
      input.aim = Math.atan2(cy - me.y, cx - me.x);
    }
    this.input(bot, input);
  }

  private fire(bot: Bot, round: NonNullable<HostSim['state']['round']>, now: number, aim: number) {
    const state = this.host.state;
    const empty = isInfection(state) ? (state.ammoLeft[bot.seat] ?? 0) <= 0 : round.reloadingUntil > 0 || round.ammo <= 0;
    const delay = isKnife(state) ? KNIFE_DELAY : state.settings.mode === 'revolver' ? REVOLVER_DELAY : FIRE_DELAY;
    if (empty || now - bot.lastShotAt < Math.max(SHOT_GAP_MS, delay * 1000 + 20)) return false;
    bot.lastShotAt = now;
    this.send(bot, { t: 'shoot', aim, id: Math.floor(now) });
    return true;
  }

  private startInvestigate(bot: Bot, x: number, y: number, budget: number, now: number) {
    bot.investigate = { x, y, budget, readyAt: now, arrived: false, until: now + 20000 };
    bot.walker.path = [];
  }

  private doInvestigate(bot: Bot, me: Player, map: CompiledMap, nav: Nav, now: number, health: number): InputState | null {
    const inv = bot.investigate!;
    if (now > inv.until) { bot.investigate = undefined; return null; }
    const dist = Math.hypot(inv.x - me.x, inv.y - me.y);
    const canSee = dist <= 4 * TILE && lineOfSight(map, me.x, me.y, inv.x, inv.y);
    const here = tileOf(me.x, me.y);
    const goalTile = nearestWalkable(nav, tileOf(inv.x, inv.y));
    const close = dist <= 1.5 * TILE || (!!goalTile && goalTile[0] === here[0] && goalTile[1] === here[1]);
    if (!inv.arrived && !canSee && !close) {
      if (!bot.walker.path.length && now >= bot.repathAt) {
        bot.repathAt = now + 500;
        if (!goalTile || !this.goTo(bot, nav, me, goalTile)) bot.investigate = undefined;
      }
      return null;
    }
    if (!inv.arrived) {
      inv.arrived = true;
      bot.walker.path = [];
      inv.readyAt = now + this.between(REACTION_MS);
      inv.candidates = this.candidatesNear(bot, map, inv.x, inv.y);
      if (health <= LOW_HEALTH) inv.budget = Math.min(inv.budget, 1);
    }
    const next = inv.candidates?.find(c => !bot.shotAt.has(c.key));
    if (!next || inv.budget <= 0) { bot.investigate = undefined; return null; }
    const aim = Math.atan2(next.y - me.y, next.x - me.x);
    const round = this.host.state.round!;
    // With a knife it must be within arm's reach as well as in view.
    const tooFar = isKnife(this.host.state) && Math.hypot(next.x - me.x, next.y - me.y) > KNIFE_RANGE - 8;
    if (tooFar || !lineOfSight(map, me.x, me.y, next.x, next.y) || !clearShot(map, me, next.x, next.y, next.prop)) {
      // Furniture in the way: step closer, and give up on this one after a while.
      next.blockedSince ??= now;
      if (now - next.blockedSince > (tooFar ? 7000 : 4000)) { bot.shotAt.add(next.key); return null; }
      if (!bot.walker.path.length && now >= bot.repathAt) {
        bot.repathAt = now + 700;
        const goal = nearestWalkable(nav, tileOf(next.x, next.y));
        if (goal) this.goTo(bot, nav, me, goal);
      }
      return null;
    }
    bot.walker.path = [];
    if (now >= inv.readyAt && this.fire(bot, round, now, aim + this.gauss() * AIM_ERROR)) {
      bot.shotAt.add(next.key);
      inv.budget--;
      inv.readyAt = now + SHOT_GAP_MS + 200;
    }
    return { up: false, down: false, left: false, right: false, aim };
  }

  /** Objects a hider could be, nearest to the heard point first: real props of copyable kinds and disguised hiders. */
  private candidatesNear(bot: Bot, map: CompiledMap, x: number, y: number): Candidate[] {
    const out: (Candidate & { d: number })[] = [];
    for (const p of map.props) {
      if (!p.type.disguisable) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= 1.6 * TILE) out.push({ x: p.x, y: p.y, key: 'p' + p.index, prop: p.index, d });
    }
    for (const h of this.host.state.players) {
      if (h.seat === bot.seat || h.role !== 'hider' || h.found || !h.connected || !h.disguise) continue;
      const d = Math.hypot(h.x - x, h.y - y);
      // Keyed by position: to the seeker it is just another object.
      if (d <= 1.6 * TILE) out.push({ x: h.x, y: h.y, key: 'o' + Math.round(h.x) + ',' + Math.round(h.y), d });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  private patrol(bot: Bot, me: Player, nav: Nav) {
    const r = reach(nav, tileOf(me.x, me.y));
    const far: number[] = [];
    for (let i = 0; i < r.dist.length; i++) if (r.dist[i] >= 8) far.push(i);
    if (!far.length) return;
    const i = far[Math.floor(this.rng() * far.length)];
    bot.walker.path = pathTo(nav, r, [i % nav.w, Math.floor(i / nav.w)]) ?? [];
  }
}

function nearestDisguisable(map: CompiledMap, x: number, y: number): PropInstance | null {
  let best: PropInstance | null = null;
  let bestD = DISGUISE_RANGE + 8;
  for (const p of map.props) {
    if (!p.type.disguisable) continue;
    const d = propDistance(p, x, y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function nearestWalkable(nav: Nav, [tx, ty]: Tile): Tile | null {
  for (let r = 0; r < 4; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (walkable(nav, tx + dx, ty + dy)) return [tx + dx, ty + dy];
    }
  }
  return null;
}

/** An object that a regular player who knows the map would notice as wrong. */
export function outOfPlace(map: CompiledMap, nav: Nav, h: Player): boolean {
  if (!h.disguise) return true;
  const type = map.props.find(p => p.type.id === h.disguise)?.type;
  if (!type) return true; // a kind of object this map does not have
  const fx = h.x / TILE - type.w / 2, fy = h.y / TILE - type.h / 2;
  if (Math.abs(fx - Math.round(fx)) * TILE > OFF_GRID || Math.abs(fy - Math.round(fy)) * TILE > OFF_GRID) return true;
  const [tx, ty] = tileOf(h.x, h.y);
  // Nothing stands on a hider spawn point; a hider who never moved is easy to spot.
  if (map.def.hiderSpawns.some(([sx, sy]) => sx === tx && sy === ty)) return true;
  const under = nav.propAt[ty * nav.w + tx];
  if (under >= 0 && map.props[under].type.id !== 'mat') return true; // standing inside furniture
  return !map.props.some(p => p.type.id === type.id && Math.abs(p.x - h.x) <= 3 * TILE && Math.abs(p.y - h.y) <= 3 * TILE);
}

/** The seeker can see furniture: is the line to the target free of other real objects and walls? */
function clearShot(map: CompiledMap, me: Player, x: number, y: number, ownProp?: number): boolean {
  const dist = Math.hypot(x - me.x, y - me.y);
  const hit = castShot(map, [], me.seat, me.x, me.y, Math.atan2(y - me.y, x - me.x), dist);
  if (hit.hit === 'none') return true;
  if (hit.hit === 'prop' && hit.prop === ownProp) return true;
  return hit.t >= dist - 18;
}

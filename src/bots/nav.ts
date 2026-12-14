// Tile navigation for bots: which tiles can be walked, and shortest 4-way paths.
// Every player uses the same 22 px box, which fits any 1-tile gap, so whole tiles
// are enough (the same reasoning as scripts/check-maps.ts).
import { TILE } from '../shared/constants';
import { wallAt, type CompiledMap } from '../sim/world';

export interface Nav {
  map: CompiledMap;
  w: number;
  h: number;
  /** Walls and solid prop footprints. */
  blocked: Uint8Array;
  /** Any prop footprint, solid or not: a hider standing here would overlap furniture. */
  occupied: Uint8Array;
  /** Prop index whose footprint covers the tile, or -1. */
  propAt: Int32Array;
}

const cache = new Map<CompiledMap, Nav>();

export function navFor(map: CompiledMap): Nav {
  let nav = cache.get(map);
  if (nav) return nav;
  const { w, h } = map;
  const blocked = new Uint8Array(w * h);
  const occupied = new Uint8Array(w * h);
  const propAt = new Int32Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wallAt(map, x, y)) blocked[y * w + x] = 1;
  map.def.props.forEach(([, tx, ty], index) => {
    const type = map.props[index].type;
    for (let dy = 0; dy < type.h; dy++) for (let dx = 0; dx < type.w; dx++) {
      const i = (ty + dy) * w + tx + dx;
      occupied[i] = 1;
      propAt[i] = index;
      if (type.solid) blocked[i] = 1;
    }
  });
  nav = { map, w, h, blocked, occupied, propAt };
  cache.set(map, nav);
  return nav;
}

export type Tile = [number, number];

export const tileOf = (x: number, y: number): Tile => [Math.floor(x / TILE), Math.floor(y / TILE)];
export const centerOf = ([tx, ty]: Tile): [number, number] => [(tx + 0.5) * TILE, (ty + 0.5) * TILE];

export function walkable(nav: Nav, tx: number, ty: number) {
  return tx >= 0 && ty >= 0 && tx < nav.w && ty < nav.h && !nav.blocked[ty * nav.w + tx];
}

export interface Reach { dist: Int16Array; prev: Int32Array; start: number }

/** Breadth-first distances (in tiles) from a tile to every walkable tile. */
export function reach(nav: Nav, from: Tile): Reach {
  const { w, h } = nav;
  const dist = new Int16Array(w * h).fill(-1);
  const prev = new Int32Array(w * h).fill(-1);
  const start = from[1] * w + from[0];
  if (from[0] < 0 || from[1] < 0 || from[0] >= w || from[1] >= h) return { dist, prev, start };
  dist[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const x = i % w, y = (i - x) / w;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!walkable(nav, nx, ny)) continue;
      const j = ny * w + nx;
      if (dist[j] !== -1) continue;
      dist[j] = dist[i] + 1;
      prev[j] = i;
      queue.push(j);
    }
  }
  return { dist, prev, start };
}

/** Tiles from just after the start up to the goal, or null when unreachable. */
export function pathTo(nav: Nav, r: Reach, goal: Tile): Tile[] | null {
  let i = goal[1] * nav.w + goal[0];
  if (r.dist[i] < 0) return null;
  const out: Tile[] = [];
  while (i !== r.start && i >= 0) {
    out.push([i % nav.w, Math.floor(i / nav.w)]);
    i = r.prev[i];
  }
  return out.reverse();
}

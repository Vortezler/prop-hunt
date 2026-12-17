// Small helper for writing maps: start solid, carve rooms and doors, place props.
// The result is a plain MapDef (character grid + prop list).
import { MAP_H, MAP_W } from '../shared/constants';
import type { MapId } from '../shared/types';
import { propType } from './props';
import { isWall, type MapDef } from './types';

export class MapBuilder {
  private cells: string[][];
  private list: MapDef['props'] = [];
  private taken: Uint8Array; // tiles with a prop
  private solid: Uint8Array; // tiles players cannot walk through

  constructor(private id: MapId, private name: string, readonly w = MAP_W, readonly h = MAP_H) {
    this.cells = Array.from({ length: h }, () => Array(w).fill('#'));
    this.taken = new Uint8Array(w * h);
    this.solid = new Uint8Array(w * h);
  }

  private has(set: Uint8Array, x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && set[y * this.w + x] === 1;
  }

  private wall(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h || isWall(this.cells[y][x]); }

  /** Is a footprint all floor and free of other props? */
  free(x: number, y: number, w = 1, h = 1) {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      if (this.wall(x + dx, y + dy) || this.has(this.taken, x + dx, y + dy)) return false;
    }
    return true;
  }

  /** Carve an inclusive rectangle of floor. */
  room(x0: number, y0: number, x1: number, y1: number, floor = '.') {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.cells[y][x] = floor;
    return this;
  }

  /** Fill an inclusive rectangle with wall (containers, pillars, a pond's edge). */
  block(x0: number, y0: number, x1: number, y1: number) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.cells[y][x] = '#';
    return this;
  }

  /** A walled building on open ground: wall outline, `floor` inside. Add doors after. */
  building(x0: number, y0: number, x1: number, y1: number, floor: string) {
    this.block(x0, y0, x1, y1);
    return this.room(x0 + 1, y0 + 1, x1 - 1, y1 - 1, floor);
  }

  /** Props on a grid inside a rectangle (every sx, sy tiles), only where there is room. */
  grid(types: string[], x0: number, y0: number, x1: number, y1: number, sx: number, sy: number) {
    let k = 0;
    for (let y = y0; y <= y1; y += sy) for (let x = x0; x <= x1; x += sx) this.maybe(types[k++ % types.length], x, y);
    return this;
  }

  /** Two-tile doorway. 'h' opens (x,y) and (x+1,y); 'v' opens (x,y) and (x,y+1). */
  door(x: number, y: number, dir: 'h' | 'v', floor = '.') {
    this.cells[y][x] = floor;
    if (dir === 'h') this.cells[y][x + 1] = floor;
    else this.cells[y + 1][x] = floor;
    return this;
  }

  /** Place one prop by its top-left tile. */
  p(type: string, x: number, y: number) {
    this.list.push([type, x, y]);
    const t = propType(type);
    for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) {
      const tx = x + dx, ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
      this.taken[ty * this.w + tx] = 1;
      if (t.solid) this.solid[ty * this.w + tx] = 1;
    }
    return this;
  }

  private walkable(x: number, y: number) { return !this.wall(x, y) && !this.has(this.solid, x, y); }

  /**
   * Would a one-tile prop here be safe to add? It must leave the floor around it connected
   * (no corner pockets, no blocked one-tile passages) and keep itself and its neighbours
   * reachable for copying. Non-solid props never block, so they only need to be reachable.
   */
  safe(type: string, x: number, y: number) {
    const t = propType(type);
    if (t.w !== 1 || t.h !== 1 || !this.free(x, y)) return false;
    const near: [number, number][] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) near.push([x + dx, y + dy]);
    if (!near.some(([nx, ny]) => this.walkable(nx, ny))) return false;
    if (!t.solid) return true;
    const open = (nx: number, ny: number) => this.walkable(nx, ny) && (nx !== x || ny !== y);
    // Every prop around this spot must keep a walkable tile beside it.
    for (const [nx, ny] of near) {
      if (!this.has(this.taken, nx, ny)) continue;
      let reach = false;
      for (let dy = -1; dy <= 1 && !reach; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && open(nx + dx, ny + dy)) { reach = true; break; }
      if (!reach) return false;
    }
    // The walkable tiles beside it must still reach each other without it. Searching a small
    // window is enough: if they only meet far away, skipping this one decoration costs nothing.
    const sides = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dy]) => [x + dx, y + dy] as [number, number]).filter(([nx, ny]) => open(nx, ny));
    if (sides.length <= 1) return sides.length === 1 || !this.walkable(x, y);
    const R = 6, size = 2 * R + 1;
    const seen = new Uint8Array(size * size);
    const at = (nx: number, ny: number) => (ny - y + R) * size + (nx - x + R);
    const inWindow = (nx: number, ny: number) => Math.abs(nx - x) <= R && Math.abs(ny - y) <= R;
    seen[at(sides[0][0], sides[0][1])] = 1;
    const queue = [sides[0]];
    while (queue.length) {
      const [cx, cy] = queue.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!inWindow(nx, ny) || seen[at(nx, ny)] || !open(nx, ny)) continue;
        seen[at(nx, ny)] = 1;
        queue.push([nx, ny]);
      }
    }
    return sides.every(([nx, ny]) => seen[at(nx, ny)] === 1);
  }

  /** Place only if the footprint is free floor; for decorating busy rooms. */
  maybe(type: string, x: number, y: number) {
    const t = propType(type);
    if (t.w === 1 && t.h === 1 ? this.safe(type, x, y) : this.free(x, y, t.w, t.h)) this.p(type, x, y);
    return this;
  }

  /**
   * Line the inside walls of a room (x0..x1, y0..y1 inclusive) with one-tile props, cycling
   * through `types` every `step` tiles. Tiles beside a doorway, or already used, are skipped,
   * so the middle of the room stays open and every door stays usable.
   */
  edge(x0: number, y0: number, x1: number, y1: number, types: string[], step = 2, offset = 0) {
    const ring: [number, number][] = [];
    for (let x = x0; x <= x1; x++) ring.push([x, y0]);
    for (let y = y0 + 1; y <= y1; y++) ring.push([x1, y]);
    for (let x = x1 - 1; x >= x0; x--) ring.push([x, y1]);
    for (let y = y1 - 1; y > y0; y--) ring.push([x0, y]);
    const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    let k = 0;
    ring.forEach(([x, y], i) => {
      if ((i + offset) % step !== 0 || !this.safe(types[k % types.length], x, y)) return;
      // A floor tile just outside the room is a doorway: keep its approach clear.
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!inside(x + dx, y + dy) && !this.wall(x + dx, y + dy)) return;
      }
      this.p(types[k++ % types.length], x, y);
    });
    return this;
  }

  /** Place copies of a prop at several tiles. */
  ps(type: string, spots: [number, number][]) {
    for (const [x, y] of spots) this.p(type, x, y);
    return this;
  }

  /** A row of props from x0 to x1 inclusive, every `step` tiles. */
  row(type: string, x0: number, x1: number, y: number, step = 1) {
    for (let x = x0; x <= x1; x += step) this.p(type, x, y);
    return this;
  }

  col(type: string, x: number, y0: number, y1: number, step = 1) {
    for (let y = y0; y <= y1; y += step) this.p(type, x, y);
    return this;
  }

  /**
   * Small objects need at least `min` copies so a hider copying one has company. Add the
   * missing copies on safe tiles against a wall or furniture, as close as possible to the
   * existing ones, keeping clear of the spawn points.
   */
  private topUp(min: number, keepClear: [number, number][]) {
    const counts = new Map<string, [number, number][]>();
    for (const [id, x, y] of this.list) {
      const t = propType(id);
      if (t.scenery) continue;
      if (!counts.has(id)) counts.set(id, []);
      counts.get(id)!.push([x, y]);
    }
    const clear = (x: number, y: number) => keepClear.every(([sx, sy]) => Math.abs(sx - x) > 1 || Math.abs(sy - y) > 1);
    const against = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.wall(x + dx, y + dy) || this.has(this.taken, x + dx, y + dy));
    for (const [id, spots] of counts) {
      while (spots.length < min) {
        // Cheap tests first, nearest first; the costly safety check only until one passes.
        const options: [number, number, number][] = [];
        for (let y = 1; y < this.h - 1; y++) for (let x = 1; x < this.w - 1; x++) {
          if (!this.free(x, y) || !clear(x, y) || !against(x, y)) continue;
          const d = Math.min(...spots.map(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y)));
          if (d >= 2) options.push([d, x, y]);
        }
        options.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
        const pick = options.find(([, x, y]) => this.safe(id, x, y));
        const best: [number, number] | null = pick ? [pick[1], pick[2]] : null;
        if (!best) break;
        this.p(id, best[0], best[1]);
        spots.push(best);
      }
    }
  }

  done(seekerSpawn: [number, number], hiderSpawns: [number, number][], minCopies = 4): MapDef {
    this.topUp(minCopies, [seekerSpawn, ...hiderSpawns]);
    return {
      id: this.id, name: this.name, grid: this.cells.map(row => row.join('')),
      props: this.list, seekerSpawn, hiderSpawns,
    };
  }
}

// Small helper for writing maps: start solid, carve rooms and doors, place props.
// The result is a plain MapDef (character grid + prop list).
import { MAP_H, MAP_W } from '../shared/constants';
import type { MapId } from '../shared/types';
import type { MapDef } from './types';

export class MapBuilder {
  private cells: string[][];
  private list: MapDef['props'] = [];

  constructor(private id: MapId, private name: string) {
    this.cells = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
  }

  /** Carve an inclusive rectangle of floor. */
  room(x0: number, y0: number, x1: number, y1: number, floor = '.') {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.cells[y][x] = floor;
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

  done(seekerSpawn: [number, number], hiderSpawns: [number, number][]): MapDef {
    return {
      id: this.id, name: this.name, grid: this.cells.map(row => row.join('')),
      props: this.list, seekerSpawn, hiderSpawns,
    };
  }
}

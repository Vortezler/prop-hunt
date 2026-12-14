import type { MapId } from '../shared/types';

// Grid characters: '#' wall; every other character is walkable floor.
// '.' wood, ',' tile, '_' carpet, '"' grass, ':' concrete, '=' linoleum, '~' rug.
export interface MapDef {
  id: MapId;
  name: string;
  grid: string[];
  props: [type: string, tx: number, ty: number][];
  seekerSpawn: [number, number];
  hiderSpawns: [number, number][];
}

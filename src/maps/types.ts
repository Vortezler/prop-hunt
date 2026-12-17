import type { MapId } from '../shared/types';

// Grid characters: '#' wall and 'w' water block movement and shots; every other
// character is walkable floor: '.' wood, ',' tile, '_' carpet, '"' grass,
// ':' concrete, '=' linoleum, '~' rug, '+' checkerboard, 'i' freezer, '^' asphalt,
// '%' dirt, 's' sand, '$' dark wood, '*' marble, '&' rubber, 'p' pool tile,
// 'o' office carpet, 'h' hospital tile, 'r' red carpet, 'd' steel deck, 'k' planks.
export const isWall = (c: string | undefined) => c === '#' || c === 'w';
export interface MapDef {
  id: MapId;
  name: string;
  grid: string[];
  props: [type: string, tx: number, ty: number][];
  seekerSpawn: [number, number];
  hiderSpawns: [number, number][];
}

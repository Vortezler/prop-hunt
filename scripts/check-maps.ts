// Validates every map: size, walled border, prop counts and copies, spawns, reachability.
// Run: npm run check:maps
import { MAP_DEFS } from '../src/maps/index';
import { PROPS } from '../src/maps/props';
import { MAX_PLAYERS } from '../src/shared/constants';
import { isWall, type MapDef } from '../src/maps/types';

const PROPS_PER_TILE = 0.09; // props needed per tile of map area (a 40 x 30 map needs 108)
const MIN_SIZE = [28, 20];
const MIN_TYPES = 12;      // copyable object kinds per map
const MIN_SMALL_TYPES = 8; // of which small (non-scenery) kinds
const MIN_COPIES = 4;

export function checkMap(def: MapDef): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.push(`${def.id}: ${m}`);
  const { grid } = def;
  const MAP_H = grid.length, MAP_W = grid[0]?.length ?? 0;
  if (grid.some(r => r.length !== MAP_W)) err('grid rows differ in length');
  if (MAP_W < MIN_SIZE[0] || MAP_H < MIN_SIZE[1]) err(`grid ${MAP_W}x${MAP_H} is smaller than ${MIN_SIZE.join('x')}`);
  const MIN_PROPS = Math.round(PROPS_PER_TILE * MAP_W * MAP_H);
  const wall = (x: number, y: number) => x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || isWall(grid[y][x]);
  for (let x = 0; x < MAP_W; x++) if (!wall(x, 0) || !wall(x, MAP_H - 1)) err(`border open at column ${x}`);
  for (let y = 0; y < MAP_H; y++) if (!wall(0, y) || !wall(MAP_W - 1, y)) err(`border open at row ${y}`);

  // Footprints
  const owner = new Map<string, number>();
  const solidTile = new Set<string>();
  def.props.forEach(([id, tx, ty], i) => {
    const type = PROPS.get(id);
    if (!type) { err(`unknown prop ${id}`); return; }
    for (let y = ty; y < ty + type.h; y++) for (let x = tx; x < tx + type.w; x++) {
      const key = x + ',' + y;
      if (wall(x, y)) err(`${id} #${i} at ${tx},${ty} overlaps a wall at ${key}`);
      if (owner.has(key)) err(`${id} #${i} at ${tx},${ty} overlaps prop #${owner.get(key)} at ${key}`);
      owner.set(key, i);
      if (type.solid) solidTile.add(key);
    }
  });

  // Counts
  if (def.props.length < MIN_PROPS) err(`${def.props.length} props, need ${MIN_PROPS}`);
  const copies = new Map<string, number>();
  // Small objects need several copies so hiders can blend in; scenery can be one-off.
  for (const [id] of def.props) if (PROPS.get(id) && !PROPS.get(id)!.scenery) copies.set(id, (copies.get(id) ?? 0) + 1);
  if (copies.size < MIN_SMALL_TYPES) err(`${copies.size} small object types, need ${MIN_SMALL_TYPES}`);
  const kinds = new Set(def.props.map(([id]) => id));
  if (kinds.size < MIN_TYPES) err(`${kinds.size} object types, need ${MIN_TYPES}`);
  for (const [id, n] of copies) if (n < MIN_COPIES) err(`only ${n} copies of ${id}, need ${MIN_COPIES}`);

  // Spawns
  const open = (x: number, y: number) => !wall(x, y) && !solidTile.has(x + ',' + y);
  const [sx, sy] = def.seekerSpawn;
  if (!open(sx, sy)) err('seeker spawn is blocked');
  const corner = Math.min(sx, MAP_W - 1 - sx) <= 8 && Math.min(sy, MAP_H - 1 - sy) <= 8;
  if (!corner) err('seeker spawn must be in a corner');
  if (def.hiderSpawns.length < MAX_PLAYERS - 1) err(`need ${MAX_PLAYERS - 1} hider spawns`);
  for (const [x, y] of def.hiderSpawns) {
    if (!open(x, y)) err(`hider spawn ${x},${y} is blocked`);
    if (x < 8 || x > MAP_W - 9 || y < 6 || y > MAP_H - 7) err(`hider spawn ${x},${y} is not central`);
  }

  // Reachability from the first hider spawn over walkable tiles (4-neighbour, body fits a tile).
  const seen = new Set<string>();
  const queue: [number, number][] = [def.hiderSpawns[0]];
  seen.add(queue[0].join(','));
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, key = nx + ',' + ny;
      if (!seen.has(key) && open(nx, ny)) { seen.add(key); queue.push([nx, ny]); }
    }
  }
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (open(x, y) && !seen.has(x + ',' + y)) err(`unreachable tile ${x},${y}`);
  }
  if (!seen.has(def.seekerSpawn.join(','))) err('seeker spawn unreachable');
  // Every prop must be copyable from a reachable tile touching its footprint.
  def.props.forEach(([id, tx, ty], i) => {
    const type = PROPS.get(id);
    if (!type?.disguisable) return;
    let ok = false;
    for (let y = ty - 1; y <= ty + type.h && !ok; y++) for (let x = tx - 1; x <= tx + type.w; x++) {
      const inside = x >= tx && x < tx + type.w && y >= ty && y < ty + type.h;
      if (seen.has(`${x},${y}`) && !(inside && solidTile.has(`${x},${y}`))) { ok = true; break; }
    }
    if (!ok) err(`${id} #${i} at ${tx},${ty} cannot be reached to copy`);
  });
  return errors;
}

const all = MAP_DEFS.flatMap(def => {
  const errors = checkMap(def);
  const types = new Set(def.props.filter(([id]) => PROPS.get(id)?.disguisable).map(([id]) => id));
  console.log(`${def.id}: ${def.grid[0].length}x${def.grid.length}, ${def.props.length} props, ${types.size} copyable types`);
  return errors;
});
if (all.length) {
  for (const e of all.slice(0, Number(process.env.MAX_ERRORS ?? 60))) console.error('  ' + e);
  if (all.length > Number(process.env.MAX_ERRORS ?? 60)) console.error(`  ...and ${all.length - Number(process.env.MAX_ERRORS ?? 60)} more`);
  process.exit(1);
}
console.log('All maps OK.');

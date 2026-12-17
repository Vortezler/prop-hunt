import type { MapId } from '../shared/types';
import type { MapDef } from './types';
import { house } from './house';
import { school } from './school';
import { warehouse } from './warehouse';
import { diner } from './diner';
import { campsite } from './campsite';
import { garage } from './garage';
import { office } from './office';
import { gym } from './gym';
import { library } from './library';
import { apartments } from './apartments';
import { hospital } from './hospital';
import { hotel } from './hotel';
import { harbor } from './harbor';
import { compileMap, type CompiledMap } from '../sim/world';

export const MAP_DEFS: MapDef[] = [
  house, school, warehouse, diner, campsite, garage, office, gym, library, apartments, hospital, hotel, harbor,
];

const compiled = new Map<MapId, CompiledMap>();
export function getMap(id: MapId): CompiledMap {
  let map = compiled.get(id);
  if (!map) {
    const def = MAP_DEFS.find(d => d.id === id);
    if (!def) throw new Error('Unknown map ' + id);
    map = compileMap(def);
    compiled.set(id, map);
  }
  return map;
}

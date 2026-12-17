import { MapBuilder } from './build';

// Campsite (small, 34 x 26): open grass with a ranger hut (seeker), three cabins,
// a tool shed, tents, a campfire ring, picnic tables and lots of trees.
const b = new MapBuilder('campsite', 'Campsite', 34, 26)
  .room(1, 1, 32, 24, '"')
  .building(1, 1, 8, 7, ':')     // ranger hut (seeker)
  .building(11, 2, 18, 8, '.')   // cabin A
  .building(23, 2, 31, 8, '.')   // cabin B
  .building(2, 15, 10, 23, '.')  // cabin C
  .building(23, 15, 31, 23, ':') // tool shed
  .room(14, 15, 19, 20, ',')     // campfire stones
  .door(4, 7, 'h', ':')          // hut
  .door(14, 8, 'h', '.')         // cabin A
  .door(26, 8, 'h', '.')         // cabin B
  .door(5, 15, 'h', '.')         // cabin C
  .door(23, 18, 'v', ':');       // shed (west wall)

// Ranger hut
b.p('box', 2, 2).p('radio', 7, 2).p('bucket', 2, 6).p('backpack', 7, 6).p('lamp', 7, 4);
// Cabins: bunk, wardrobe, and small things.
b.p('bed', 12, 3).p('wardrobe', 16, 3).p('backpack', 17, 7).p('lamp', 12, 7).p('basket', 15, 5).p('cushion', 17, 5);
b.p('bed', 29, 3).p('table', 24, 3).p('chair', 24, 4).p('chair', 25, 4).p('backpack', 24, 7).p('lamp', 30, 7)
  .p('basket', 28, 6).p('cushion', 27, 5);
b.p('bed', 8, 16).p('bookshelf', 3, 16).p('side_table', 3, 22).p('backpack', 9, 22).p('lamp', 6, 22)
  .p('cushion', 4, 19).p('radio', 9, 19).p('basket', 3, 19);
// Tool shed
b.p('workbench', 24, 16).p('toolbox', 28, 16).p('toolbox', 30, 16).p('drum', 30, 22).p('tire', 24, 22)
  .p('tire', 25, 22).p('cone', 30, 19).p('bucket', 27, 22).p('crate', 24, 19);
// Campfire ring: cushions and logs (drums) around a bucket of water.
b.ps('cushion', [[15, 16], [18, 16], [15, 19], [18, 19]]).p('bucket', 16, 17).p('drum', 17, 18)
  .ps('stool', [[14, 17], [19, 17]]);
// Tents (gym mats) and picnic tables.
b.p('mat', 11, 11).p('mat', 28, 11).p('table', 6, 10).ps('stool', [[6, 9], [7, 9], [6, 11], [7, 11]])
  .p('table', 22, 11).ps('stool', [[22, 12], [23, 12]]);
// Trees and camp clutter around the edges and between the buildings.
b.edge(1, 1, 32, 24, ['plant', 'plant', 'barrel', 'plant', 'tire', 'plant', 'backpack'], 2, 1);
b.ps('plant', [[10, 3], [20, 3], [20, 7], [10, 7], [13, 22], [20, 22], [12, 13], [20, 13], [3, 12], [31, 13]])
  .ps('barrel', [[21, 9], [9, 13]]).ps('cone', [[11, 18], [21, 15], [12, 24], [21, 21]])
  .ps('backpack', [[13, 10], [26, 10]]).ps('bucket', [[19, 9], [8, 9]]).ps('box', [[22, 14], [9, 9]])
  .ps('radio', [[19, 23], [15, 23]]).ps('lamp', [[13, 14], [21, 14]]);

export const campsite = b.done([4, 4], [[12, 12], [14, 12], [16, 12], [18, 12], [20, 12]]);

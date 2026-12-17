import { MapBuilder } from './build';

// Diner (28 x 20, 4 rooms): a checkerboard dining hall with booths and stool tables,
// the kitchen's cooking line, a walk-in freezer, and the back alley (seeker).
const b = new MapBuilder('diner', 'Diner', 28, 20)
  .room(1, 1, 17, 12, '+')   // dining hall
  .room(19, 1, 26, 9, ',')   // kitchen
  .room(19, 11, 26, 18, 'i') // walk-in freezer
  .room(1, 14, 17, 18, '^')  // back alley (seeker)
  .door(18, 5, 'v', ',')     // hall -> kitchen
  .door(22, 10, 'h', 'i')    // kitchen -> freezer
  .door(14, 13, 'h', '^')    // hall -> alley
  .door(18, 15, 'v', '^');   // alley -> freezer

// Dining hall: booths down the left wall, stool tables in the middle, two booths at the
// bottom, the jukebox in the corner.
for (const y of [1, 5, 9]) b.p('booth', 1, y).p('diner_table', 1, y + 1).p('booth', 1, y + 2);
for (const [x, y] of [[6, 3], [10, 3], [6, 7], [10, 7]] as [number, number][]) b.p('diner_table', x, y).p('swivel_stool', x - 1, y).p('swivel_stool', x + 1, y);
b.p('booth', 5, 11).p('booth', 9, 11).p('jukebox', 17, 1).ps('swivel_stool', [[16, 3], [16, 8]])
  .ps('milkshake', [[6, 2], [10, 8], [2, 4]]).ps('condiments', [[10, 2], [6, 8], [2, 8]])
  .edge(1, 1, 17, 12, ['milkshake', 'condiments', 'swivel_stool'], 3, 1);
// Kitchen: griddle, fryers and prep tables on the back wall, an island in the middle.
b.p('griddle', 19, 1).p('fryer', 21, 1).p('fryer', 22, 1).p('steel_table', 24, 1).p('stock_pot', 26, 1)
  .p('steel_table', 21, 5).p('steel_table', 23, 5)
  .edge(19, 1, 26, 9, ['stock_pot', 'fryer', 'condiments'], 2, 1);
// Freezer: chest freezers and stacked ice.
b.p('freezer_chest', 19, 11).p('freezer_chest', 25, 11).p('freezer_chest', 19, 18)
  .ps('ice_block', [[21, 14], [23, 14], [25, 14], [21, 17], [23, 17], [25, 17]]);
// Back alley: dumpsters, bags, a hydrant.
b.p('dumpster', 4, 14).p('dumpster', 9, 18).ps('trash_bag', [[6, 14], [7, 14], [11, 18], [12, 18]])
  .ps('hydrant', [[12, 14], [1, 18]]).edge(1, 14, 17, 18, ['trash_bag', 'hydrant', 'ice_block'], 3);

export const diner = b.done([2, 16], [[8, 6], [12, 6], [13, 9], [12, 10], [14, 6]]);

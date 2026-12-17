import { MapBuilder } from './build';

// Campsite (32 x 22, outdoors, 5 areas): the ranger cabin (seeker), a tent clearing,
// the campfire circle, a picnic meadow, and the lake shore with a dock.
const b = new MapBuilder('campsite', 'Campsite', 32, 22)
  .room(1, 1, 30, 20, '"')
  .building(0, 0, 9, 7, '.')  // ranger cabin
  .door(4, 7, 'h', '.')
  .room(10, 9, 17, 15, '%')   // campfire circle (dirt)
  .room(18, 12, 30, 20, 's')  // lake shore (sand)
  .room(21, 15, 30, 20, 'w')  // the lake
  .room(24, 15, 25, 19, 'k'); // dock

// Ranger cabin: bunks (sleeping bags), lanterns and supplies.
b.ps('sleeping_bag', [[1, 1], [3, 1], [1, 3]]).p('lantern', 8, 1).p('cooler', 8, 6)
  .edge(1, 1, 8, 6, ['firewood', 'tackle_box', 'lantern', 'cooler'], 2, 1);
// Tent clearing
b.p('tent', 13, 2).p('tent', 18, 2).p('tent', 23, 2).p('tent', 27, 4).p('tent', 15, 6)
  .ps('sleeping_bag', [[12, 4], [20, 5], [25, 2], [29, 7]]).ps('lantern', [[17, 4], [22, 4], [26, 7]]);
// Campfire circle: the fire, logs to sit on, stumps and a woodpile.
b.p('campfire', 13, 12).p('log', 12, 10).p('log', 12, 14).ps('stump', [[11, 12], [15, 12]])
  .ps('firewood', [[16, 10], [10, 15]]).p('cooler', 17, 14);
// Picnic meadow
b.p('picnic_table', 2, 10).p('picnic_table', 5, 13).p('picnic_table', 2, 16).p('picnic_table', 5, 19)
  .ps('cooler', [[4, 10], [7, 16]]).ps('bush', [[8, 10], [1, 13], [8, 19], [1, 19]]);
// Lake shore: canoes pulled up on the sand, gear on the dock.
b.p('canoe', 18, 12).p('canoe', 26, 13).ps('life_ring', [[22, 13], [24, 17]]).p('tackle_box', 25, 19)
  .ps('stump', [[19, 17], [18, 20]]);
// Pines and bushes around the edges.
b.p('pine_tree', 10, 1).p('pine_tree', 30, 1).p('pine_tree', 30, 9).p('pine_tree', 9, 17).p('pine_tree', 16, 18)
  .p('pine_tree', 20, 7).ps('bush', [[11, 7], [29, 11], [14, 20], [12, 18]])
  .edge(1, 1, 30, 20, ['bush', 'stump', 'lantern', 'firewood'], 5);

export const campsite = b.done([4, 3], [[14, 8], [16, 13], [11, 9], [21, 9], [23, 10]]);

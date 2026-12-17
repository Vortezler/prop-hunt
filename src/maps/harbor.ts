import { MapBuilder } from './build';

// Harbor (huge, 64 x 46): an open concrete yard with stacks of shipping
// containers (solid blocks) forming lanes, a guard booth (seeker), a big
// warehouse shed, a port office, a fuel depot and wooden piers along the water.
const b = new MapBuilder('harbor', 'Harbor', 64, 46)
  .room(1, 1, 62, 44, ':')
  .room(1, 38, 62, 44, '.')       // piers
  .building(1, 1, 8, 7, ':')      // guard booth (seeker)
  .building(34, 2, 50, 14, ':')   // warehouse shed
  .building(52, 2, 62, 10, '_')   // port office
  .building(52, 26, 62, 34, ',')  // fuel depot
  .door(4, 7, 'h', ':').door(40, 14, 'h', ':').door(34, 7, 'v', ':').door(56, 10, 'h', '_').door(52, 29, 'v', ',');
// Containers: 6 x 2 stacks in rows, leaving 3-tile lanes.
for (const y of [11, 16, 26, 31]) for (const x of [11, 20]) b.block(x, y, x + 5, y + 1);
for (const y of [18, 23]) for (const x of [36, 44]) b.block(x, y, x + 5, y + 1);
b.block(3, 24, 4, 32);            // a crane base
// The water's edge: bollards (drums) and mooring posts between pier tiles.
b.block(10, 43, 15, 44).block(30, 43, 35, 44).block(50, 43, 55, 44);

// Guard booth
b.p('teacher_desk', 2, 2).p('chair', 3, 3).p('radio', 7, 2).p('lamp', 7, 6).p('bin', 2, 6);
// Warehouse shed: shelving rows and pallets.
for (const y of [5, 8]) b.p('shelving', 36, y).p('shelving', 41, y).maybe('shelving', 45, y);
b.p('forklift', 40, 11).p('pallet_jack', 36, 12).edge(35, 3, 49, 13, ['crate', 'box', 'pallet', 'barrel'], 2, 1);
// Port office
b.p('teacher_desk', 55, 4).p('chair', 56, 5).p('bookshelf', 60, 3).p('sofa', 53, 9).p('vending', 61, 9).p('globe', 53, 3)
  .p('plant', 61, 6).p('radio', 58, 3).p('plant', 53, 6).p('lamp', 61, 4).p('bin', 57, 9);
// Fuel depot
b.grid(['drum', 'barrel', 'drum'], 54, 28, 60, 32, 2, 2).p('cone', 53, 33).p('cone', 61, 33);
// Yard: pallets and crates stacked beside the containers, barrels, tires, cones.
for (const y of [13, 28, 33]) b.row('crate', 11, 16, y, 2).row('barrel', 20, 25, y, 2);
for (const y of [9, 29]) b.row('pallet', 11, 16, y, 2).row('box', 20, 25, y, 2);
b.row('drum', 36, 41, 16, 2).row('tire', 44, 49, 16, 2).row('crate', 36, 41, 21, 2).row('barrel', 44, 49, 21, 2)
  .row('pallet', 36, 41, 25, 2).row('cone', 44, 49, 25, 2);
b.p('forklift', 28, 5).p('forklift', 28, 34).p('pallet_jack', 6, 20).p('pallet_jack', 50, 37);
b.ps('cone', [[10, 3], [12, 3], [30, 20], [30, 24], [17, 36], [26, 36], [7, 35], [56, 22]])
  .ps('tire', [[14, 5], [16, 5], [6, 12], [6, 14], [58, 14], [60, 14], [32, 30], [32, 32]])
  .ps('toolbox', [[22, 5], [24, 5], [10, 20], [12, 20], [58, 19], [60, 19], [40, 29], [42, 29]])
  .ps('bucket', [[18, 3], [2, 36], [62, 36], [40, 34], [8, 30], [57, 24]]);
// More cargo along the lanes (only where it leaves room to walk).
const cargo = ['crate', 'barrel', 'pallet', 'drum', 'tire', 'box'];
b.grid(cargo, 10, 3, 32, 3, 3, 1).grid(cargo, 6, 36, 60, 36, 3, 1).grid(cargo, 18, 14, 30, 14, 4, 1)
  .grid(cargo, 33, 16, 33, 36, 1, 3).grid(cargo, 51, 12, 51, 24, 1, 3).grid(cargo, 10, 24, 18, 24, 4, 1)
  .grid(cargo, 36, 28, 48, 28, 4, 1).grid(cargo, 9, 9, 9, 33, 1, 4).grid(cargo, 44, 31, 48, 35, 2, 2)
  .grid(['cone', 'bucket', 'toolbox'], 12, 18, 28, 18, 4, 1).grid(['crate', 'pallet'], 56, 37, 61, 37, 2, 1);
// Piers: crates, barrels and coiled rope (tires) along the planks.
b.edge(1, 38, 62, 44, ['barrel', 'crate', 'tire', 'pallet', 'drum', 'box'], 3, 1);
b.edge(1, 1, 62, 44, ['crate', 'barrel', 'cone', 'pallet', 'box'], 3, 2);

export const harbor = b.done([4, 4], [[24, 22], [26, 22], [28, 22], [30, 22], [32, 22]]);

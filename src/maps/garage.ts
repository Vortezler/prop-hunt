import { MapBuilder } from './build';

// Garage (small, 38 x 26): break room (seeker), office and parts store on top,
// a big workshop floor with service bays, and restroom, tire store and paint
// booth along the bottom.
const b = new MapBuilder('garage', 'Garage', 38, 26)
  .room(1, 1, 7, 5, ',')       // break room (seeker)
  .room(9, 1, 16, 5, '_')      // office
  .room(18, 1, 36, 5, ':')     // parts store
  .room(1, 7, 36, 18, ':')     // workshop
  .room(1, 20, 6, 24, ',')     // restroom
  .room(8, 20, 20, 24, ':')    // tire store
  .room(22, 20, 36, 24, '=')   // paint booth
  .door(8, 2, 'v', '_')
  .door(4, 6, 'h', ':')
  .door(12, 6, 'h', ':')
  .door(17, 2, 'v', ':')
  .door(26, 6, 'h', ':')
  .door(32, 6, 'h', ':')
  .door(3, 19, 'h', ',')
  .door(13, 19, 'h', ':')
  .door(28, 19, 'h', '=');

// Break room
b.p('fridge', 1, 1).p('counter', 2, 1).p('sink', 3, 1).p('table', 5, 3).p('chair', 5, 2).p('chair', 6, 4)
  .p('vending', 7, 1).p('bin', 1, 5).p('radio', 7, 5);
// Office
b.p('teacher_desk', 11, 2).p('chair', 12, 3).p('bookshelf', 15, 1).p('plant', 9, 1).p('lamp', 16, 5).p('bin', 9, 5)
  .p('box', 14, 5);
// Parts store: shelving and boxes.
b.p('shelving', 19, 1).p('shelving', 24, 1).p('shelving', 30, 1).p('shelving', 20, 3).p('shelving', 30, 3)
  .edge(18, 1, 36, 5, ['box', 'crate', 'toolbox', 'box'], 2, 1);
// Workshop: bays marked with cones, workbenches on the walls, a forklift and a pallet jack.
for (const x of [4, 12, 20, 28]) b.p('mat', x, 9).ps('cone', [[x - 1, 9], [x + 2, 9], [x - 1, 11], [x + 2, 11]]);
b.p('forklift', 33, 8).p('pallet_jack', 33, 16).row('workbench', 3, 9, 17, 3).row('workbench', 22, 28, 17, 3)
  .ps('tire', [[6, 15], [7, 15], [16, 15], [17, 15], [24, 15], [25, 15]])
  .ps('toolbox', [[4, 14], [14, 14], [22, 14], [30, 14]])
  .ps('drum', [[10, 15], [27, 15], [32, 12], [1, 12]])
  .edge(1, 7, 36, 18, ['drum', 'bucket', 'cone', 'crate', 'bin'], 3, 2);
// Restroom
b.p('toilet', 1, 20).p('sink', 6, 20).p('bin', 1, 24).p('bucket', 6, 24);
// Tire store
b.grid(['tire'], 9, 21, 19, 23, 2, 2).p('drum', 8, 24).p('box', 20, 24);
// Paint booth
b.ps('drum', [[22, 20], [36, 20], [22, 24], [36, 24]]).ps('bucket', [[24, 20], [34, 20], [30, 24]])
  .p('workbench', 26, 24).ps('cone', [[29, 22], [33, 22]]).p('crate', 25, 22).p('toolbox', 23, 22);

export const garage = b.done([3, 3], [[12, 13], [14, 13], [16, 13], [18, 13], [20, 13]]);

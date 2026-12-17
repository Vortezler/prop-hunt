import { MapBuilder } from './build';

// Hospital (large, 56 x 40): supply closet (seeker), waiting room, pharmacy and
// staff lounge on top; a long main corridor; four wards; and an operating
// theatre, lab and laundry at the bottom.
const b = new MapBuilder('hospital', 'Hospital', 56, 40)
  .room(1, 1, 7, 10, ':')      // supply closet (seeker)
  .room(9, 1, 30, 10, '=')     // waiting room
  .room(32, 1, 42, 10, ',')    // pharmacy
  .room(44, 1, 54, 10, '_')    // staff lounge
  .room(1, 12, 54, 15, '=')    // corridor
  .room(1, 17, 13, 27, ',')    // ward 1
  .room(15, 17, 27, 27, ',')   // ward 2
  .room(29, 17, 41, 27, ',')   // ward 3
  .room(43, 17, 54, 27, ',')   // ward 4
  .room(1, 29, 18, 38, ',')    // operating theatre
  .room(20, 29, 36, 38, '=')   // lab
  .room(38, 29, 54, 38, ':')   // laundry
  .door(8, 4, 'v', '=').door(4, 11, 'h', '=').door(18, 11, 'h', '=').door(24, 11, 'h', '=').door(36, 11, 'h', '=')
  .door(48, 11, 'h', '=').door(31, 5, 'v', ',').door(6, 16, 'h', ',').door(20, 16, 'h', ',').door(34, 16, 'h', ',')
  .door(48, 16, 'h', ',').door(8, 28, 'h', ',').door(24, 28, 'h', '=').door(32, 28, 'h', '=').door(48, 28, 'h', ':');

// Supply closet
b.edge(1, 1, 7, 10, ['box', 'bucket', 'crate', 'basket', 'box'], 2);
// Waiting room: rows of chairs, reception, vending, plants.
b.row('counter', 22, 26, 1).p('teacher_desk', 27, 1).row('chair', 11, 19, 4).row('chair', 11, 19, 7)
  .p('vending', 30, 1).p('vending', 29, 1).edge(9, 1, 30, 10, ['plant', 'bin', 'side_table', 'lamp'], 3, 1);
// Pharmacy
b.p('shelving', 33, 1).p('shelving', 38, 1).p('shelving', 33, 4).p('shelving', 38, 4).row('counter', 33, 37, 8)
  .edge(32, 1, 42, 10, ['box', 'basket', 'box'], 2, 1);
// Staff lounge
b.p('sofa', 45, 1).p('fridge', 54, 1).p('sink', 53, 1).p('table', 48, 5).ps('chair', [[48, 4], [49, 4], [48, 6], [49, 6]])
  .p('vending', 44, 10).edge(44, 1, 54, 10, ['plant', 'radio', 'cushion', 'lamp'], 3, 2);
// Wards: beds along the walls with a side table and chair each.
for (const x0 of [1, 15, 29, 43]) {
  for (const [bx, by] of [[x0, 18], [x0, 22], [x0 + 10, 18], [x0 + 10, 22]] as [number, number][]) {
    b.maybe('bed', bx, by);
    b.maybe('side_table', bx === x0 ? bx + 2 : bx - 1, by);
    b.maybe('chair', bx === x0 ? bx + 2 : bx - 1, by + 1);
  }
  b.maybe('sink', x0, 27).maybe('bin', x0 + 11, 27).maybe('plant', x0 + 5, 27).maybe('fan', x0 + 7, 27);
}
// Operating theatre
b.p('bed', 8, 32).ps('side_table', [[7, 32], [10, 32]]).ps('lamp', [[7, 31], [10, 31]]).row('counter', 1, 4, 29)
  .p('sink', 5, 29).edge(1, 29, 18, 38, ['bin', 'bucket', 'box', 'tray'], 3, 1);
// Lab
b.row('counter', 21, 26, 29).p('sink', 27, 29).p('fridge', 36, 29).p('long_table', 24, 33).p('long_table', 29, 33)
  .row('stool', 24, 31, 34, 2).edge(20, 29, 36, 38, ['box', 'globe', 'plant', 'tray'], 3, 2);
// Laundry
b.grid(['basket', 'bucket', 'basket', 'box'], 39, 31, 53, 37, 3, 3).row('counter', 40, 44, 29).p('sink', 45, 29);

export const hospital = b.done([4, 4], [[22, 13], [24, 13], [26, 13], [28, 13], [30, 13]]);

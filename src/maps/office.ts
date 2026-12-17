import { MapBuilder } from './build';

// Office (medium, 44 x 30): server closet (seeker), reception, conference room
// and manager's office on top; an open-plan floor of desks, a break room and a
// print room in the middle; restrooms, storage and a lounge below.
const b = new MapBuilder('office', 'Office', 44, 30)
  .room(1, 1, 6, 7, ':')       // server closet (seeker)
  .room(8, 1, 20, 7, '_')      // reception
  .room(22, 1, 32, 7, '_')     // conference
  .room(34, 1, 42, 7, '.')     // manager
  .room(1, 9, 30, 20, '_')     // open plan
  .room(32, 9, 42, 15, ',')    // break room
  .room(32, 17, 42, 20, '=')   // print room
  .room(1, 22, 10, 28, ',')    // restrooms
  .room(12, 22, 22, 28, ':')   // storage
  .room(24, 22, 42, 28, '_')   // lounge
  .door(7, 3, 'v', '_').door(3, 8, 'h', '_').door(14, 8, 'h', '_').door(21, 3, 'v', '_').door(33, 3, 'v', '.')
  .door(27, 8, 'h', '_').door(38, 8, 'h', ',').door(31, 12, 'v', ',').door(31, 18, 'v', '=').door(37, 16, 'h', '=')
  .door(5, 21, 'h', ',').door(16, 21, 'h', ':').door(28, 21, 'h', '_');

// Server closet: racks are lockers.
b.row('lockers', 1, 5, 1, 2).p('box', 1, 7).p('fan', 6, 7).p('bin', 6, 4);
// Reception
b.p('teacher_desk', 13, 2).p('chair', 14, 3).ps('plant', [[8, 1], [20, 1]]).p('sofa', 9, 6).p('side_table', 12, 6)
  .ps('chair', [[16, 6], [17, 6], [18, 6]]).p('lamp', 20, 4).p('vase', 8, 4);
// Conference: one long table.
b.p('long_table', 25, 4).p('long_table', 28, 4).row('chair', 25, 30, 3).row('chair', 25, 30, 5)
  .p('chalkboard', 26, 1).ps('plant', [[22, 1], [32, 7]]).p('lamp', 32, 1);
// Manager
b.p('teacher_desk', 37, 3).p('chair', 38, 4).p('bookshelf', 40, 1).p('sofa', 35, 7).p('plant', 42, 7).p('globe', 42, 3)
  .p('vase', 34, 1);
// Open plan: two banks of desks with an aisle between (row 13-14 stays clear).
for (let x = 3; x <= 27; x += 3) b.p('desk', x, 10).p('chair', x, 11).p('chair', x, 16).p('desk', x, 17);
b.edge(1, 9, 30, 20, ['plant', 'bin', 'lamp', 'box', 'fan', 'books'], 2, 1);
// Break room
b.p('vending', 42, 9).p('fridge', 41, 9).row('counter', 32, 34, 9).p('sink', 35, 9).p('table', 36, 12)
  .ps('chair', [[36, 11], [37, 11], [36, 13], [37, 13]]).ps('bin', [[32, 15], [42, 15]]).p('plant', 42, 12);
// Print room: the "printers" are crates.
b.row('crate', 33, 37, 20, 2).p('box', 42, 20).p('bin', 41, 17).p('box', 32, 17);
// Restrooms
b.p('toilet', 1, 22).p('toilet', 3, 22).p('sink', 10, 22).p('sink', 10, 24).p('bin', 1, 28).p('plant', 10, 28);
// Storage
b.grid(['box', 'crate', 'box', 'books'], 13, 23, 21, 27, 2, 2);
// Lounge
b.p('sofa', 26, 22).p('sofa', 33, 22).p('table', 27, 25).p('table', 34, 25).p('piano', 40, 22)
  .ps('cushion', [[26, 26], [29, 26], [33, 26], [36, 26]]).edge(24, 22, 42, 28, ['plant', 'lamp', 'vase', 'fan'], 3, 2);

export const office = b.done([3, 4], [[10, 13], [12, 13], [14, 13], [16, 13], [18, 13]]);

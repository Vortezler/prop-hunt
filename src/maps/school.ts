import { MapBuilder } from './build';

// School: two classrooms, a locker hallway, library, cafeteria, gym corner,
// office, and the janitor's closet (seeker) in the top-left corner.
const b = new MapBuilder('school', 'School')
  .room(1, 1, 5, 4, ':')       // janitor closet
  .room(1, 6, 5, 10, '_')      // office
  .room(7, 1, 21, 10, '.')     // classroom A
  .room(23, 1, 38, 10, '.')    // classroom B
  .room(1, 12, 38, 15, '=')    // hallway
  .room(1, 17, 18, 28, ',')    // cafeteria
  .room(20, 17, 26, 28, '.')   // gym corner
  .room(28, 17, 38, 28, '_')   // library
  .door(2, 5, 'h', ':')        // closet -> office
  .door(2, 11, 'h', '=')       // office -> hallway
  .door(6, 8, 'v', '_')        // office -> classroom A
  .door(9, 11, 'h').door(17, 11, 'h')   // classroom A -> hallway
  .door(26, 11, 'h').door(34, 11, 'h')  // classroom B -> hallway
  .door(5, 16, 'h', ',').door(13, 16, 'h', ',') // hallway -> cafeteria
  .door(22, 16, 'h')           // hallway -> gym
  .door(31, 16, 'h', '_').door(36, 16, 'h', '_') // hallway -> library
  .door(19, 24, 'v', ',')      // cafeteria -> gym
  .door(27, 20, 'v', '_');     // gym -> library

// Janitor closet
b.p('bucket', 1, 1).p('bin', 5, 1).ps('box', [[1, 4], [5, 4]]).p('fan', 4, 1);
// Office
b.p('teacher_desk', 1, 8).p('chair', 3, 8).p('lamp', 1, 6).p('bin', 1, 10).p('bookshelf', 4, 10)
  .p('plant', 5, 6).p('globe', 4, 6);
// Classroom A
b.p('chalkboard', 12, 1).p('teacher_desk', 12, 3).p('chair', 14, 3)
  .row('desk', 9, 17, 5, 2).row('chair', 9, 17, 6, 2).row('desk', 9, 17, 8, 2).row('chair', 9, 17, 9, 2)
  .p('globe', 20, 1).ps('plant', [[7, 1], [21, 10]]).p('fan', 21, 1).p('bin', 7, 10)
  .ps('backpack', [[8, 6], [20, 6], [19, 9]]).ps('books', [[16, 3], [10, 3]]).p('lamp', 7, 3);
// Classroom B
b.p('chalkboard', 29, 1).p('teacher_desk', 29, 3).p('chair', 31, 3)
  .row('desk', 25, 35, 5, 2).row('chair', 25, 35, 6, 2).row('desk', 25, 35, 8, 2).row('chair', 25, 35, 9, 2)
  .ps('globe', [[38, 1], [23, 1]]).p('plant', 38, 10).p('bookshelf', 35, 1)
  .ps('backpack', [[37, 6], [23, 7], [24, 9]]).p('bin', 23, 10).p('books', 33, 3).p('stool', 37, 8);
// Hallway: lockers along both walls, rows 13-14 clear
for (const x of [4, 6, 11, 13, 19, 21, 23, 28, 30, 32, 36]) b.p('lockers', x, 12);
for (const x of [1, 3, 7, 9, 11, 15, 17, 19, 24, 26, 28, 33]) b.p('lockers', x, 15);
b.p('bin', 38, 15).p('plant', 38, 12).p('backpack', 8, 12).p('backpack', 25, 12).p('bin', 15, 12);
// Cafeteria
for (const [x, y] of [[2, 19], [8, 19], [14, 19], [2, 23], [8, 23], [14, 23]]) b.p('long_table', x, y);
b.ps('chair', [[2, 18], [4, 18], [8, 18], [10, 18], [14, 18], [16, 18], [3, 20], [9, 20], [15, 20],
  [3, 22], [9, 22], [15, 22], [2, 24], [4, 24], [10, 24], [16, 24]])
  .ps('tray', [[6, 20], [12, 20], [6, 24], [12, 24], [17, 21], [1, 21]])
  .row('counter', 3, 10, 28).ps('vending', [[16, 28], [17, 28]]).ps('bin', [[1, 17], [18, 17], [1, 28]])
  .ps('plant', [[1, 26], [18, 26]]).p('stool', 12, 28).p('box', 13, 28);
// Gym corner
b.p('hoop', 22, 28).p('mat', 20, 20).p('mat', 24, 24)
  .ps('ball', [[21, 23], [25, 18], [20, 27], [26, 27], [24, 22]]).ps('cone', [[20, 17], [26, 17], [20, 28], [25, 28]])
  .ps('bucket', [[25, 19], [26, 25], [1, 2]]).p('box', 21, 18).p('bin', 26, 23).p('stool', 23, 20);
// Library
for (const y of [19, 23]) for (const x of [30, 33, 36]) b.p('bookshelf', x, y);
b.p('table', 30, 27).p('table', 34, 27).ps('chair', [[29, 27], [32, 27], [33, 27], [36, 27]])
  .ps('books', [[29, 21], [32, 21], [35, 21], [38, 22], [30, 25], [34, 25]])
  .p('globe', 38, 17).ps('plant', [[28, 28], [38, 28]]).ps('lamp', [[38, 20], [28, 24]])
  .p('stool', 37, 25).p('desk', 28, 17).ps('fan', [[33, 17], [28, 19]]).p('backpack', 38, 25);

export const school = b.done([3, 2], [[12, 13], [16, 14], [20, 13], [24, 14], [28, 13]]);

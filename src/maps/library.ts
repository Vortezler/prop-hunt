import { MapBuilder } from './build';

// Library (large, 50 x 36): archive closet (seeker), lobby with the front desk,
// a reading hall, aisles of book stacks, a kids' corner, two study rooms, and a
// cafe, restrooms and storage along the bottom.
const b = new MapBuilder('library', 'Library', 50, 36)
  .room(1, 1, 7, 8, ':')       // archive (seeker)
  .room(9, 1, 24, 8, '=')      // lobby
  .room(26, 1, 48, 14, '_')    // reading hall
  .room(1, 10, 24, 26, '.')    // stacks
  .room(26, 16, 38, 26, '~')   // kids' corner
  .room(40, 16, 48, 20, '_')   // study room 1
  .room(40, 22, 48, 26, '_')   // study room 2
  .room(1, 28, 20, 34, ',')    // cafe
  .room(22, 28, 30, 34, ',')   // restrooms
  .room(32, 28, 48, 34, ':')   // storage
  .door(8, 4, 'v', '=').door(4, 9, 'h', '.').door(16, 9, 'h', '.').door(25, 4, 'v', '_').door(25, 20, 'v', '~')
  .door(32, 15, 'h', '~').door(44, 15, 'h', '_').door(39, 24, 'v', '_').door(44, 21, 'h', '_')
  .door(10, 27, 'h', ',').door(26, 27, 'h', ',').door(36, 27, 'h', ':');

// Archive
b.grid(['box', 'books', 'crate'], 1, 1, 7, 1, 2, 1).p('bookshelf', 1, 8).p('lamp', 7, 8).p('bin', 7, 5);
// Lobby: front desk, return cart, plants.
b.p('teacher_desk', 15, 3).p('chair', 16, 2).ps('plant', [[9, 1], [24, 1], [9, 8], [24, 8]]).p('globe', 12, 5)
  .p('globe', 21, 5).ps('books', [[18, 3], [13, 3]]).p('sofa', 18, 7).p('lamp', 22, 7);
// Reading hall: long tables with chairs and lamps; row 8 stays clear.
for (const x of [28, 34, 40]) {
  b.p('long_table', x, 4).row('chair', x, x + 2, 3).row('chair', x, x + 2, 5).p('lamp', x + 1, 4 - 3);
  b.p('long_table', x, 11).row('chair', x, x + 2, 10).row('chair', x, x + 2, 12);
}
b.edge(26, 1, 48, 14, ['plant', 'globe', 'books', 'vase'], 3, 1);
// Stacks: rows of shelves with gaps to walk through.
for (const y of [12, 15, 18, 21, 24]) for (let x = 3; x <= 21; x += 3) b.maybe('bookshelf', x, y);
b.ps('books', [[5, 13], [11, 16], [17, 19], [8, 22], [14, 25], [20, 13]]).ps('stool', [[2, 14], [23, 17], [2, 23]])
  .ps('lamp', [[1, 10], [24, 26]]).ps('basket', [[1, 26], [23, 10]]);
// Kids' corner
b.p('mat', 28, 18).p('mat', 33, 22).ps('cushion', [[31, 17], [32, 17], [27, 23], [30, 24]]).ps('ball', [[35, 18], [29, 21]])
  .ps('globe', [[37, 16], [26, 26]]).ps('books', [[38, 21], [31, 26]]).p('bookshelf', 28, 26).p('basket', 38, 16);
// Study rooms
b.p('table', 43, 18).ps('chair', [[43, 17], [44, 17], [43, 19], [44, 19]]).p('lamp', 40, 16).p('plant', 48, 20)
  .p('table', 43, 24).ps('chair', [[43, 23], [44, 23], [43, 25], [44, 25]]).p('lamp', 48, 22).p('books', 40, 26);
// Cafe
b.row('counter', 2, 5, 28).p('fridge', 1, 28).p('stove', 6, 28).p('vending', 20, 28)
  .ps('table', [[4, 31], [9, 31], [14, 31]]).ps('chair', [[4, 30], [5, 30], [9, 32], [10, 32], [14, 30], [15, 30]])
  .edge(1, 28, 20, 34, ['tray', 'plant', 'bin', 'vase'], 3, 2);
// Restrooms
b.ps('toilet', [[22, 28], [24, 28], [28, 28], [30, 28]]).ps('sink', [[22, 34], [30, 34]]).ps('bin', [[25, 34], [27, 34]]);
// Storage
b.grid(['box', 'crate', 'books', 'box', 'basket'], 33, 29, 47, 33, 2, 2);

export const library = b.done([4, 4], [[30, 8], [32, 8], [34, 8], [36, 8], [38, 8]]);

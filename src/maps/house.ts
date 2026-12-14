import { MapBuilder } from './build';

// House: living room, kitchen, dining room, two bedrooms, bathroom, hallway,
// laundry, a small yard, and the seeker's closet in the top-left corner.
const b = new MapBuilder('house', 'House')
  .room(1, 1, 6, 5, ':')       // seeker closet
  .room(1, 7, 6, 11, ',')      // laundry
  .room(8, 1, 23, 11, '.')     // living room
  .room(12, 5, 17, 8, '~')     // living room rug
  .room(25, 1, 38, 8, ',')     // kitchen
  .room(25, 10, 38, 17, '.')   // dining room
  .room(1, 13, 23, 15, '.')    // hallway
  .room(1, 17, 11, 28, '_')    // bedroom 1
  .room(13, 17, 23, 23, '_')   // bedroom 2
  .room(13, 25, 23, 28, ',')   // bathroom
  .room(25, 19, 38, 28, '"')   // yard
  .door(3, 6, 'h', ':')        // closet -> laundry
  .door(3, 12, 'h')            // laundry -> hallway
  .door(7, 9, 'v')             // laundry -> living
  .door(15, 12, 'h')           // living -> hallway
  .door(24, 4, 'v')            // living -> kitchen
  .door(31, 9, 'h')            // kitchen -> dining
  .door(24, 13, 'v')           // hallway -> dining
  .door(5, 16, 'h')            // hallway -> bedroom 1
  .door(17, 16, 'h')           // hallway -> bedroom 2
  .door(12, 26, 'v', ',')      // bedroom 1 -> bathroom
  .door(20, 24, 'h', ',')      // bedroom 2 -> bathroom
  .door(30, 18, 'h', '"');     // dining -> yard

// Seeker closet
b.ps('box', [[1, 1], [2, 1], [1, 2]]).p('bucket', 6, 1).p('fan', 1, 5).p('bin', 6, 5);
// Laundry
b.ps('basket', [[1, 7], [2, 7], [1, 9]]).p('bucket', 6, 7).p('box', 1, 11).p('bin', 6, 11).p('stool', 2, 11);
// Living room
b.p('sofa', 10, 2).p('piano', 18, 1).p('bookshelf', 8, 1).p('table', 14, 6)
  .ps('cushion', [[13, 6], [16, 6], [11, 8]]).ps('lamp', [[8, 3], [13, 2], [23, 7]])
  .ps('plant', [[23, 1], [8, 11], [23, 11]]).ps('side_table', [[9, 5], [20, 5]])
  .ps('chair', [[14, 8], [15, 8]]).ps('vase', [[21, 1], [16, 1]]).p('books', 20, 6)
  .p('radio', 22, 3).p('fan', 20, 9).p('stool', 22, 9).p('basket', 11, 10).p('box', 18, 11);
// Kitchen
b.row('counter', 25, 28, 1).p('stove', 29, 1).p('sink', 30, 1).row('counter', 31, 32, 1).p('fridge', 38, 1)
  .p('table', 31, 5).ps('chair', [[30, 5], [33, 5]]).ps('stool', [[31, 6], [32, 6]])
  .p('bin', 25, 7).p('bucket', 38, 8).p('plant', 38, 4).p('box', 36, 8).p('radio', 34, 1)
  .p('books', 36, 1).p('vase', 38, 6).p('side_table', 27, 4);
// Dining room
b.p('table', 29, 13).p('table', 31, 13)
  .row('chair', 29, 32, 12).row('chair', 29, 32, 14)
  .ps('lamp', [[25, 10], [38, 10]]).ps('plant', [[38, 17], [25, 17]]).p('side_table', 38, 13)
  .p('vase', 38, 14).p('bookshelf', 35, 10).p('fan', 37, 17).p('basket', 27, 16).p('books', 33, 10);
// Hallway (row 14 stays clear for spawns)
b.ps('plant', [[1, 13], [1, 15]]).p('vase', 8, 13).p('lamp', 11, 13).p('side_table', 20, 13)
  .p('bin', 9, 15).p('stool', 13, 15).p('box', 22, 15).p('books', 21, 15);
// Bedroom 1
b.p('bed', 1, 18).p('side_table', 3, 18).p('lamp', 3, 19).p('wardrobe', 9, 17).p('books', 8, 20)
  .ps('cushion', [[5, 22], [6, 22]]).p('basket', 1, 28).p('box', 10, 28).p('fan', 1, 25)
  .p('plant', 11, 17).p('radio', 10, 22).p('stool', 7, 25).p('chair', 9, 25).p('bookshelf', 4, 28);
// Bedroom 2
b.p('bed', 22, 18).p('side_table', 21, 18).p('wardrobe', 13, 17).p('chair', 16, 20).p('books', 13, 23)
  .p('box', 23, 23).p('cushion', 17, 21).p('basket', 19, 21).p('plant', 13, 20).p('radio', 23, 21)
  .p('fan', 15, 23).p('bin', 18, 23).p('lamp', 21, 20);
// Bathroom
b.p('bathtub', 22, 25).p('toilet', 15, 25).ps('sink', [[16, 25], [17, 25]]).p('basket', 13, 25)
  .p('bin', 18, 25).p('bucket', 23, 28).p('plant', 20, 28).p('stool', 22, 28).p('vase', 13, 28);
// Yard
b.ps('plant', [[25, 20], [38, 20], [25, 28], [38, 28], [33, 24]]).p('bucket', 27, 22).p('box', 36, 22)
  .p('bin', 37, 26).p('stool', 29, 25).ps('chair', [[31, 25], [32, 25]]).p('side_table', 31, 26)
  .p('radio', 35, 27).p('basket', 28, 27).p('vase', 34, 20).p('cushion', 30, 23).p('fan', 26, 25);

export const house = b.done([4, 3], [[10, 14], [12, 14], [14, 14], [16, 14], [18, 14]]);

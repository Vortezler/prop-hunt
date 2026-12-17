import { MapBuilder } from './build';

// Diner (small, 30 x 22): a stockroom (seeker), kitchen, two restrooms along the
// top, and one long dining hall with booths, a bar counter and a jukebox corner.
const b = new MapBuilder('diner', 'Diner', 30, 22)
  .room(1, 1, 6, 7, ':')       // stockroom (seeker)
  .room(8, 1, 18, 7, ',')      // kitchen
  .room(20, 1, 23, 7, ',')     // restroom 1
  .room(25, 1, 28, 7, ',')     // restroom 2
  .room(1, 9, 28, 20, '=')     // dining hall
  .room(2, 10, 9, 19, '~')     // booth carpet
  .door(7, 3, 'v', ',')        // stockroom -> kitchen
  .door(3, 8, 'h', '=')        // stockroom -> hall
  .door(12, 8, 'h', '=')       // kitchen -> hall
  .door(21, 8, 'h', '=')       // restroom 1
  .door(26, 8, 'h', '=');      // restroom 2

// Stockroom
b.edge(1, 1, 6, 7, ['box', 'crate', 'bucket', 'basket', 'box', 'tray'], 2);
// Kitchen: a cooking line on the top wall and a prep island.
b.row('counter', 8, 9, 1).p('stove', 10, 1).p('stove', 11, 1).p('sink', 12, 1).row('counter', 13, 14, 1)
  .p('fridge', 17, 1).p('fridge', 18, 1).p('long_table', 11, 4)
  .edge(8, 1, 18, 7, ['bin', 'tray', 'bucket', 'stool', 'box'], 2);
// Restrooms
b.p('toilet', 20, 1).p('toilet', 22, 1).p('sink', 23, 4).p('bin', 20, 4).p('plant', 20, 7)
  .p('toilet', 25, 1).p('toilet', 27, 1).p('sink', 28, 4).p('bin', 25, 4).p('plant', 28, 7);
// Booths on the carpet: tables with chairs either side.
for (const [x, y] of [[3, 11], [6, 11], [3, 17], [6, 17]] as [number, number][]) {
  b.p('table', x, y).p('chair', x, y - 1).p('chair', x + 1, y - 1).p('chair', x, y + 1).p('chair', x + 1, y + 1);
}
// Bar counter with stools, back bar behind it.
b.row('counter', 22, 27, 12).ps('stool', [[22, 13], [24, 13], [26, 13]])
  .ps('vase', [[22, 9], [26, 9]]).p('radio', 24, 9).p('fridge', 28, 9)
// Jukebox corner and floor tables.
  .p('vending', 28, 20).p('vending', 27, 20).p('radio', 25, 20)
  .ps('side_table', [[13, 11], [17, 11], [13, 17], [17, 17]])
  .ps('stool', [[12, 11], [14, 11], [16, 11], [18, 11], [12, 17], [14, 17], [16, 17], [18, 17]])
  .edge(1, 9, 28, 20, ['plant', 'bin', 'lamp', 'basket', 'tray', 'vase'], 3, 1);

export const diner = b.done([3, 4], [[12, 14], [14, 14], [16, 14], [18, 14], [20, 14]]);

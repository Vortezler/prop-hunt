import { MapBuilder } from './build';

// Hotel (huge, 64 x 42): a luggage room (seeker), grand lobby, restaurant and
// kitchen on top; a carpeted corridor and five guest rooms; a side hall to the
// lower corridor; and a pool deck, fitness room and laundry at the bottom.
const b = new MapBuilder('hotel', 'Hotel', 64, 42)
  .room(1, 1, 8, 12, ':')      // luggage room (seeker)
  .room(10, 1, 34, 12, '.')    // lobby
  .room(14, 4, 30, 9, '~')     // lobby rug
  .room(36, 1, 52, 12, '=')    // restaurant
  .room(54, 1, 62, 12, ',')    // kitchen
  .room(1, 14, 62, 17, '_')    // upper corridor
  .room(56, 18, 62, 29, '_')   // side hall
  .room(1, 30, 62, 32, '_')    // lower corridor
  .room(1, 34, 30, 40, '"')    // pool deck
  .room(6, 35, 25, 39, ',')    // pool tiles
  .room(32, 34, 46, 40, ':')   // fitness room
  .room(48, 34, 62, 40, ',')   // laundry
  .door(9, 6, 'v', '.').door(4, 13, 'h', '_').door(20, 13, 'h', '_').door(35, 6, 'v', '=').door(44, 13, 'h', '_')
  .door(53, 6, 'v', ',').door(58, 13, 'h', '_').door(14, 33, 'h', '"').door(38, 33, 'h', ':').door(54, 33, 'h', ',');
const rooms: [number, number][] = [[1, 10], [12, 21], [23, 32], [34, 43], [45, 54]];
rooms.forEach(([x0, x1], i) => b.room(x0, 19, x1, 28, i % 2 ? '_' : '.').door(x0 + 4, 18, 'h', '_'));

// Luggage room
b.edge(1, 1, 8, 12, ['backpack', 'box', 'basket', 'crate', 'backpack'], 2);
// Lobby: reception, sofas on the rug, piano, plants and lamps.
b.row('counter', 14, 19, 1).p('teacher_desk', 20, 1).p('piano', 31, 2).p('sofa', 16, 5).p('sofa', 24, 5)
  .p('sofa', 16, 8).p('sofa', 24, 8).p('table', 21, 6).ps('vase', [[20, 6], [23, 6]])
  .edge(10, 1, 34, 12, ['plant', 'lamp', 'vase', 'plant', 'side_table'], 2, 1);
// Restaurant: tables for four.
for (const [x, y] of [[38, 3], [43, 3], [48, 3], [38, 8], [43, 8], [48, 8]] as [number, number][]) {
  b.p('table', x, y).p('chair', x, y - 1).p('chair', x + 1, y - 1).p('chair', x, y + 1).p('chair', x + 1, y + 1);
}
b.edge(36, 1, 52, 12, ['plant', 'tray', 'lamp'], 3, 1);
// Kitchen
b.row('counter', 54, 56, 1).p('stove', 57, 1).p('stove', 58, 1).p('sink', 59, 1).p('fridge', 61, 1).p('fridge', 62, 1)
  .p('long_table', 57, 6).edge(54, 1, 62, 12, ['tray', 'bucket', 'bin', 'box'], 2, 1);
// Guest rooms: bed, wardrobe, bathtub, and a writing desk.
rooms.forEach(([x0, x1], i) => {
  b.p('bed', x0, i % 2 ? 23 : 26).p('wardrobe', x1 - 1, 19).p('bathtub', x1 - 1, 28).p('toilet', x1 - 3, 28)
    .p('desk', x0 + 1, 19).p('chair', x0 + 1, 20)
    .edge(x0, 19, x1, 28, [['lamp', 'side_table', 'plant', 'backpack'], ['vase', 'lamp', 'cushion', 'basket']][i % 2], 2, i % 2);
});
// Corridors
b.edge(1, 14, 62, 17, ['plant', 'side_table', 'vase', 'plant', 'lamp'], 4, 2).edge(56, 18, 62, 29, ['plant', 'bin'], 3)
  .edge(1, 30, 62, 32, ['plant', 'bin', 'box', 'plant'], 5, 2);
// Pool deck: loungers (cushions), plants, a towel basket.
b.edge(1, 34, 30, 40, ['plant', 'cushion', 'cushion', 'side_table', 'basket'], 2, 1).ps('ball', [[12, 37], [19, 36]]);
// Fitness room
b.p('mat', 34, 36).p('mat', 38, 36).ps('drum', [[42, 35], [44, 35], [42, 38], [44, 38]])
  .edge(32, 34, 46, 40, ['ball', 'fan', 'bin'], 3, 2);
// Laundry
b.row('counter', 50, 55, 40).grid(['basket', 'bucket', 'box'], 49, 35, 61, 38, 3, 3);

export const hotel = b.done([4, 5], [[24, 15], [26, 15], [28, 15], [30, 15], [32, 15]]);

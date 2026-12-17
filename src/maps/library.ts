import { MapBuilder } from './build';

// Library (36 x 26, 6 rooms): the main stacks, a reading room, the front-desk lobby,
// a children's corner, the study hall and the archive (seeker).
const b = new MapBuilder('library', 'Library', 36, 26)
  .room(1, 1, 17, 13, '$')   // main stacks
  .room(19, 1, 34, 9, '_')   // reading room
  .room(19, 11, 34, 15, '=') // front desk lobby
  .room(1, 15, 11, 24, '~')  // children's corner
  .room(13, 17, 24, 24, '.') // study hall
  .room(26, 17, 34, 24, ':') // archive (seeker)
  .door(18, 4, 'v', '_')     // stacks -> reading room
  .door(18, 11, 'v', '=')    // stacks -> lobby
  .door(26, 10, 'h', '=')    // reading room -> lobby
  .door(5, 14, 'h', '~')     // stacks -> children
  .door(20, 16, 'h', '.')    // lobby -> study hall
  .door(30, 16, 'h', ':')    // lobby -> archive
  .door(12, 20, 'v', '.');   // children -> study hall

// Main stacks: four rows of tall shelves with aisles between.
for (const y of [2, 5, 8, 11]) for (const x of [2, 6, 10, 14]) b.p('tall_shelf', x, y);
b.ps('book_cart', [[5, 3], [13, 6], [1, 9]]).ps('reading_lamp', [[17, 1], [9, 12]])
  .edge(1, 1, 17, 13, ['book_cart', 'card_catalog', 'archive_box'], 4, 2);
// Reading room: round tables, armchairs and lamps.
b.p('reading_table', 21, 3).p('reading_table', 26, 3).p('reading_table', 31, 3).p('reading_table', 24, 6)
  .ps('armchair', [[20, 5], [29, 6], [33, 7], [22, 8]]).ps('reading_lamp', [[25, 2], [30, 2], [28, 8]])
  .edge(19, 1, 34, 9, ['armchair', 'reading_lamp'], 3, 1);
// Lobby: the front desk, returns carts and the card catalogue.
b.p('front_desk', 25, 13).ps('card_catalog', [[22, 11], [23, 11], [31, 11]]).ps('book_cart', [[29, 13], [34, 15]]);
// Children's corner: bean bags, blocks, a rocking horse.
b.ps('bean_bag', [[3, 17], [7, 17], [3, 21], [8, 22]]).ps('rocking_horse', [[9, 16], [1, 24]])
  .ps('toy_blocks', [[5, 19], [7, 20]]).edge(1, 15, 11, 24, ['toy_blocks', 'bean_bag', 'rocking_horse'], 3, 1);
// Study hall: rows of carrels.
for (const y of [19, 22]) for (let x = 15; x <= 23; x += 2) b.p('carrel', x, y);
b.ps('reading_lamp', [[24, 17], [13, 24]]);
// Archive: map cabinets and boxes.
b.p('map_cabinet', 27, 19).p('map_cabinet', 31, 19).p('map_cabinet', 27, 22).p('map_cabinet', 31, 22)
  .edge(26, 17, 34, 24, ['archive_box', 'card_catalog'], 2, 1);

export const library = b.done([29, 21], [[9, 7], [12, 10], [23, 8], [8, 19], [18, 18]]);

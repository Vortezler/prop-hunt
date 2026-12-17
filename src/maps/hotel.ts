import { MapBuilder } from './build';

// Hotel (42 x 28, 6 rooms): the grand lobby, a ballroom, the presidential suite
// (seeker), the spa, the casino and the gift shop.
const b = new MapBuilder('hotel', 'Hotel', 42, 28)
  .room(1, 1, 16, 12, '*')   // grand lobby
  .room(18, 1, 40, 12, '.')  // ballroom
  .room(1, 14, 12, 26, '_')  // presidential suite (seeker)
  .room(14, 14, 24, 26, 'p') // spa
  .room(26, 14, 40, 20, 'r') // casino
  .room(26, 22, 40, 26, ',') // gift shop
  .door(17, 5, 'v', '.')     // lobby -> ballroom
  .door(6, 13, 'h', '_')     // lobby -> suite
  .door(14, 13, 'h', 'p')    // lobby -> spa
  .door(32, 13, 'h', 'r')    // ballroom -> casino
  .door(25, 17, 'v', 'r')    // spa -> casino
  .door(32, 21, 'h', ',')    // casino -> gift shop
  .door(13, 20, 'v', 'p');   // suite -> spa

// Grand lobby: the reception desk, luggage carts, flowers and candelabras.
b.p('reception_desk', 6, 2).ps('luggage_cart', [[2, 2], [12, 2], [2, 9]]).ps('bouquet', [[1, 5], [16, 1], [10, 9]])
  .ps('candelabra', [[5, 2], [9, 2], [16, 10]]).ps('suitcase', [[3, 2], [11, 2], [13, 7]])
  .edge(1, 1, 16, 12, ['bouquet', 'suitcase', 'candelabra'], 3, 1);
// Ballroom: banquet tables with chairs, the grand piano by the dance floor.
for (const y of [3, 8]) for (const x of [20, 25, 30]) {
  b.p('banquet_table', x, y).ps('banquet_chair', [[x - 1, y], [x + 2, y + 1], [x, y - 1], [x + 1, y + 2]]);
}
b.p('grand_piano', 36, 2).ps('candelabra', [[40, 1], [34, 1], [40, 11]]).ps('champagne_bucket', [[35, 7], [38, 9]])
  .edge(18, 1, 40, 12, ['banquet_chair', 'candelabra', 'champagne_bucket'], 3, 1);
// Presidential suite: the king bed, champagne, luggage.
b.p('king_bed', 2, 15).p('king_bed', 8, 15).ps('champagne_bucket', [[4, 15], [10, 18]]).ps('bouquet', [[1, 18], [12, 15]])
  .ps('suitcase', [[3, 22], [9, 23]]).p('luggage_cart', 1, 26)
  .edge(1, 14, 12, 26, ['suitcase', 'champagne_bucket', 'bouquet'], 3, 1);
// Spa: hot tubs and massage tables.
b.p('hot_tub', 16, 16).p('hot_tub', 21, 16).p('massage_table', 16, 21).p('massage_table', 19, 21).p('massage_table', 22, 21)
  .ps('bouquet', [[24, 14], [14, 26]]).ps('candelabra', [[18, 25], [24, 26]])
  .edge(14, 14, 24, 26, ['bouquet', 'champagne_bucket'], 3, 1);
// Casino: card tables, roulette, slot machines on the walls.
b.p('card_table', 28, 16).p('card_table', 28, 19).p('roulette', 35, 17).ps('slot_machine', [[27, 14], [29, 14], [36, 14], [38, 14], [40, 16], [40, 19]])
  .ps('chips', [[31, 17], [34, 19], [37, 15]]).edge(26, 14, 40, 20, ['slot_machine', 'chips'], 3, 1);
// Gift shop: postcard racks and souvenirs.
b.ps('postcard_rack', [[28, 24], [31, 24], [35, 24], [38, 24]]).ps('bouquet', [[26, 26], [40, 22]])
  .edge(26, 22, 40, 26, ['postcard_rack', 'suitcase', 'chips'], 3, 1);

export const hotel = b.done([6, 24], [[12, 6], [28, 6], [19, 19], [33, 15], [30, 19]]);

import { MapBuilder } from './build';

// Apartments (38 x 26, 6 rooms): the lobby (seeker), the laundry room, an artist's
// loft, a gamer's den, a nursery and the rooftop garden.
const b = new MapBuilder('apartments', 'Apartments', 38, 26)
  .room(1, 1, 12, 9, ',')    // lobby (seeker)
  .room(14, 1, 23, 9, '=')   // laundry room
  .room(25, 1, 36, 11, '.')  // artist loft
  .room(1, 11, 12, 24, '_')  // gamer den
  .room(14, 11, 23, 24, '~') // nursery
  .room(25, 13, 36, 24, '"') // rooftop garden
  .door(13, 4, 'v', '=')     // lobby -> laundry
  .door(24, 4, 'v', '.')     // laundry -> loft
  .door(5, 10, 'h', '_')     // lobby -> den
  .door(18, 10, 'h', '~')    // laundry -> nursery
  .door(30, 12, 'h', '"')    // loft -> roof
  .door(13, 17, 'v', '~')    // den -> nursery
  .door(24, 18, 'v', '"');   // nursery -> roof

// Lobby: the mailbox wall, a sculpture, parked strollers.
b.p('mailboxes', 3, 1).p('mailboxes', 6, 1).p('mailboxes', 9, 1).p('sculpture', 9, 5)
  .ps('stroller', [[1, 3], [1, 8]]).ps('sunflower', [[12, 1], [12, 9]]);
// Laundry: washers and dryers on the back wall, detergent around.
b.row('washer', 14, 18, 1).row('dryer', 19, 23, 1).ps('detergent', [[15, 5], [20, 5], [16, 8]])
  .edge(14, 1, 23, 9, ['detergent', 'watering_can'], 3, 2);
// Artist loft: easels and sculptures.
b.ps('easel', [[27, 3], [30, 3], [33, 3], [28, 7], [32, 7]]).ps('sculpture', [[36, 1], [25, 11], [36, 10]])
  .edge(25, 1, 36, 11, ['easel', 'detergent'], 3, 1);
// Gamer den: the TV, gaming chairs, a row of arcade cabinets.
b.p('big_tv', 8, 11).ps('gaming_chair', [[8, 13], [9, 13], [8, 16]]).col('arcade', 1, 14, 22, 2)
  .ps('gaming_chair', [[3, 15], [3, 19]]).p('big_tv', 6, 24);
// Nursery: cribs, high chairs, teddies.
b.p('crib', 15, 12).p('crib', 21, 12).p('crib', 15, 23).ps('high_chair', [[18, 15], [21, 20]])
  .ps('teddy', [[16, 14], [22, 14], [19, 22], [15, 19]]).ps('stroller', [[20, 17], [23, 24]]);
// Rooftop garden: deck chairs, sunflowers in pots, watering cans.
b.p('deck_chair', 27, 15).p('deck_chair', 29, 15).p('deck_chair', 34, 20).p('deck_chair', 32, 20)
  .grid(['sunflower', 'watering_can'], 31, 15, 35, 17, 2, 2)
  .edge(25, 13, 36, 24, ['sunflower', 'watering_can'], 2, 1);

export const apartments = b.done([6, 6], [[19, 6], [28, 9], [9, 18], [18, 19], [27, 18]]);

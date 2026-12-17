import { MapBuilder } from './build';

// Apartments (large, 52 x 38): a janitor's room (seeker) and eight flats, four
// above and four below a long shared hallway. Each flat has a main room and a
// bedroom, furnished a little differently.
const b = new MapBuilder('apartments', 'Apartments', 52, 38)
  .room(1, 1, 6, 14, ':')      // janitor (seeker)
  .room(1, 16, 50, 19, '=')    // hallway
  .door(3, 15, 'h', '=');

type Flat = { x0: number; x1: number; top: boolean; floor: string; bed: string };
const flats: Flat[] = [
  { x0: 8, x1: 18, top: true, floor: '.', bed: '_' }, { x0: 20, x1: 30, top: true, floor: ',', bed: '_' },
  { x0: 32, x1: 42, top: true, floor: '.', bed: '~' }, { x0: 44, x1: 50, top: true, floor: '=', bed: '_' },
  { x0: 1, x1: 12, top: false, floor: '.', bed: '_' }, { x0: 14, x1: 24, top: false, floor: '=', bed: '~' },
  { x0: 26, x1: 37, top: false, floor: ',', bed: '_' }, { x0: 39, x1: 50, top: false, floor: '.', bed: '_' },
];
for (const f of flats) {
  // Main room next to the hallway, bedroom at the far end.
  const [my0, my1, by0, by1, hallDoor, innerDoor] = f.top ? [6, 14, 1, 4, 15, 5] : [21, 29, 31, 36, 20, 30];
  const mid = Math.floor((f.x0 + f.x1) / 2);
  b.room(f.x0, my0, f.x1, my1, f.floor).room(f.x0, by0, f.x1, by1, f.bed)
    .door(mid, hallDoor, 'h', '=').door(mid, innerDoor, 'h', f.floor);
}
// Janitor
b.edge(1, 1, 6, 14, ['bucket', 'box', 'bin', 'crate', 'basket'], 2);

// Flat furniture. Main rooms: kitchen corner, sofa or table; bedrooms: bed and wardrobe.
b.row('counter', 8, 9, 6).p('stove', 10, 6).p('fridge', 11, 6).p('sofa', 14, 11).p('table', 9, 10)
  .ps('chair', [[9, 9], [10, 9]]).p('bed', 16, 1).p('wardrobe', 11, 1).p('lamp', 15, 1);
b.p('fridge', 30, 6).p('sink', 29, 6).p('counter', 28, 6).p('piano', 21, 6).p('sofa', 25, 12).p('side_table', 24, 12)
  .p('bed', 28, 1).p('bathtub', 23, 1).p('lamp', 27, 1);
b.p('long_table', 35, 10).row('chair', 35, 37, 9).row('chair', 35, 37, 11).p('stove', 42, 6).p('counter', 41, 6)
  .p('bed', 39, 1).p('wardrobe', 33, 1).p('vase', 38, 1);
b.p('sofa', 44, 12).p('fridge', 50, 14).p('table', 46, 11).p('bed', 49, 1).p('lamp', 48, 1).p('toilet', 44, 4);
b.row('counter', 1, 2, 29).p('stove', 3, 29).p('sofa', 8, 22).p('table', 4, 24).ps('chair', [[4, 25], [5, 25]])
  .p('bed', 10, 35).p('wardrobe', 4, 36).p('bathtub', 9, 31);
b.p('piano', 22, 28).p('sofa', 15, 21).p('fridge', 24, 21).p('sink', 23, 21).p('bed', 14, 35).p('bookshelf', 20, 36)
  .p('lamp', 24, 33);
b.p('long_table', 31, 25).row('chair', 31, 33, 24).p('stove', 26, 29).p('counter', 27, 29).p('bed', 35, 35)
  .p('wardrobe', 29, 36).p('toilet', 26, 31);
b.p('sofa', 45, 22).p('table', 42, 26).ps('chair', [[42, 25], [43, 25]]).p('fridge', 50, 29).p('sink', 49, 29)
  .p('bed', 39, 35).p('bathtub', 47, 31).p('vase', 39, 33);
// Small things along every flat's walls, and the hallway.
const smalls = [
  ['plant', 'lamp', 'basket', 'books', 'cushion', 'vase'], ['radio', 'plant', 'fan', 'bin', 'cushion'],
  ['books', 'vase', 'plant', 'basket', 'lamp'], ['bin', 'cushion', 'plant', 'box', 'radio'],
];
flats.forEach((f, i) => {
  const [my0, my1, by0, by1] = f.top ? [6, 14, 1, 4] : [21, 29, 31, 36];
  b.edge(f.x0, my0, f.x1, my1, smalls[i % 4], 2, i % 2).edge(f.x0, by0, f.x1, by1, smalls[(i + 1) % 4], 3, 1);
});
b.edge(1, 16, 50, 19, ['plant', 'bin', 'box', 'plant', 'basket'], 4, 2);

export const apartments = b.done([3, 4], [[20, 17], [22, 17], [24, 17], [26, 17], [28, 17]]);

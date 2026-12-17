import { MapBuilder } from './build';

// Gym (medium, 48 x 32): an equipment room (seeker), a full basketball court,
// two locker rooms, a weights and mats hall and a lobby cafe.
const b = new MapBuilder('gym', 'Gym', 48, 32)
  .room(1, 1, 8, 6, ':')       // equipment room (seeker)
  .room(10, 1, 46, 16, '.')    // court
  .room(1, 8, 8, 16, ',')      // locker room A
  .room(1, 18, 22, 30, ':')    // weights and mats
  .room(24, 18, 32, 30, ',')   // locker room B
  .room(34, 18, 46, 30, '=')   // lobby cafe
  .door(9, 3, 'v', '.').door(4, 7, 'h', ',').door(9, 12, 'v', '.').door(4, 17, 'h', ':')
  .door(14, 17, 'h', ':').door(27, 17, 'h', ',').door(40, 17, 'h', '=').door(23, 24, 'v', ',').door(33, 24, 'v', '=');

// Equipment room
b.grid(['ball', 'cone', 'box', 'ball'], 1, 1, 8, 1, 1, 1).p('crate', 1, 6).p('basket', 8, 6).p('bucket', 8, 3);
// Court: hoops at both ends, benches (stools) along the sides, cones on the half line.
b.p('hoop', 27, 1).p('hoop', 27, 16).ps('cone', [[28, 6], [28, 11]]).ps('ball', [[20, 4], [36, 13], [15, 12], [41, 5]])
  .edge(10, 1, 46, 16, ['stool', 'ball', 'bin', 'stool', 'backpack', 'cone'], 2, 1);
// Locker room A
b.col('lockers', 1, 8, 15, 2).ps('stool', [[5, 10], [5, 12], [5, 14]]).p('bin', 8, 16).p('backpack', 8, 8).p('basket', 7, 16);
// Weights and mats hall
b.p('mat', 3, 20).p('mat', 6, 20).p('mat', 9, 20).p('mat', 3, 26).p('mat', 6, 26)
  .ps('drum', [[14, 20], [16, 20], [18, 20], [14, 23], [16, 23], [18, 23]])
  .ps('tire', [[13, 27], [15, 27], [17, 27], [19, 27]]).p('workbench', 11, 25)
  .edge(1, 18, 22, 30, ['ball', 'fan', 'bucket', 'backpack'], 3, 1);
// Locker room B
b.col('lockers', 31, 19, 29, 2).ps('stool', [[27, 20], [27, 23], [27, 26]]).p('toilet', 24, 30).p('sink', 25, 30)
  .p('bin', 24, 18).p('basket', 29, 30).p('backpack', 30, 20);
// Lobby cafe
b.p('vending', 46, 18).p('vending', 45, 18).row('counter', 36, 39, 18).p('fridge', 40, 18)
  .p('table', 37, 22).p('table', 42, 22).p('table', 37, 27).p('table', 42, 27)
  .ps('chair', [[37, 21], [38, 21], [42, 21], [43, 21], [37, 28], [38, 28], [42, 28], [43, 28]])
  .edge(34, 18, 46, 30, ['plant', 'bin', 'tray', 'plant', 'lamp'], 2, 1);

export const gym = b.done([4, 3], [[20, 8], [22, 8], [24, 8], [26, 8], [30, 8]]);

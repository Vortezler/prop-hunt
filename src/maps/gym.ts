import { MapBuilder } from './build';

// Gym (36 x 24, 5 rooms): the weight room, a cardio floor, the boxing room, the pool
// and the showers (seeker).
const b = new MapBuilder('gym', 'Gym', 36, 24)
  .room(1, 1, 14, 11, '&')   // weight room
  .room(16, 1, 34, 8, '=')   // cardio
  .room(16, 10, 25, 22, '.') // boxing
  .room(27, 10, 34, 22, 'p') // pool deck
  .room(29, 12, 33, 20, 'w') // the pool
  .room(1, 13, 14, 22, ',')  // showers (seeker)
  .door(15, 4, 'v', '&')     // weights -> cardio
  .door(6, 12, 'h', ',')     // weights -> showers
  .door(20, 9, 'h', '.')     // cardio -> boxing
  .door(30, 9, 'h', 'p')     // cardio -> pool
  .door(26, 15, 'v', 'p')    // boxing -> pool
  .door(15, 17, 'v', ',');   // showers -> boxing

// Weight room: benches in two rows, free weights on the floor.
for (const y of [2, 6]) for (const x of [2, 6, 10]) b.p('bench_press', x, y);
b.ps('kettlebell', [[4, 9], [9, 9]]).ps('dumbbell', [[2, 4], [11, 4], [7, 9]])
  .edge(1, 1, 14, 11, ['dumbbell', 'kettlebell', 'weight_plate', 'medicine_ball'], 2, 1);
// Cardio: a row of treadmills, a row of bikes.
for (let x = 18; x <= 32; x += 2) b.p('treadmill', x, 2).p('exercise_bike', x, 6);
// Boxing: heavy bags, balls and mats of equipment.
b.ps('punching_bag', [[18, 13], [23, 13], [18, 19], [23, 19]]).ps('medicine_ball', [[20, 16], [22, 21]])
  .edge(16, 10, 25, 22, ['medicine_ball', 'yoga_ball', 'gym_bag', 'kettlebell'], 2, 1);
// Pool: loungers on the deck, floats and towels.
b.p('lounger', 27, 13).p('lounger', 27, 17).ps('pool_float', [[28, 21], [34, 11]]).ps('towel_stack', [[34, 21], [27, 11]]);
// Showers: stalls along the back wall, benches of bags and towels.
b.row('shower', 2, 12, 22, 2).ps('towel_stack', [[1, 14], [10, 15]]).ps('gym_bag', [[3, 17], [9, 18]])
  .edge(1, 13, 14, 22, ['towel_stack', 'gym_bag', 'yoga_ball'], 3);

export const gym = b.done([4, 16], [[8, 8], [24, 8], [21, 15], [27, 12], [10, 17]]);

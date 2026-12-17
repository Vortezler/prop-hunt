import { MapBuilder } from './build';

// Garage (32 x 24, 4 rooms): the service bay with cars up for repair, the tire and
// parts store, the customers' waiting room (seeker), and the paint booth.
const b = new MapBuilder('garage', 'Garage', 32, 24)
  .room(1, 1, 19, 13, '^')   // service bay
  .room(21, 1, 30, 13, ':')  // tire and parts store
  .room(1, 15, 12, 22, '_')  // waiting room (seeker)
  .room(14, 15, 30, 22, ',') // paint booth
  .door(20, 5, 'v', ':')     // bay -> store
  .door(5, 14, 'h', '_')     // bay -> waiting room
  .door(16, 14, 'h', ',')    // bay -> paint booth
  .door(25, 14, 'h', ',');   // store -> paint booth

// Service bay: three cars on the lifts, a fourth waiting, tools around them.
b.p('car', 2, 2).p('car', 7, 2).p('car', 12, 2).p('car', 9, 8)
  .ps('tool_chest', [[17, 1], [19, 1], [1, 6]]).ps('car_jack', [[4, 5], [9, 5], [14, 5]])
  .ps('rim', [[5, 2], [15, 3]]).ps('compressor', [[17, 9], [3, 11]])
  .edge(1, 1, 19, 13, ['oil_can', 'gas_can', 'rim', 'battery'], 3, 1);
// Tire and parts store: racks of tires in rows, parts on the walls.
for (const [x, y] of [[23, 1], [27, 1], [23, 4], [27, 4], [23, 8], [27, 8]] as [number, number][]) b.p('tire_rack', x, y);
b.ps('battery', [[23, 11], [27, 11]]).ps('oil_can', [[29, 6], [21, 10]])
  .edge(21, 1, 30, 13, ['rim', 'battery', 'oil_can'], 2);
// Waiting room: rows of seats, water coolers, the coffee corner.
b.p('waiting_bench', 1, 15).p('waiting_bench', 8, 15).p('waiting_bench', 2, 20).p('waiting_bench', 8, 20)
  .ps('water_cooler', [[12, 15], [12, 22]]).p('tool_chest', 1, 22);
// Paint booth: a car being sprayed, paint cans and compressors.
b.p('car', 20, 18).p('car', 26, 17).ps('compressor', [[18, 19], [24, 21]])
  .grid(['paint_can', 'gas_can'], 15, 17, 18, 21, 2, 2)
  .edge(14, 15, 30, 22, ['paint_can', 'compressor', 'gas_can'], 2, 1);

export const garage = b.done([6, 18], [[9, 6], [15, 7], [12, 11], [22, 6], [17, 16]]);

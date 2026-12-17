import { MapBuilder } from './build';

// Hospital (40 x 28, 6 rooms): the emergency ward, an operating theatre, the pharmacy,
// the waiting room, the lab (seeker) and radiology.
const b = new MapBuilder('hospital', 'Hospital', 40, 28)
  .room(1, 1, 14, 12, 'h')   // emergency ward
  .room(16, 1, 26, 9, ',')   // surgery
  .room(28, 1, 38, 9, '=')   // pharmacy
  .room(16, 11, 26, 26, 'o') // waiting room
  .room(1, 14, 14, 26, 'i')  // lab (seeker)
  .room(28, 11, 38, 26, '_') // radiology
  .door(15, 4, 'v', ',')     // ER -> surgery
  .door(15, 11, 'v', 'o')    // ER -> waiting
  .door(20, 10, 'h', 'o')    // surgery -> waiting
  .door(27, 4, 'v', '=')     // surgery -> pharmacy
  .door(32, 10, 'h', '_')    // pharmacy -> radiology
  .door(6, 13, 'h', 'i')     // ER -> lab
  .door(15, 20, 'v', 'o')    // lab -> waiting
  .door(27, 18, 'v', '_');   // waiting -> radiology

// Emergency ward: two rows of beds, each with a drip and a monitor.
for (const x of [2, 5, 8, 11]) b.p('hospital_bed', x, 1).p('iv_stand', x + 1, 1).p('hospital_bed', x, 7).p('heart_monitor', x + 1, 7);
b.ps('wheelchair', [[3, 5], [10, 5], [13, 10]]).edge(1, 1, 14, 12, ['iv_stand', 'oxygen_tank', 'first_aid'], 3, 2);
// Surgery: two tables under their lamps.
b.p('operating_table', 19, 4).p('operating_table', 23, 4).p('surgical_lamp', 19, 2).p('surgical_lamp', 23, 2)
  .ps('heart_monitor', [[20, 4], [24, 4]]).edge(16, 1, 26, 9, ['sharps_bin', 'oxygen_tank', 'first_aid'], 2, 1);
// Pharmacy: cabinets along the walls and a middle row.
b.p('medicine_cabinet', 29, 1).p('medicine_cabinet', 32, 1).p('medicine_cabinet', 35, 1)
  .p('medicine_cabinet', 30, 5).p('medicine_cabinet', 34, 5).ps('pill_bottles', [[32, 5], [29, 8], [37, 7]])
  .edge(28, 1, 38, 9, ['pill_bottles', 'first_aid'], 3, 1);
// Waiting room: rows of joined seats.
for (const y of [14, 18, 22]) b.p('waiting_chairs', 17, y).p('waiting_chairs', 21, y);
b.ps('wheelchair', [[25, 13], [24, 25]]).p('iv_stand', 16, 25);
// Lab: benches with microscopes.
for (const y of [16, 20]) for (const x of [2, 6, 10]) b.p('lab_bench', x, y).p('microscope', x, y + 1);
b.edge(1, 14, 14, 26, ['sharps_bin', 'oxygen_tank', 'microscope', 'pill_bottles'], 2, 1);
// Radiology: four X-ray machines.
b.p('xray_machine', 30, 14).p('xray_machine', 34, 14).p('xray_machine', 30, 20).p('xray_machine', 34, 20)
  .edge(28, 11, 38, 26, ['oxygen_tank', 'wheelchair', 'heart_monitor'], 3, 1);

export const hospital = b.done([3, 24], [[9, 10], [21, 6], [31, 7], [9, 18], [29, 17]]);

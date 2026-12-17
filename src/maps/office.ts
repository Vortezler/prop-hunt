import { MapBuilder } from './build';

// Office (34 x 24, 5 rooms): the open-plan floor, a meeting room, the server room,
// the break room (seeker) and the CEO's office.
const b = new MapBuilder('office', 'Office', 34, 24)
  .room(1, 1, 20, 12, 'o')   // open plan
  .room(22, 1, 32, 8, '.')   // meeting room
  .room(22, 10, 32, 22, 'd') // server room
  .room(1, 14, 10, 22, ',')  // break room (seeker)
  .room(12, 14, 20, 22, '_') // CEO office
  .door(21, 4, 'v', '.')     // open plan -> meeting
  .door(21, 10, 'v', 'd')    // open plan -> server room
  .door(26, 9, 'h', 'd')     // meeting -> server room
  .door(4, 13, 'h', ',')     // open plan -> break room
  .door(15, 13, 'h', '_')    // open plan -> CEO
  .door(11, 18, 'v', '_');   // break room -> CEO

// Open plan: two rows of desks, each with its chair.
for (const y of [3, 7]) for (const x of [3, 7, 11, 15]) b.p('office_desk', x, y).p('office_chair', x, y + 1);
b.ps('printer', [[19, 1], [1, 10]]).edge(1, 1, 20, 12, ['filing_cabinet', 'cactus', 'paper_stack', 'printer', 'shredder'], 2, 1);
// Meeting room: the long table, chairs round it, the whiteboard.
b.p('conference_table', 24, 3).p('conference_table', 27, 3).p('whiteboard', 31, 1);
for (let x = 24; x <= 29; x += 2) b.p('office_chair', x, 2).p('office_chair', x + 1, 5);
b.ps('cactus', [[22, 1], [32, 8]]).p('paper_stack', 23, 7);
// Server room: three aisles of racks with backup power at the ends.
for (const x of [24, 27, 30]) b.col('server_rack', x, 12, 19);
b.ps('ups', [[24, 21], [27, 21], [30, 21], [32, 12]]).edge(22, 10, 32, 22, ['ups', 'filing_cabinet'], 3);
// Break room: couches, the coffee and microwave counter.
b.ps('coffee_maker', [[1, 14], [2, 14]]).ps('microwave', [[3, 14], [8, 14]]).p('lounge_couch', 2, 18).p('lounge_couch', 6, 21)
  .ps('office_chair', [[8, 18], [3, 20]]).edge(1, 14, 10, 22, ['coffee_maker', 'microwave', 'cactus'], 3);
// CEO office: the big desk, a safe, filing.
b.p('exec_desk', 15, 16).p('office_chair', 15, 17).p('safe', 20, 22).p('safe', 12, 22).p('lounge_couch', 18, 20)
  .edge(12, 14, 20, 22, ['filing_cabinet', 'cactus', 'shredder', 'paper_stack'], 2, 1);

export const office = b.done([5, 17], [[9, 6], [13, 10], [18, 6], [23, 6], [25, 15]]);

import { MapBuilder } from './build';

// Harbor (44 x 30, 6 areas): the fish market, the container yard, a boat repair shed,
// the harbor master's office, the net loft, and the docks over the water. The seeker
// starts in the market.
const b = new MapBuilder('harbor', 'Harbor', 44, 30)
  .room(1, 1, 14, 10, ':')   // fish market
  .room(16, 1, 42, 12, '^')  // container yard
  .room(1, 12, 14, 20, 'd')  // boat repair shed
  .room(16, 14, 26, 20, '.') // harbor master's office
  .room(28, 14, 42, 20, 'k') // net loft
  .room(1, 22, 42, 24, 'k')  // boardwalk
  .room(1, 25, 42, 28, 'w')  // the water
  .room(4, 25, 5, 27, 'k').room(14, 25, 15, 27, 'k').room(24, 25, 25, 27, 'k').room(34, 25, 35, 27, 'k') // piers
  .door(15, 4, 'v', '^')     // market -> yard
  .door(6, 11, 'h', 'd')     // market -> shed
  .door(20, 13, 'h', '.')    // yard -> office
  .door(34, 13, 'h', 'k')    // yard -> loft
  .door(15, 16, 'v', '.')    // shed -> office
  .door(27, 16, 'v', 'k')    // office -> loft
  .door(6, 21, 'h', 'k')     // shed -> boardwalk
  .door(20, 21, 'h', 'k')    // office -> boardwalk
  .door(36, 21, 'h', 'k');   // loft -> boardwalk

// Fish market: two rows of stalls with crates of the catch.
for (const y of [3, 7]) for (const x of [3, 7, 11]) b.p('fish_stall', x, y);
b.edge(1, 1, 14, 10, ['fish_crate', 'lobster_trap'], 2, 1);
// Container yard: two rows of shipping containers.
for (const [x, i] of [[18, 0], [23, 1], [28, 2], [33, 3], [38, 4]] as [number, number][]) {
  b.p(i % 2 ? 'container_red' : 'container', x, 2).p(i % 2 ? 'container' : 'container_red', x, 8);
}
b.ps('bollard', [[16, 1], [42, 6], [16, 11]]).ps('fish_crate', [[22, 5], [37, 6], [27, 11]])
  .edge(16, 1, 42, 12, ['bollard', 'fish_crate', 'buoy', 'rope_coil'], 3, 1);
// Boat repair shed: hulls up on blocks, propellers and oars.
b.p('boat', 3, 14).p('boat', 9, 17).ps('propeller', [[8, 13], [2, 19], [13, 13]]).ps('oar', [[11, 14], [4, 17]])
  .edge(1, 12, 14, 20, ['rope_coil', 'oar', 'net_pile'], 3, 1);
// Harbor master's office: the chart desk, the wheel, an anchor on show.
b.p('nav_desk', 18, 15).p('nav_desk', 23, 18).p('ship_wheel', 25, 14).p('ship_wheel', 16, 20)
  .ps('anchor', [[22, 14], [18, 19]]).edge(16, 14, 26, 20, ['rope_coil', 'anchor', 'buoy'], 3, 1);
// Net loft: traps, nets and buoys.
b.grid(['lobster_trap', 'net_pile', 'buoy'], 30, 15, 41, 19, 3, 2)
  .edge(28, 14, 42, 20, ['buoy', 'rope_coil'], 3, 1);
// Docks: bollards on the edge, gear on the boardwalk and piers.
b.row('bollard', 2, 42, 24, 4).ps('rope_coil', [[5, 27], [15, 27], [25, 27], [35, 27]])
  .ps('buoy', [[10, 22], [30, 22], [41, 22]]).ps('fish_crate', [[13, 22], [27, 22]]).ps('anchor', [[1, 22], [39, 23]]);

export const harbor = b.done([5, 5], [[10, 6], [24, 6], [8, 16], [34, 17], [18, 23]]);

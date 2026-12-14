import { MapBuilder } from './build';

// Warehouse: loading dock, three shelf aisles, packing area, break room,
// office, staging floor, and the security booth (seeker) in the top-left corner.
const b = new MapBuilder('warehouse', 'Warehouse')
  .room(1, 1, 7, 4, '=')       // security booth
  .room(1, 6, 8, 12, '_')      // office
  .room(1, 14, 8, 20, '=')     // break room
  .room(10, 1, 30, 20, ':')    // shelving hall
  .room(1, 22, 16, 28, ':')    // packing area
  .room(18, 22, 30, 28, ':')   // staging floor
  .room(32, 1, 38, 28, ':')    // loading dock
  .door(3, 5, 'h', '=')        // booth -> office
  .door(9, 9, 'v', '_')        // office -> hall
  .door(9, 16, 'v', '=')       // break room -> hall
  .door(4, 21, 'h', '=')       // break room -> packing
  .door(12, 21, 'h').door(24, 21, 'h') // hall -> packing / staging
  .door(17, 25, 'v')           // packing -> staging
  .door(31, 4, 'v').door(31, 10, 'v').door(31, 16, 'v') // hall -> dock
  .door(31, 25, 'v');          // staging -> dock

// Security booth
b.p('chair', 2, 2).p('bin', 7, 1).p('fan', 1, 4).p('toolbox', 6, 4).p('box', 1, 1);
// Office
b.p('teacher_desk', 1, 7).p('chair', 3, 7).p('bookshelf', 6, 6).p('bin', 8, 12).p('box', 1, 12)
  .p('fan', 1, 10).p('stool', 5, 10).p('toolbox', 7, 12).p('vending', 1, 6);
// Break room
b.p('table', 3, 17).ps('chair', [[2, 17], [5, 17]]).ps('stool', [[3, 16], [4, 18]]).p('vending', 1, 14)
  .p('vending', 2, 14).p('counter', 6, 14).p('sink', 7, 14).p('fridge', 8, 14).p('bin', 8, 20)
  .p('bucket', 1, 20).p('fan', 6, 20);
// Shelving hall: four shelf rows make three aisles (rows 4-7, 9-12, 14-17)
for (const y of [3, 8, 13, 18]) for (const x of [11, 16, 22, 26]) b.p('shelving', x, y);
b.ps('crate', [[10, 1], [11, 1], [10, 2], [20, 1], [21, 1], [30, 1], [30, 2], [15, 19]])
  .ps('barrel', [[13, 4], [13, 7], [25, 4], [29, 6], [21, 20]])
  .ps('box', [[17, 4], [18, 4], [28, 7], [12, 12], [19, 12], [27, 9], [10, 20], [11, 20]])
  .ps('pallet', [[23, 7], [15, 14], [26, 17], [12, 17]])
  .ps('cone', [[15, 1], [25, 1], [20, 9], [10, 14]])
  .ps('drum', [[14, 9], [24, 12], [29, 14], [17, 17], [30, 19]])
  .ps('tire', [[22, 4], [10, 9], [27, 12]]).p('bucket', 19, 15).p('toolbox', 21, 14)
  .p('bin', 30, 12).p('fan', 10, 6);
// Packing area
b.p('workbench', 2, 24).p('workbench', 6, 24).p('workbench', 10, 24)
  .ps('stool', [[3, 25], [7, 25], [11, 25]]).ps('box', [[1, 28], [2, 28], [3, 28], [14, 22], [15, 22], [16, 28]])
  .ps('toolbox', [[5, 24], [9, 28]]).ps('pallet', [[13, 27], [6, 28]]).p('bin', 1, 22).p('bucket', 13, 23)
  .p('chair', 14, 25).p('tire', 8, 22).p('crate', 11, 28);
// Staging floor
b.p('forklift', 20, 23).p('pallet_jack', 26, 27)
  .ps('pallet', [[24, 23], [25, 23], [28, 22]]).ps('crate', [[24, 24], [29, 27], [18, 28]])
  .ps('barrel', [[30, 22], [18, 22], [22, 28]]).ps('drum', [[28, 25], [23, 26]])
  .ps('cone', [[19, 25], [27, 22]]).p('box', 25, 26).p('bucket', 30, 28).p('tire', 22, 22);
// Loading dock
b.ps('pallet', [[33, 2], [33, 3], [37, 7], [33, 20]]).ps('crate', [[34, 2], [37, 13], [38, 13], [34, 26]])
  .ps('barrel', [[38, 1], [38, 27]]).ps('drum', [[32, 8], [38, 19]]).ps('cone', [[35, 6], [35, 22], [35, 14]])
  .p('forklift', 35, 9).p('pallet_jack', 33, 17).ps('tire', [[38, 23], [32, 28]])
  .p('box', 37, 2).p('stool', 36, 25).p('bucket', 32, 13).p('chair', 38, 16);

export const warehouse = b.done([3, 2], [[14, 10], [17, 10], [20, 11], [23, 10], [27, 11]]);

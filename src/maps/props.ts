// Prop catalog. `w`/`h` are the footprint in tiles; `bw`/`bh` the collision
// and hit box in world pixels, centred on the footprint. Every prop stops
// shots; `solid` only controls whether players walk through it.
// Every prop can be copied. `scenery` marks the big or one-off furniture; the
// map checks only require several copies of the small, non-scenery kinds.

export interface PropType {
  id: string; name: string;
  w: number; h: number; bw: number; bh: number;
  solid: boolean; disguisable: boolean; scenery: boolean;
}

const t = (id: string, name: string, bw: number, bh: number, solid = true): PropType =>
  ({ id, name, w: 1, h: 1, bw, bh, solid, disguisable: true, scenery: false });
const s = (id: string, name: string, w: number, h: number, inset = 2, solid = true): PropType =>
  ({ id, name, w, h, bw: w * 32 - inset * 2, bh: h * 32 - inset * 2, solid, disguisable: true, scenery: true });

export const PROP_TYPES: PropType[] = [
  // Small objects (one tile)
  t('chair', 'Chair', 22, 24),
  t('stool', 'Stool', 18, 18),
  t('side_table', 'Side table', 24, 24),
  t('lamp', 'Floor lamp', 16, 22),
  t('plant', 'Potted plant', 22, 26),
  t('books', 'Book stack', 20, 16, false),
  t('box', 'Cardboard box', 26, 24),
  t('bin', 'Trash can', 20, 24),
  t('vase', 'Vase', 16, 22),
  t('basket', 'Laundry basket', 24, 20),
  t('bucket', 'Bucket', 20, 20),
  t('fan', 'Electric fan', 20, 26),
  t('radio', 'Radio', 22, 16, false),
  t('cushion', 'Floor cushion', 24, 18, false),
  t('desk', 'Student desk', 28, 24),
  t('backpack', 'Backpack', 18, 22, false),
  t('globe', 'Globe', 20, 26),
  t('ball', 'Ball', 18, 18, false),
  t('tray', 'Lunch tray', 24, 16, false),
  t('crate', 'Wooden crate', 28, 28),
  t('barrel', 'Barrel', 24, 26),
  t('pallet', 'Pallet', 30, 26, false),
  t('cone', 'Traffic cone', 18, 22),
  t('toolbox', 'Toolbox', 22, 16, false),
  t('drum', 'Oil drum', 24, 28),
  t('tire', 'Tire', 24, 24),
  // Scenery (copyable too)
  s('bed', 'Bed', 2, 2),
  s('sofa', 'Sofa', 3, 1),
  s('table', 'Table', 2, 1),
  s('counter', 'Counter', 1, 1, 0),
  s('fridge', 'Fridge', 1, 1, 1),
  s('stove', 'Stove', 1, 1, 0),
  s('sink', 'Sink', 1, 1, 0),
  s('toilet', 'Toilet', 1, 1, 4),
  s('bathtub', 'Bathtub', 2, 1),
  s('wardrobe', 'Wardrobe', 2, 1),
  s('bookshelf', 'Bookshelf', 2, 1, 1),
  s('piano', 'Piano', 2, 1, 1),
  s('lockers', 'Lockers', 2, 1, 0),
  s('chalkboard', 'Chalkboard', 3, 1, 4),
  s('teacher_desk', 'Teacher desk', 2, 1),
  s('long_table', 'Cafeteria table', 3, 1),
  s('vending', 'Vending machine', 1, 1, 1),
  s('shelving', 'Shelving', 4, 1, 0),
  s('pallet_jack', 'Pallet jack', 2, 1, 4),
  s('forklift', 'Forklift', 2, 2, 3),
  s('workbench', 'Workbench', 2, 1),
  s('hoop', 'Basketball hoop', 2, 1, 6),
  s('mat', 'Gym mat', 2, 2, 0, false),

  // The ten newer maps each have their own objects, used nowhere else.
  // Diner
  s('booth', 'Booth seat', 2, 1, 1), s('jukebox', 'Jukebox', 1, 1, 3), s('griddle', 'Griddle', 2, 1),
  s('steel_table', 'Prep table', 2, 1, 4), s('freezer_chest', 'Chest freezer', 2, 1), s('dumpster', 'Dumpster', 2, 1),
  t('diner_table', 'Diner table', 26, 26), t('swivel_stool', 'Swivel stool', 22, 22), t('condiments', 'Ketchup and mustard', 20, 22, false),
  t('milkshake', 'Milkshake', 16, 26, false), t('stock_pot', 'Stock pot', 28, 24), t('fryer', 'Deep fryer', 26, 26),
  t('ice_block', 'Ice block', 22, 22), t('trash_bag', 'Trash bag', 26, 22, false), t('hydrant', 'Fire hydrant', 18, 24),
  // Campsite
  s('tent', 'Tent', 2, 2, 4), s('campfire', 'Campfire', 1, 1, 2), s('canoe', 'Canoe', 3, 1, 3),
  s('picnic_table', 'Picnic table', 2, 1), s('pine_tree', 'Pine tree', 1, 2, 4), s('log', 'Log', 2, 1, 4),
  t('stump', 'Tree stump', 26, 26), t('lantern', 'Lantern', 18, 26), t('cooler', 'Cooler', 26, 22),
  t('sleeping_bag', 'Sleeping bag', 18, 30, false), t('tackle_box', 'Tackle box', 22, 18), t('bush', 'Bush', 26, 26),
  t('firewood', 'Firewood', 24, 22), t('life_ring', 'Life ring', 26, 26, false),
  // Garage
  s('car', 'Car', 2, 2, 4), s('tool_chest', 'Tool chest', 1, 1, 3), s('tire_rack', 'Tire rack', 2, 1),
  s('waiting_bench', 'Waiting seats', 2, 1),
  t('oil_can', 'Oil can', 14, 22), t('gas_can', 'Gas can', 22, 24), t('car_jack', 'Car jack', 26, 14, false),
  t('rim', 'Wheel rim', 26, 26), t('paint_can', 'Paint can', 22, 22), t('compressor', 'Air compressor', 26, 20),
  t('battery', 'Car battery', 22, 22), t('water_cooler', 'Water cooler', 18, 28),
  // Office
  s('office_desk', 'Office desk', 2, 1), s('conference_table', 'Conference table', 3, 2, 4), s('whiteboard', 'Whiteboard', 2, 1, 4),
  s('server_rack', 'Server rack', 1, 1, 3), s('exec_desk', 'Executive desk', 2, 1), s('safe', 'Safe', 1, 1, 3),
  t('office_chair', 'Office chair', 26, 26), t('printer', 'Printer', 26, 22), t('coffee_maker', 'Coffee maker', 18, 26),
  t('filing_cabinet', 'Filing cabinet', 22, 30), t('shredder', 'Shredder', 22, 22), t('paper_stack', 'Paper stack', 22, 20, false),
  t('cactus', 'Cactus', 20, 26), t('ups', 'Power backup', 18, 24), t('microwave', 'Microwave', 28, 18),
  s('lounge_couch', 'Lounge couch', 2, 1),
  // Gym
  s('treadmill', 'Treadmill', 1, 2, 3), s('exercise_bike', 'Exercise bike', 1, 1, 4), s('bench_press', 'Bench press', 2, 1),
  s('punching_bag', 'Punching bag', 1, 1, 3), s('lounger', 'Pool lounger', 1, 2, 3), s('shower', 'Shower', 1, 1, 1),
  t('dumbbell', 'Dumbbell', 26, 14, false), t('kettlebell', 'Kettlebell', 20, 24), t('weight_plate', 'Weight plate', 26, 26, false),
  t('yoga_ball', 'Yoga ball', 26, 26), t('towel_stack', 'Towels', 22, 22), t('medicine_ball', 'Medicine ball', 24, 24),
  t('gym_bag', 'Gym bag', 26, 22, false), t('pool_float', 'Pool float', 26, 26, false),
  // Library
  s('tall_shelf', 'Library shelf', 3, 1, 1), s('carrel', 'Study carrel', 1, 1, 1), s('reading_table', 'Reading table', 2, 2, 4),
  s('front_desk', 'Front desk', 3, 1), s('map_cabinet', 'Map cabinet', 2, 1),
  t('book_cart', 'Book cart', 26, 26), t('armchair', 'Armchair', 26, 26), t('reading_lamp', 'Reading lamp', 22, 26),
  t('bean_bag', 'Bean bag', 28, 24), t('toy_blocks', 'Toy blocks', 22, 22, false), t('rocking_horse', 'Rocking horse', 28, 24),
  t('archive_box', 'Archive box', 26, 22), t('card_catalog', 'Card catalog', 24, 30),
  // Apartments
  s('washer', 'Washing machine', 1, 1, 2), s('dryer', 'Dryer', 1, 1, 2), s('arcade', 'Arcade cabinet', 1, 1, 2),
  s('big_tv', 'Television', 2, 1, 3), s('crib', 'Crib', 2, 1), s('deck_chair', 'Deck chair', 1, 2, 3),
  s('mailboxes', 'Mailboxes', 2, 1), s('sculpture', 'Sculpture', 1, 1, 3),
  t('detergent', 'Detergent', 18, 22), t('easel', 'Easel', 22, 28), t('gaming_chair', 'Gaming chair', 22, 26),
  t('stroller', 'Stroller', 22, 24), t('high_chair', 'High chair', 20, 26), t('teddy', 'Teddy bear', 20, 24, false),
  t('watering_can', 'Watering can', 24, 20), t('sunflower', 'Sunflower', 18, 28),
  // Hospital
  s('hospital_bed', 'Hospital bed', 1, 2, 2), s('operating_table', 'Operating table', 1, 2, 4), s('surgical_lamp', 'Surgical lamp', 1, 1, 2),
  s('xray_machine', 'X-ray machine', 2, 2, 3), s('medicine_cabinet', 'Medicine cabinet', 2, 1), s('waiting_chairs', 'Waiting chairs', 3, 1),
  s('lab_bench', 'Lab bench', 2, 1),
  t('iv_stand', 'IV stand', 20, 28), t('heart_monitor', 'Heart monitor', 26, 26), t('wheelchair', 'Wheelchair', 28, 24),
  t('pill_bottles', 'Pill bottles', 22, 20, false), t('sharps_bin', 'Sharps bin', 22, 22), t('microscope', 'Microscope', 18, 26),
  t('oxygen_tank', 'Oxygen tank', 22, 26), t('first_aid', 'First-aid kit', 22, 20, false),
  // Hotel
  s('reception_desk', 'Reception desk', 3, 1), s('grand_piano', 'Grand piano', 2, 2, 3), s('banquet_table', 'Banquet table', 2, 2, 3),
  s('king_bed', 'King bed', 2, 2, 1), s('hot_tub', 'Hot tub', 2, 2, 1), s('massage_table', 'Massage table', 1, 2, 3),
  s('card_table', 'Card table', 2, 1), s('roulette', 'Roulette table', 2, 1), s('luggage_cart', 'Luggage cart', 1, 1, 3),
  t('suitcase', 'Suitcase', 26, 20), t('champagne_bucket', 'Champagne bucket', 22, 28), t('candelabra', 'Candelabra', 20, 26),
  t('banquet_chair', 'Banquet chair', 18, 26), t('slot_machine', 'Slot machine', 26, 30), t('chips', 'Poker chips', 22, 20, false),
  t('postcard_rack', 'Postcard rack', 26, 26), t('bouquet', 'Bouquet', 22, 26),
  // Harbor
  s('container', 'Shipping container', 4, 2, 2), s('container_red', 'Red container', 4, 2, 2), s('boat', 'Boat', 3, 2, 3),
  s('ship_wheel', 'Ship wheel', 1, 1, 2), s('fish_stall', 'Fish stall', 2, 1), s('propeller', 'Propeller', 1, 1, 3),
  s('nav_desk', 'Chart desk', 2, 1),
  t('bollard', 'Bollard', 22, 22), t('rope_coil', 'Rope coil', 26, 26, false), t('anchor', 'Anchor', 26, 28),
  t('buoy', 'Buoy', 24, 26), t('fish_crate', 'Fish crate', 28, 24), t('lobster_trap', 'Lobster trap', 26, 22),
  t('net_pile', 'Fishing net', 26, 22, false), t('oar', 'Oar', 26, 26, false),
];

export const PROPS = new Map(PROP_TYPES.map(type => [type.id, type]));

export function propType(id: string): PropType {
  const type = PROPS.get(id);
  if (!type) throw new Error('Unknown prop ' + id);
  return type;
}

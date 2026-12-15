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
];

export const PROPS = new Map(PROP_TYPES.map(type => [type.id, type]));

export function propType(id: string): PropType {
  const type = PROPS.get(id);
  if (!type) throw new Error('Unknown prop ' + id);
  return type;
}

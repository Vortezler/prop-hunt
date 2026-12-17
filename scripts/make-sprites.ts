// Builds public/assets/*.png from the Kenney CC0 sheets in art/kenney and
// hand-drawn 16x16 pixel art for items the packs do not have.
// Run: npm run sprites
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { PNG } from 'pngjs';
import { NEW_ART, NEW_FLOORS, NEW_KENNEY, Pen } from './new-art';

const OUT = 'public/assets';
type Img = { w: number; h: number; data: Uint8Array };

function load(path: string): Img {
  const png = PNG.sync.read(readFileSync(path));
  return { w: png.width, h: png.height, data: new Uint8Array(png.data) };
}
const sheets = {
  indoor: load('art/kenney/roguelike-indoors.png'),
  city: load('art/kenney/roguelike-modern-city.png'),
  chars: load('art/kenney/roguelike-characters.png'),
};
type Sheet = keyof typeof sheets;

const blank = (w: number, h: number): Img => ({ w, h, data: new Uint8Array(w * h * 4) });

function blit(dst: Img, src: Img, sx: number, sy: number, w: number, h: number, dx: number, dy: number) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((sy + y) * src.w + sx + x) * 4;
    const a = src.data[si + 3];
    if (!a) continue;
    const di = ((dy + y) * dst.w + dx + x) * 4;
    dst.data.set(src.data.subarray(si, si + 4), di);
  }
}

/** Compose tiles from a sheet (16 px tiles, 1 px margin). cells: [col,row,dx,dy] in tiles. */
function tiles(sheet: Sheet, w: number, h: number, cells: [number, number, number, number][]): Img {
  const img = blank(w * 16, h * 16);
  for (const [c, r, dx, dy] of cells) blit(img, sheets[sheet], c * 17, r * 17, 16, 16, dx * 16, dy * 16);
  return img;
}
const one = (sheet: Sheet, c: number, r: number) => tiles(sheet, 1, 1, [[c, r, 0, 0]]);

// --------------------------------------------------------------- drawn art
// Palette chosen to sit with Kenney's roguelike colours.
const PAL: Record<string, string> = {
  K: '#4a3524', k: '#2b2b30', W: '#c49a6c', w: '#9c6b3f', V: '#7a4f2c',
  G: '#a9adb3', g: '#6e737a', D: '#4c5056', L: '#dfe3e6', E: '#f4f4f4',
  R: '#c8552b', r: '#8f3a1d', O: '#e9862f', Y: '#f2c94c', y: '#c99a2e',
  B: '#3f8fc4', b: '#2a5f8a', T: '#3aa79e', t: '#26736c', N: '#4caf6a', n: '#2e7a45',
  P: '#9b7bc7', C: '#efe4c4', c: '#cdbf98', S: '#f0c8a0', M: '#5a8a4a', U: '#3a5d8f',
};
function hex(c: string) { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; }

function art(rows: string[]): Img {
  const h = rows.length, w = rows[0].length;
  const img = blank(w, h);
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error('ragged art row ' + y + ': ' + row);
    [...row].forEach((ch, x) => {
      if (ch === '.' || ch === ' ') return;
      const col = PAL[ch];
      if (!col) throw new Error('unknown palette key ' + ch);
      img.data.set(hex(col), (y * w + x) * 4);
    });
  });
  return img;
}

const drawn: Record<string, string[]> = {
  books: [
    '................', '................', '................', '................',
    '................', '...KKKKKKKKKK...', '...KBBBBBBBBK...', '...KKKKKKKKKK...',
    '..KKKKKKKKKKK...', '..KRRRRRRRRRK...', '..KKKKKKKKKKK...', '...KKKKKKKKKKK..',
    '...KNNNNNNNNNK..', '...KKKKKKKKKKK..', '................', '................',
  ],
  fan: [
    '................', '.....kkkkkk.....', '....kLGLLGLk....', '...kLLGGGLGLk...',
    '...kGLLGGLLGk...', '...kLGGDDGGLk...', '...kGLLGGLLGk...', '...kLGLGGGLLk...',
    '....kLLGLGLk....', '.....kkkkkk.....', '.......kk.......', '.......kk.......',
    '.......kk.......', '.....kkkkkk.....', '....kDDDDDDk....', '................',
  ],
  cushion: [
    '................', '................', '................', '................',
    '...KKKKKKKKKK...', '..KPPPPPPPPPPK..', '..KPPPPPPPPPPK..', '..KPPPKPPKPPPK..',
    '..KPPPPPPPPPPK..', '..KPPPKPPKPPPK..', '..KPPPPPPPPPPK..', '..KPPPPPPPPPPK..',
    '...KKKKKKKKKK...', '................', '................', '................',
  ],
  desk: [
    '................', '................', '.KKKKKKKKKKKKKK.', '.KWWWWWWWWWWWWK.',
    '.KWWWWWWWWWWWWK.', '.KWWWWWWWWWWWWK.', '.KWWWWWWWWWWWWK.', '.KwwwwwwwwwwwwK.',
    '.KKKKKKKKKKKKKK.', '..Kg........gK..', '..Kg........gK..', '..Kg........gK..',
    '..Kg........gK..', '..KK........KK..', '................', '................',
  ],
  globe: [
    '................', '.....kkkkk......', '....kBBNNBk.....', '...kBNNNBBBk....',
    '...kBBNBBNNk....', '...kBBBBNNNk.y..', '...kNNBBBNBk.y..', '....kBBNBBk.y...',
    '.....kkkkk.y....', '.......yyy......', '.......kk.......', '.......kk.......',
    '.....kkkkkk.....', '....kwwwwwwk....', '.....kkkkkk.....', '................',
  ],
  ball: [
    '................', '................', '................', '................',
    '.....kkkkkk.....', '....kOOkOOOk....', '...kOOOkOOOOk...', '...kkkkkkkkkk...',
    '...kOOOkOOOOk...', '...kOOOkOOOOk...', '....kOOkOOOk....', '.....kkkkkk.....',
    '................', '................', '................', '................',
  ],
  tray: [
    '................', '................', '................', '................',
    '..gggggggggggg..', '..gLLLLLLLLLLg..', '..gLRRLLLYYYLg..', '..gLRRLLLYYYLg..',
    '..gLLLLLLLLLLg..', '..gLNNNLLCCCLg..', '..gLNNNLLCCCLg..', '..gLLLLLLLLLLg..',
    '..gggggggggggg..', '................', '................', '................',
  ],
  toolbox: [
    '................', '................', '................', '................',
    '................', '......kkkk......', '.....k....k.....', '..kkkkkkkkkkkk..',
    '..kRRRRRRRRRRk..', '..kRRRRggRRRRk..', '..krrrrrrrrrrk..', '..kRRRRRRRRRRk..',
    '..kRRRRRRRRRRk..', '..kkkkkkkkkkkk..', '................', '................',
  ],
  basket: [
    '................', '................', '................', '..KKKKKKKKKKKK..',
    '..KEEPEEBBEEEK..', '..KWwWwWwWwWwK..', '..KwWwWwWwWwWK..', '..KWwWwWwWwWwK..',
    '..KwWwWwWwWwWK..', '..KWwWwWwWwWwK..', '..KwWwWwWwWwWK..', '...KWwWwWwWwK...',
    '...KKKKKKKKKK...', '................', '................', '................',
  ],
  bucket: [
    '................', '................', '................', '....g......g....',
    '.....g....g.....', '...kkkkkkkkkk...', '...kBBBBBBBBk...', '...kbBBBBBBbk...',
    '....kBBBBBBk....', '....kbBBBBbk....', '....kBBBBBBk....', '....kbBBBBbk....',
    '.....kkkkkk.....', '................', '................', '................',
  ],
  toilet: [
    '................', '...kkkkkkkkkk...', '...kLLLLLLLLk...', '...kEEEEEEEEk...',
    '...kkkkkkkkkk...', '....kEEEEEEk....', '...kEEEEEEEEk...', '...kELLLLLLEk...',
    '...kELBBBBLEk...', '...kELBBBBLEk...', '...kELLLLLLEk...', '....kEEEEEEk....',
    '.....kkkkkk.....', '................', '................', '................',
  ],
  pistol: [
    '................', '................', '................', '................',
    '................', '...kkkkkkkkkkk..', '...kDDDDDDDDDDk.', '...kDgggggggDDk.',
    '...kkkkDDDkkkk..', '......kDDkk.....', '.....kDDDk......', '.....kDDk.......',
    '.....kkkk.......', '................', '................', '................',
  ],
  bathtub: [
    '................................', '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.',
    '.kEEEEEEEEEEEEEEEEEEEEEEEEEEEEk.', '.kELLLLLLLLLLLLLLLLLLLLLLLLLLEk.',
    '.kELBBBBBBBBBBBBBBBBBBBBBBBBLEk.', '.kELBBBBBBBBBBBBBBBBBBBBBBBBLgk.',
    '.kELBBBBBBBBBBBBBBBBBBBBBBBBLgk.', '.kELBBBBBBBBBBBBBBBBBBBBBBBBLEk.',
    '.kELBBBBBBBBBBBBBBBBBBBBBBBBLEk.', '.kELBBBBBBBBBBBBBBBBBBBBBBBBLEk.',
    '.kELBBBBBBBBBBBBBBBBBBBBBBBBLEk.', '.kELBBBBBBBBBBBBBBBBBBBBBBBBLEk.',
    '.kELLLLLLLLLLLLLLLLLLLLLLLLLLEk.', '.kEEEEEEEEEEEEEEEEEEEEEEEEEEEEk.',
    '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.', '................................',
  ],
  lockers: [
    'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk', 'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk',
    'kBbbbbbBkBbbbbbBkBbbbbbBkBbbbbBk', 'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk',
    'kBbbbbbBkBbbbbbBkBbbbbbBkBbbbbBk', 'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk',
    'kBBBBBGBkBBBBBGBkBBBBBGBkBBBBGBk', 'kBBBBBGBkBBBBBGBkBBBBBGBkBBBBGBk',
    'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk', 'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk',
    'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk', 'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk',
    'kBBBBBBBkBBBBBBBkBBBBBBBkBBBBBBk', 'kbbbbbbbkbbbbbbbkbbbbbbbkbbbbbbk',
    'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk', 'kk..kk..kk..kk..kk..kk..kk..kk..',
  ],
  workbench: [
    '................................', 'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    'KWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWK', 'KWWgggWWWWWWWWWWWWWWWWWRRRRWWWWK',
    'KWWgggWWWWWWWWkkkWWWWWWRRRRWWWWK', 'KWWWWWWWWWWWWWWWkkkWWWWWWWWWWWWK',
    'KWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWK', 'KwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwK',
    'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK', '.Kw..........................wK.',
    '.Kw..........................wK.', '.KwKKKKKKKKKKKKKKKKKKKKKKKKKKwK.',
    '.Kw..........................wK.', '.Kw..........................wK.',
    '.KK..........................KK.', '................................',
  ],
  hoop: [
    '................................', '......kkkkkkkkkkkkkkkkkkkk......',
    '......kEEEEEEEEEEEEEEEEEEk......', '......kEEEEERRRRRRRREEEEEk......',
    '......kEEEEERkkkkkkREEEEEk......', '......kEEEEERRRRRRRREEEEEk......',
    '......kkkkkkkkkkkkkkkkkkkk......', '.............OOOOOO.............',
    '............OEEEEEEO............', '............OEEEEEEO............',
    '.............OOOOOO.............', '..............E..E..............',
    '...............EE...............', '................................',
    '................................', '................................',
  ],
};

function shelving(): Img {
  const img = blank(64, 16);
  const frame = art([
    'kkkkkkkkkkkkkkkk', 'kOOOOOOOOOOOOOOk', 'kOgggggggggggggk', 'kOg............k',
    'kOg............k', 'kOg............k', 'kOg............k', 'kOgggggggggggggk',
    'kOg............k', 'kOg............k', 'kOg............k', 'kOg............k',
    'kOgggggggggggggk', 'kOOOOOOOOOOOOOOk', 'kkkkkkkkkkkkkkkk', '................',
  ]);
  for (let i = 0; i < 4; i++) {
    blit(img, frame, 0, 0, 16, 16, i * 16, 0);
    const a = (i % 2) ? one('city', 13, 16) : one('city', 14, 16);
    blit(img, a, 2, 4, 12, 4, i * 16 + 3, 3);
    blit(img, i % 3 ? one('city', 13, 16) : one('city', 15, 15), 2, 4, 12, 4, i * 16 + 3, 8);
  }
  return img;
}

function chalkboard(): Img {
  const img = blank(48, 16);
  const rows: string[] = [];
  rows.push('.' + 'K'.repeat(46) + '.');
  for (let y = 1; y < 12; y++) rows.push('.K' + (y === 1 || y === 11 ? 'W' : 'W') + 'n'.repeat(42) + 'WK.');
  rows.push('.' + 'K'.repeat(46) + '.');
  rows.push('...' + 'W'.repeat(42) + '...');
  rows.push('.'.repeat(48)); rows.push('.'.repeat(48));
  const board = art(rows.map((r, y) => {
    if (y >= 2 && y <= 10) {
      const chars = [...r];
      for (let x = 5; x < 42; x++) if ((x * 7 + y * 13) % 11 === 0 && y % 3 === 1) chars[x] = 'E';
      return chars.join('');
    }
    return r;
  }));
  blit(img, board, 0, 0, 48, 16, 0, 0);
  return img;
}

function sofa(): Img {
  const rows = [
    '................................................',
    '..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
    '..KrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrK..',
    '..KrRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrK..',
    '..KrRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRrK..',
    'KKKrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrKKK',
    'KrrKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKrrK',
    'KrRKOOOOOOOOOOOOOKOOOOOOOOOOOOKOOOOOOOOOOOOOKRrK',
    'KrRKOOOOOOOOOOOOOKOOOOOOOOOOOOKOOOOOOOOOOOOOKRrK',
    'KrRKOOOOOOOOOOOOOKOOOOOOOOOOOOKOOOOOOOOOOOOOKRrK',
    'KrRKOOOOOOOOOOOOOKOOOOOOOOOOOOKOOOOOOOOOOOOOKRrK',
    'KrRKRRRRRRRRRRRRRKRRRRRRRRRRRRKRRRRRRRRRRRRRKRrK',
    'KrrKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKrrK',
    'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.KK..........................................KK.',
    '................................................',
  ];
  return art(rows);
}

function palletJack(): Img {
  return art([
    '................................', '..kk............................',
    '..kDk...........................', '...kDk..........................',
    '....kDkkkkkkkkkkkkkkkkkkkkkkkk..', '....kRRRRRgggggggggggggggggggk..',
    '....kRRRRRkkkkkkkkkkkkkkkkkkkk..', '....kRRRRRk.....................',
    '....kRRRRRk.....................', '....kRRRRRkkkkkkkkkkkkkkkkkkkk..',
    '....kRRRRRgggggggggggggggggggk..', '....kkkkkkkkkkkkkkkkkkkkkkkkkk..',
    '.....kk......................k..', '................................',
    '................................', '................................',
  ]);
}

function forklift(): Img {
  const rows = [
    '................................', '..........kkkkkkkkkkkk..........',
    '..........kDDDDDDDDDDk..........', '..........kD........Dk..........',
    '........kkkYYYYYYYYYYkkk........', '........kYYYYYYYYYYYYYYk........',
    '......kkkYYYkkkkkkkkYYYYkkk.....', '......kDDkYkDDDDDDDDkYkDDk......',
    '......kDDkYkDDDDDDDDkYkDDk......', '......kkkkYkDDDDDDDDkYkkkk......',
    '.........kYkkkkkkkkkkYk.........', '.........kYYYYYYYYYYYYk.........',
    '.........kYYYyyyyyyYYYk.........', '......kkkkYYYYYYYYYYYYkkkk......',
    '......kDDkYYYYYYYYYYYYkDDk......', '......kDDkYYYYYYYYYYYYkDDk......',
    '......kkkkYYYYYYYYYYYYkkkk......', '.........kYYYYYYYYYYYYk.........',
    '.........kkkkkkkkkkkkkk.........', '...........kg......gk...........',
    '...........kg......gk...........', '...........kg......gk...........',
    '...........kg......gk...........', '...........kg......gk...........',
    '...........kg......gk...........', '...........kg......gk...........',
    '...........kk......kk...........', '................................',
    '................................', '................................',
    '................................', '................................',
  ];
  return art(rows);
}

function mat(): Img {
  const rows: string[] = [];
  for (let y = 0; y < 32; y++) {
    if (y === 0 || y === 31) rows.push('.' + 'b'.repeat(30) + '.');
    else rows.push('b' + [...Array(30)].map((_, x) => (y === 15 || y === 16 || x === 14 || x === 15) ? 'b' : 'B').join('') + 'b');
  }
  return art(rows);
}

// --------------------------------------------------------------- floors and walls

function fill(color: string, noise: string, seed: number, outline?: string): Img {
  const img = blank(16, 16);
  const a = hex(color), b = hex(noise);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = (x * 73 + y * 151 + seed * 37 + x * y * 11) % 23;
    img.data.set(n === 0 || n === 7 ? b : a, (y * 16 + x) * 4);
  }
  if (outline) {
    const o = hex(outline);
    for (let i = 0; i < 16; i++) { img.data.set(o, i * 4); img.data.set(o, (i * 16) * 4); }
  }
  return img;
}

function wall(): Img {
  const img = blank(16, 16);
  const top = hex('#5b5f6b'), line = hex('#474a54'), hi = hex('#6f7480');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const brickRow = Math.floor(y / 4);
    const offset = brickRow % 2 ? 4 : 0;
    const edge = y % 4 === 3 || (x + offset) % 8 === 7;
    img.data.set(edge ? line : (y % 4 === 0 ? hi : top), (y * 16 + x) * 4);
  }
  return img;
}

function rug(): Img {
  const img = blank(16, 16);
  const base = hex('#a8463a'), band = hex('#d9a441'), dot = hex('#7d2f28');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = (x === 2 || x === 13 || y === 2 || y === 13) ? band : ((x + y) % 6 === 0 ? dot : base);
    img.data.set(v, (y * 16 + x) * 4);
  }
  return img;
}

// --------------------------------------------------------------- characters

function character(body: [number, number], shirt: [number, number], hair: [number, number], legs: [number, number]): Img {
  return tiles('chars', 1, 1, [[...body, 0, 0], [...legs, 0, 0], [...shirt, 0, 0], [...hair, 0, 0]]);
}

// --------------------------------------------------------------- catalogue

const props: Record<string, () => Img> = {
  chair: () => one('indoor', 0, 2),
  stool: () => one('indoor', 17, 3),
  side_table: () => one('indoor', 4, 4),
  lamp: () => one('indoor', 20, 5),
  plant: () => one('indoor', 16, 0),
  books: () => art(drawn.books),
  box: () => one('city', 13, 16),
  bin: () => one('city', 15, 13),
  vase: () => one('indoor', 16, 4),
  basket: () => art(drawn.basket),
  bucket: () => art(drawn.bucket),
  fan: () => art(drawn.fan),
  radio: () => one('city', 2, 13),
  cushion: () => art(drawn.cushion),
  desk: () => art(drawn.desk),
  backpack: () => one('city', 23, 26),
  globe: () => art(drawn.globe),
  ball: () => art(drawn.ball),
  tray: () => art(drawn.tray),
  crate: () => one('city', 15, 15),
  barrel: () => one('city', 32, 3),
  pallet: () => one('city', 15, 16),
  cone: () => one('city', 14, 18),
  toolbox: () => art(drawn.toolbox),
  drum: () => one('city', 33, 3),
  tire: () => one('city', 12, 14),
  bed: () => tiles('indoor', 2, 2, [[12, 0, 0, 0], [13, 0, 1, 0], [12, 1, 0, 1], [13, 1, 1, 1]]),
  sofa,
  table: () => tiles('indoor', 2, 1, [[3, 0, 0, 0], [4, 0, 1, 0]]),
  counter: () => one('indoor', 1, 12),
  fridge: () => one('indoor', 11, 15),
  stove: () => one('indoor', 14, 14),
  sink: () => one('indoor', 8, 12),
  toilet: () => art(drawn.toilet),
  bathtub: () => art(drawn.bathtub),
  wardrobe: () => tiles('indoor', 2, 1, [[12, 13, 0, 0], [13, 13, 1, 0]]),
  bookshelf: () => tiles('indoor', 2, 1, [[20, 17, 0, 0], [21, 17, 1, 0]]),
  piano: () => tiles('indoor', 2, 1, [[23, 8, 0, 0], [24, 8, 1, 0]]),
  lockers: () => art(drawn.lockers),
  chalkboard,
  teacher_desk: () => tiles('indoor', 2, 1, [[4, 8, 0, 0], [7, 8, 1, 0]]),
  long_table: () => tiles('indoor', 3, 1, [[4, 6, 0, 0], [5, 6, 1, 0], [7, 6, 2, 0]]),
  vending: () => one('city', 24, 8),
  shelving,
  pallet_jack: palletJack,
  forklift,
  workbench: () => art(drawn.workbench),
  hoop: () => art(drawn.hoop),
  mat,
  ...NEW_ART,
  ...Object.fromEntries(Object.entries(NEW_KENNEY).map(([id, [sheet, w, h, cells]]) => [id, () => tiles(sheet, w, h, cells)])),
};

const floors: Record<string, () => Img> = {
  wood: () => one('city', 3, 19),
  tile: () => one('city', 6, 19),
  carpet: () => fill('#5d6fa8', '#52639a', 1),
  grass: () => one('city', 0, 24),
  concrete: () => one('city', 2, 24),
  lino: () => one('city', 0, 19),
  rug: rug,
  wall,
  ...Object.fromEntries(Object.entries(NEW_FLOORS).map(([id, draw]) => [id, () => { const p = new Pen(16, 16); draw(p); return p.img; }])),
};

const characters = [
  character([0, 0], [6, 0], [19, 0], [3, 0]),
  character([0, 1], [10, 0], [20, 1], [3, 1]),
  character([0, 2], [14, 0], [21, 0], [3, 2]),
  character([0, 0], [6, 5], [22, 4], [3, 3]),
  character([0, 1], [10, 5], [24, 0], [3, 4]),
  character([0, 2], [14, 5], [25, 4], [3, 0]),
];

function save(name: string, img: Img) {
  const png = new PNG({ width: img.w, height: img.h });
  png.data = Buffer.from(img.data);
  writeFileSync(`${OUT}/${name}.png`, PNG.sync.write(png));
}

// Everything goes into one sprite sheet (sprites.png + sprites.json): loading ~230 small
// files one by one took seconds. Shelf packing, widest first, 1 px apart.
const all: [string, Img][] = [
  ...Object.entries(props).map(([id, make]) => ['prop-' + id, make()] as [string, Img]),
  ...Object.entries(floors).map(([id, make]) => ['floor-' + id, make()] as [string, Img]),
  ...characters.map((img, i) => ['player' + i, img] as [string, Img]),
  ['pistol', art(drawn.pistol)],
];
all.sort((a, b) => b[1].h - a[1].h || b[1].w - a[1].w);
const SHEET_W = 1024;
const frames: Record<string, [number, number, number, number]> = {};
let x = 0, y = 0, rowH = 0;
for (const [key, img] of all) {
  if (x + img.w > SHEET_W) { x = 0; y += rowH + 1; rowH = 0; }
  frames[key] = [x, y, img.w, img.h];
  x += img.w + 1;
  rowH = Math.max(rowH, img.h);
}
const sheet = blank(SHEET_W, y + rowH);
for (const [key, img] of all) blit(sheet, img, 0, 0, img.w, img.h, frames[key][0], frames[key][1]);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
save('sprites', sheet);
writeFileSync(`${OUT}/sprites.json`, JSON.stringify(frames));
console.log(`Wrote ${Object.keys(props).length} props, ${Object.keys(floors).length} floors, ${characters.length} characters into a ${SHEET_W}x${sheet.h} sheet.`);

// Drawn pixel art for the objects of the ten newer maps. Each map has its own set:
// no object here is used on another map. Drawn in code with a few shape helpers,
// then outlined like the Kenney tiles (a dark edge outside every shape).
// 16 px per tile; the game draws every sprite at 2x.

export type Img = { w: number; h: number; data: Uint8Array };

function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export class Pen {
  readonly img: Img;
  constructor(readonly w: number, readonly h: number) {
    this.img = { w, h, data: new Uint8Array(w * h * 4) };
  }
  px(x: number, y: number, c: string) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const [r, g, b] = rgb(c);
    this.img.data.set([r, g, b, 255], (y * this.w + x) * 4);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }
  /** Filled rectangle with a 1 px border. */
  box(x: number, y: number, w: number, h: number, fill: string, edge: string) {
    this.rect(x, y, w, h, edge);
    return this.rect(x + 1, y + 1, w - 2, h - 2, fill);
  }
  /** Rectangle with the corners cut off. */
  round(x: number, y: number, w: number, h: number, c: string) {
    this.rect(x + 1, y, w - 2, h, c);
    return this.rect(x, y + 1, w, h - 2, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    return this;
  }
  circle(cx: number, cy: number, r: number, c: string) { return this.ellipse(cx, cy, r, r, c); }
  ring(cx: number, cy: number, r: number, width: number, c: string) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - width) this.px(x, y, c);
      }
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
    return this;
  }
  /** Finish: add a dark outline outside every shape (as the Kenney tiles have). */
  done(outline = true): Img {
    if (!outline) return this.img;
    const { w, h, data } = this.img;
    const src = data.slice();
    const at = (x: number, y: number) => (y * w + x) * 4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (src[at(x, y) + 3]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !src[at(nx, ny) + 3]) continue;
        const i = at(nx, ny);
        data.set([src[i] * 0.42, src[i + 1] * 0.42, src[i + 2] * 0.42, 255], at(x, y));
        break;
      }
    }
    return this.img;
  }
}

const pen = (w = 1, h = 1) => new Pen(w * 16, h * 16);

// Shared colours
const K = {
  black: '#2b2b30', dark: '#45484f', grey: '#9aa0a6', steel: '#b8bec6', steelD: '#7d848c', chrome: '#e1e6ea',
  white: '#f4f4f4', cream: '#f1e6c8', red: '#c8453a', redD: '#8e2b25', redL: '#e0675a', orange: '#e9862f',
  yellow: '#f2c94c', gold: '#e0b341', goldD: '#a8822a', green: '#4caf6a', greenD: '#2e7a45', greenL: '#7fd08a',
  blue: '#3f8fc4', blueD: '#2a5f8a', blueL: '#8fc8ea', teal: '#3aa79e', tealD: '#26736c', pink: '#e98aa8',
  purple: '#8a64c0', purpleD: '#5e4290', brown: '#8a5a33', brownD: '#5e3c22', wood: '#b07a48', woodL: '#d2a06a',
  tan: '#d9b98a', ice: '#cfeaf5', navy: '#2f3d66', skin: '#f0c8a0',
};

/** Book spines: vertical stripes of varied colours and heights. */
function books(p: Pen, x: number, y: number, w: number, h: number, seed: number) {
  const cols = [K.red, K.blue, K.green, K.yellow, K.purple, K.orange, K.teal, K.cream, K.brown];
  for (let i = 0; i < w; i++) {
    const c = cols[(i * 7 + seed * 3 + (i >> 1)) % cols.length];
    const short = (i * 5 + seed) % 4 === 0 ? 1 : 0;
    p.rect(x + i, y + short, 1, h - short, c);
  }
}

export const NEW_ART: Record<string, () => Img> = {
  // ------------------------------------------------------------ Diner
  booth: () => {
    const p = pen(2, 1);
    p.round(1, 1, 30, 5, K.redD).round(1, 5, 30, 9, K.red);
    for (let x = 6; x < 30; x += 6) p.rect(x, 6, 1, 7, K.redD);
    return p.rect(1, 13, 30, 1, K.chrome).done();
  },
  jukebox: () => {
    const p = pen();
    p.round(2, 4, 12, 11, '#a0522d').ellipse(8, 5, 6, 4, '#c0703a').rect(4, 4, 8, 4, K.yellow);
    for (let x = 5; x < 12; x += 2) p.rect(x, 5, 1, 2, [K.red, K.blue, K.green, K.pink][x % 4]);
    p.rect(4, 10, 8, 3, K.chrome);
    for (let x = 5; x < 12; x += 2) p.rect(x, 10, 1, 3, K.steelD);
    return p.rect(2, 9, 12, 1, K.pink).done();
  },
  griddle: () => {
    const p = pen(2, 1);
    p.box(1, 2, 30, 12, K.steel, K.steelD).rect(3, 4, 20, 8, '#3a3a3e');
    for (const x of [7, 12, 17]) p.circle(x, 8, 2.2, K.brown);
    for (const y of [5, 10]) p.circle(27, y, 1.6, K.black);
    return p.done();
  },
  steel_table: () => {
    const p = pen(2, 1);
    p.box(1, 3, 30, 10, K.chrome, K.steel).rect(4, 5, 8, 6, K.woodL).line(6, 8, 10, 8, K.steelD);
    return p.circle(22, 8, 3, K.white).circle(22, 8, 1.6, K.greenL).done();
  },
  freezer_chest: () => {
    const p = pen(2, 1);
    p.box(1, 2, 30, 12, K.white, K.steel).rect(2, 5, 28, 1, K.steel).rect(13, 8, 6, 2, K.steelD);
    for (const [x, y] of [[5, 3], [24, 3], [8, 11], [27, 10]]) p.px(x, y, K.blueL);
    return p.done();
  },
  dumpster: () => {
    const p = pen(2, 1);
    p.box(1, 2, 30, 12, '#3d7a4a', '#2a5a35').rect(16, 2, 1, 12, '#2a5a35');
    for (const x of [4, 20]) p.rect(x, 4, 8, 1, '#5a9a64');
    return p.rect(1, 13, 3, 2, K.black).rect(28, 13, 3, 2, K.black).done();
  },
  diner_table: () => {
    const p = pen();
    return p.circle(8, 8, 6, K.redD).circle(8, 8, 5, K.chrome).rect(6, 6, 4, 3, K.white).rect(7, 6, 2, 1, K.steelD).done();
  },
  swivel_stool: () => pen().circle(8, 8, 5, K.chrome).circle(8, 8, 4, K.red).px(7, 7, K.redL).done(),
  condiments: () => {
    const p = pen();
    p.round(4, 5, 3, 8, K.red).rect(5, 3, 1, 2, K.white).round(9, 5, 3, 8, K.yellow).rect(10, 3, 1, 2, K.red);
    return p.done();
  },
  milkshake: () => {
    const p = pen();
    p.round(5, 6, 6, 8, K.pink).ellipse(8, 6, 3.5, 2, K.white).line(10, 1, 9, 5, K.red);
    return p.circle(7, 4, 1.2, K.redD).done();
  },
  stock_pot: () => {
    const p = pen();
    return p.rect(1, 8, 2, 2, K.steelD).rect(13, 8, 2, 2, K.steelD).circle(8, 9, 6, K.steel).circle(8, 9, 4.5, '#a8683a').px(7, 8, K.orange).done();
  },
  fryer: () => {
    const p = pen();
    p.box(2, 2, 12, 12, K.steel, K.steelD).rect(3, 5, 4, 7, '#d9a441').rect(9, 5, 4, 7, '#d9a441');
    return p.rect(4, 2, 1, 3, K.black).rect(10, 2, 1, 3, K.black).done();
  },
  ice_block: () => {
    const p = pen();
    return p.rect(3, 5, 10, 8, K.ice).rect(3, 3, 10, 2, K.white).line(5, 7, 7, 9, K.white).line(9, 6, 11, 8, '#e6f6fc').done();
  },

  // ------------------------------------------------------------ Campsite
  tent: () => {
    const p = pen(2, 2);
    p.round(4, 4, 24, 24, K.orange).rect(15, 4, 2, 24, '#b5611d');
    for (let i = 0; i < 6; i++) p.rect(15 - i, 22 + i, 2 + i * 2, 1, '#7a3f12');
    for (const [x, y] of [[2, 2], [29, 2], [2, 29], [29, 29]]) p.px(x, y, K.steelD);
    return p.done();
  },
  campfire: () => {
    const p = pen();
    for (let a = 0; a < 8; a++) p.circle(8 + Math.cos(a * 0.785) * 5.5, 8 + Math.sin(a * 0.785) * 5.5, 1.5, K.grey);
    p.line(4, 5, 12, 11, K.brown).line(4, 11, 12, 5, K.brown);
    return p.circle(8, 8, 3, K.orange).circle(8, 7.5, 1.8, K.yellow).done();
  },
  canoe: () => {
    const p = pen(3, 1);
    for (let x = 2; x < 46; x++) {
      const t = (x - 24) / 22, half = Math.max(1, 6 * Math.sqrt(1 - t * t));
      p.rect(x, 8 - half, 1, half * 2, K.red);
      if (half > 3) p.rect(x, 8 - half + 1.5, 1, half * 2 - 3, '#d98a5a');
    }
    for (const x of [14, 24, 34]) p.rect(x, 4, 2, 8, K.woodL);
    return p.done();
  },
  picnic_table: () => {
    const p = pen(2, 1);
    p.rect(2, 1, 28, 3, K.wood).rect(2, 5, 28, 6, K.woodL).rect(2, 12, 28, 3, K.wood);
    for (let x = 2; x < 30; x += 7) p.rect(x, 5, 1, 6, K.wood);
    return p.done();
  },
  log: () => {
    const p = pen(2, 1);
    p.rect(2, 4, 26, 8, K.brown);
    for (let x = 5; x < 26; x += 5) p.rect(x, 5 + (x % 3), 3, 1, K.brownD);
    return p.ellipse(28, 8, 2.5, 4, K.tan).px(28, 8, K.wood).done();
  },
  stump: () => pen().circle(8, 8, 6, K.brown).circle(8, 8, 4.5, K.tan).ring(8, 8, 3, 1, K.wood).px(8, 8, K.wood).done(),
  lantern: () => {
    const p = pen();
    p.ring(8, 4, 3, 1, K.dark).rect(5, 6, 6, 2, K.dark).rect(5, 8, 6, 5, K.yellow).rect(6, 9, 4, 3, '#fff3b0');
    return p.rect(4, 13, 8, 2, K.dark).done();
  },
  cooler: () => {
    const p = pen();
    return p.rect(2, 4, 12, 10, K.blue).rect(2, 4, 12, 3, K.white).rect(6, 2, 4, 2, K.white).rect(3, 9, 2, 2, K.blueD).done();
  },
  sleeping_bag: () => {
    const p = pen();
    p.round(4, 1, 8, 14, K.greenD).round(5, 1, 6, 4, K.greenL).rect(5, 6, 6, 8, K.green).rect(10, 6, 1, 8, K.yellow);
    return p.done();
  },
  tackle_box: () => {
    const p = pen();
    return p.rect(3, 6, 10, 7, K.tealD).rect(3, 6, 10, 2, K.teal).rect(6, 4, 4, 2, K.dark).rect(7, 9, 2, 2, K.gold).done();
  },
  firewood: () => {
    const p = pen();
    for (const [x, y] of [[5, 11], [11, 11], [8, 6]]) p.circle(x, y, 3, K.brown).circle(x, y, 1.6, K.tan);
    return p.done();
  },
  life_ring: () => {
    const p = pen();
    p.ring(8, 8, 6.5, 3, K.white);
    for (const [x, y] of [[8, 2], [8, 13], [2, 8], [13, 8]]) p.rect(x - 1, y - 1, 2.5, 2.5, K.red);
    return p.done();
  },

  // ------------------------------------------------------------ Garage
  tool_chest: () => {
    const p = pen();
    p.box(2, 2, 12, 12, K.red, K.redD);
    for (const y of [5, 8, 11]) p.rect(3, y, 10, 1, K.redD).rect(6, y - 2, 4, 1, K.chrome);
    return p.done();
  },
  tire_rack: () => {
    const p = pen(2, 1);
    p.rect(1, 1, 30, 1, K.steelD).rect(1, 14, 30, 1, K.steelD);
    for (const x of [6, 16, 26]) p.circle(x, 8, 5, K.black).circle(x, 8, 2.2, K.grey);
    return p.done();
  },
  waiting_bench: () => {
    const p = pen(2, 1);
    p.rect(1, 12, 30, 2, K.steelD);
    for (const x of [2, 12, 22]) p.round(x, 2, 8, 10, K.blue).rect(x + 1, 2, 6, 3, K.blueD);
    return p.done();
  },
  oil_can: () => {
    const p = pen();
    return p.rect(5, 4, 6, 10, '#2d5aa0').rect(5, 7, 6, 3, K.yellow).rect(9, 2, 2, 2, K.yellow).done();
  },
  gas_can: () => {
    const p = pen();
    p.round(3, 4, 10, 10, K.red).line(5, 6, 11, 12, K.redD).line(5, 12, 11, 6, K.redD);
    return p.rect(10, 2, 2, 2, K.yellow).rect(4, 3, 4, 1, K.redD).done();
  },
  car_jack: () => {
    const p = pen();
    return p.rect(2, 7, 9, 5, K.yellow).rect(3, 9, 7, 1, K.goldD).line(10, 9, 14, 4, K.dark).rect(4, 12, 2, 1, K.dark).done();
  },
  rim: () => {
    const p = pen();
    p.circle(8, 8, 6, K.dark).circle(8, 8, 4.5, K.chrome);
    for (let a = 0; a < 5; a++) p.line(8, 8, 8 + Math.cos(a * 1.257) * 4, 8 + Math.sin(a * 1.257) * 4, K.steelD);
    return p.circle(8, 8, 1.3, K.steelD).done();
  },
  paint_can: () => pen().circle(8, 8, 5.5, K.steel).circle(8, 8, 4, K.blue).px(10, 6, K.blueL).rect(12, 9, 1, 3, K.blue).done(),
  compressor: () => {
    const p = pen();
    p.round(2, 5, 12, 7, K.red).circle(6, 8, 2, K.white).px(6, 8, K.black);
    return p.rect(10, 3, 3, 2, K.dark).circle(3, 13, 1.3, K.black).circle(13, 13, 1.3, K.black).done();
  },
  battery: () => {
    const p = pen();
    return p.rect(3, 5, 10, 8, K.black).rect(4, 3, 2, 2, K.red).rect(10, 3, 2, 2, K.dark).rect(5, 8, 6, 2, K.yellow).done();
  },
  water_cooler: () => {
    const p = pen();
    return p.rect(4, 8, 8, 7, K.white).rect(6, 10, 4, 1, K.blueD).circle(8, 6, 4, K.blueL).circle(7, 5, 1.2, '#c8e8f8').done();
  },

  // ------------------------------------------------------------ Office
  office_desk: () => {
    const p = pen(2, 1);
    p.box(1, 3, 30, 11, '#c9b38a', '#9c8660').rect(11, 3, 10, 3, K.black).rect(12, 4, 8, 1, K.blueL);
    return p.rect(12, 8, 8, 2, K.grey).rect(22, 8, 2, 2, K.dark).rect(4, 6, 5, 6, K.white).rect(5, 7, 3, 1, K.grey).done();
  },
  conference_table: () => {
    const p = pen(3, 2);
    p.round(3, 5, 42, 22, '#5a3b24').round(4, 6, 40, 20, '#6e4a2e');
    for (const x of [10, 22, 34]) p.rect(x, 8, 5, 3, K.dark).rect(x, 21, 5, 3, K.dark);
    return p.circle(24, 16, 2, K.greenL).done();
  },
  whiteboard: () => {
    const p = pen(2, 1);
    p.box(1, 2, 30, 10, K.white, K.grey).line(4, 5, 12, 5, K.blue).line(4, 8, 9, 8, K.red).line(15, 4, 20, 9, K.green);
    return p.rect(3, 12, 26, 2, K.steel).done();
  },
  server_rack: () => {
    const p = pen();
    p.box(2, 1, 12, 14, K.black, '#1b1b1f');
    for (let y = 3; y < 14; y += 2) p.rect(3, y, 10, 1, K.dark).px(4, y, y % 4 ? K.greenL : K.blueL).px(6, y, K.greenL);
    return p.done();
  },
  exec_desk: () => {
    const p = pen(2, 1);
    p.box(1, 3, 30, 11, '#4a2e1c', K.gold).rect(4, 5, 2, 4, K.gold).rect(3, 4, 4, 2, K.greenD);
    return p.rect(12, 10, 8, 2, K.gold).rect(20, 5, 6, 4, K.white).done();
  },
  safe: () => {
    const p = pen();
    return p.box(2, 2, 12, 12, '#555a60', '#3a3d42').circle(8, 8, 3, K.chrome).px(8, 6, K.black).rect(12, 7, 1, 3, K.chrome).done();
  },
  office_chair: () => {
    const p = pen();
    for (let a = 0; a < 5; a++) p.line(8, 9, 8 + Math.cos(a * 1.257 + 0.3) * 6, 9 + Math.sin(a * 1.257 + 0.3) * 6, K.dark);
    return p.circle(8, 9, 4.5, K.black).round(4, 2, 8, 3, K.dark).done();
  },
  printer: () => {
    const p = pen();
    return p.rect(2, 6, 12, 8, '#d8dce0').rect(4, 3, 8, 3, K.white).rect(4, 9, 8, 1, K.dark).px(12, 7, K.greenL).done();
  },
  coffee_maker: () => {
    const p = pen();
    return p.rect(4, 2, 8, 12, K.black).rect(5, 8, 6, 5, '#9a6a4a').rect(5, 8, 6, 2, '#c8b8a8').px(10, 4, K.redL).done();
  },
  filing_cabinet: () => {
    const p = pen();
    p.box(3, 1, 10, 14, '#8d939a', '#6a7076');
    for (const y of [4, 8, 12]) p.rect(4, y + 1, 8, 1, '#6a7076').rect(7, y - 1, 2, 1, K.chrome);
    return p.done();
  },
  shredder: () => {
    const p = pen();
    p.rect(3, 4, 10, 10, '#3a3d42').rect(4, 4, 8, 2, K.dark).rect(5, 5, 6, 1, K.black);
    for (const x of [5, 7, 9]) p.rect(x, 8, 1, 5, K.white);
    return p.done();
  },
  paper_stack: () => {
    const p = pen();
    return p.rect(3, 6, 9, 7, K.white).rect(4, 4, 9, 7, '#ececec').rect(5, 5, 6, 1, K.grey).rect(5, 7, 5, 1, K.grey).done();
  },
  cactus: () => {
    const p = pen();
    p.round(5, 11, 6, 4, '#c46a3a').rect(7, 3, 3, 9, K.greenD).rect(4, 6, 2, 4, K.greenD).rect(5, 8, 2, 1, K.greenD);
    return p.rect(11, 5, 2, 4, K.greenD).rect(10, 7, 1, 1, K.greenD).done();
  },
  microwave: () => {
    const p = pen();
    return p.rect(1, 4, 14, 9, '#d8dce0').rect(2, 5, 9, 7, K.black).rect(3, 6, 5, 4, '#3a3a2a').rect(12, 6, 2, 1, K.greenL).rect(12, 8, 2, 3, K.grey).done();
  },
  lounge_couch: () => {
    const p = pen(2, 1);
    p.round(1, 2, 30, 12, '#c86a3a').rect(2, 2, 28, 3, '#a85428').rect(1, 4, 3, 10, '#a85428').rect(28, 4, 3, 10, '#a85428');
    return p.rect(16, 6, 1, 7, '#a85428').done();
  },
  ups: () => {
    const p = pen();
    p.rect(4, 3, 8, 11, '#26282c').px(6, 5, K.greenL);
    for (let y = 8; y < 13; y += 2) p.rect(5, y, 6, 1, K.dark);
    return p.done();
  },

  // ------------------------------------------------------------ Gym
  treadmill: () => {
    const p = pen(1, 2);
    p.rect(2, 6, 12, 24, K.grey).rect(4, 7, 8, 22, K.black);
    for (let y = 9; y < 29; y += 4) p.rect(4, y, 8, 1, K.dark);
    return p.rect(2, 1, 12, 5, K.dark).rect(4, 2, 8, 2, K.blueL).done();
  },
  exercise_bike: () => {
    const p = pen();
    return p.rect(7, 2, 2, 12, K.grey).rect(3, 2, 10, 2, K.dark).round(5, 9, 6, 4, K.black).ellipse(8, 14, 3, 1.5, K.red).done();
  },
  bench_press: () => {
    const p = pen(2, 1);
    p.rect(8, 6, 18, 6, K.redD).round(9, 6, 16, 6, K.red).rect(2, 3, 28, 1, K.chrome);
    return p.rect(3, 1, 3, 5, K.black).rect(26, 1, 3, 5, K.black).rect(10, 12, 2, 3, K.dark).rect(22, 12, 2, 3, K.dark).done();
  },
  punching_bag: () => pen().circle(8, 8, 6, K.red).ring(8, 8, 4, 1, K.redD).circle(8, 8, 1.5, K.steelD).done(),
  lounger: () => {
    const p = pen(1, 2);
    p.rect(2, 1, 12, 30, K.white);
    for (let y = 2; y < 30; y += 4) p.rect(3, y, 10, 2, K.blue);
    return p.rect(3, 1, 10, 6, K.blueL).done();
  },
  shower: () => {
    const p = pen();
    p.box(1, 1, 14, 14, '#cfe6ee', '#9cc2cf');
    for (let i = 3; i < 13; i += 3) p.rect(i, 2, 1, 12, '#b8d8e2');
    return p.circle(8, 9, 1.5, K.steelD).rect(6, 2, 4, 2, K.chrome).done();
  },
  dumbbell: () => {
    const p = pen();
    return p.rect(5, 7, 6, 2, K.chrome).rect(2, 5, 3, 6, K.black).rect(11, 5, 3, 6, K.black).done();
  },
  kettlebell: () => pen().ring(8, 5, 3.5, 1.5, K.dark).circle(8, 10, 4.5, K.black).px(6, 9, K.grey).done(),
  weight_plate: () => pen().ring(8, 8, 6, 3.5, K.black).ring(8, 8, 4, 0.8, K.dark).done(),
  yoga_ball: () => pen().circle(8, 8, 6, K.purple).circle(6, 6, 2, '#b394e0').done(),
  towel_stack: () => {
    const p = pen();
    for (const [y, c] of [[10, K.white], [7, K.blueL], [4, K.white]] as [number, string][]) p.round(3, y, 10, 4, c).rect(3, y + 3, 10, 1, K.grey);
    return p.done();
  },
  medicine_ball: () => pen().circle(8, 8, 5.5, '#7a3b2e').line(3, 8, 13, 8, K.black).line(8, 3, 8, 13, K.black).done(),
  gym_bag: () => {
    const p = pen();
    return p.round(2, 6, 12, 7, K.navy).rect(2, 8, 12, 1, K.redL).line(5, 6, 7, 3, K.dark).line(11, 6, 9, 3, K.dark).line(7, 3, 9, 3, K.dark).done();
  },
  pool_float: () => {
    const p = pen();
    p.ring(8, 8, 6.5, 3.5, K.pink);
    for (const [x, y] of [[4, 6], [11, 5], [12, 10], [5, 11], [8, 3]]) p.px(x, y, [K.yellow, K.blueL, K.white][(x + y) % 3]);
    return p.done();
  },

  // ------------------------------------------------------------ Library
  tall_shelf: () => {
    const p = pen(3, 1);
    p.rect(1, 1, 46, 14, '#3e2616');
    books(p, 2, 2, 44, 5, 1);
    books(p, 2, 8, 44, 6, 4);
    return p.rect(1, 7, 46, 1, '#5a3a22').done();
  },
  carrel: () => {
    const p = pen();
    p.rect(1, 2, 2, 12, '#3e2616').rect(13, 2, 2, 12, '#3e2616').rect(1, 2, 14, 2, '#3e2616').rect(3, 4, 10, 9, K.woodL);
    return p.rect(4, 5, 3, 2, K.greenD).rect(8, 8, 4, 3, K.white).done();
  },
  reading_table: () => {
    const p = pen(2, 2);
    p.circle(16, 16, 13, '#6e4a2e').circle(16, 16, 11.5, '#80573a');
    p.rect(9, 10, 6, 4, K.red).rect(18, 19, 5, 4, K.blue).rect(17, 9, 5, 3, K.cream);
    return p.done();
  },
  front_desk: () => {
    const p = pen(3, 1);
    p.round(1, 3, 46, 11, '#5a3a22').rect(2, 4, 44, 3, '#e8e4dc').rect(20, 7, 8, 5, K.black).rect(21, 8, 6, 2, K.blueL);
    return p.rect(8, 8, 4, 3, K.red).rect(34, 8, 6, 3, K.cream).done();
  },
  map_cabinet: () => {
    const p = pen(2, 1);
    p.box(1, 2, 30, 12, '#6e4a2e', '#4a2e1c');
    for (let y = 4; y < 14; y += 2) p.rect(2, y, 28, 1, '#4a2e1c').rect(14, y - 1, 4, 1, K.gold);
    return p.done();
  },
  book_cart: () => {
    const p = pen();
    p.rect(2, 3, 12, 10, K.steel);
    books(p, 3, 4, 10, 4, 2);
    books(p, 3, 9, 10, 3, 6);
    return p.circle(3, 14, 1.2, K.black).circle(13, 14, 1.2, K.black).done();
  },
  armchair: () => {
    const p = pen();
    return p.round(2, 2, 12, 12, '#2e6a4a').rect(3, 2, 10, 3, '#245a3c').rect(5, 6, 6, 7, '#3e8a60').done();
  },
  reading_lamp: () => {
    const p = pen();
    return p.circle(8, 12, 3, K.gold).rect(7, 6, 2, 6, K.goldD).round(3, 3, 10, 4, K.greenD).rect(4, 4, 8, 1, K.greenL).done();
  },
  bean_bag: () => pen().ellipse(8, 9, 6.5, 5.5, K.orange).ellipse(8, 8, 3.5, 2.5, '#f2a45e').done(),
  toy_blocks: () => {
    const p = pen();
    for (const [x, y, c] of [[3, 9, K.red], [9, 9, K.blue], [6, 4, K.yellow]] as [number, number, string][]) p.rect(x, y, 5, 5, c).px(x + 2, y + 2, K.white);
    return p.done();
  },
  rocking_horse: () => {
    const p = pen();
    p.rect(4, 7, 8, 4, K.wood).rect(10, 3, 3, 5, K.wood).px(12, 4, K.black).rect(9, 3, 1, 4, K.brownD);
    p.line(5, 11, 4, 13, K.wood).line(11, 11, 12, 13, K.wood);
    return p.line(2, 14, 14, 14, K.red).px(1, 13, K.red).px(15, 13, K.red).done();
  },
  archive_box: () => {
    const p = pen();
    return p.rect(2, 4, 12, 10, '#d8c49a').rect(2, 4, 12, 2, '#c4ae80').rect(5, 8, 6, 3, K.white).rect(6, 12, 4, 1, '#8a7650').done();
  },
  card_catalog: () => {
    const p = pen();
    p.box(2, 1, 12, 14, '#80573a', '#5a3a22');
    for (let y = 3; y < 14; y += 3) for (let x = 4; x < 13; x += 4) p.rect(x, y, 2, 1, K.gold);
    return p.done();
  },

  // ------------------------------------------------------------ Apartments
  washer: () => {
    const p = pen();
    return p.box(2, 1, 12, 14, K.white, K.grey).rect(3, 2, 10, 2, '#dfe3e6').circle(8, 9, 4, K.steelD).circle(8, 9, 3, K.blueL).px(11, 3, K.greenL).done();
  },
  dryer: () => {
    const p = pen();
    return p.box(2, 1, 12, 14, '#ece8e0', K.grey).rect(3, 2, 10, 2, '#d8d2c4').circle(8, 9, 4, K.steelD).circle(8, 9, 3, K.dark).circle(11, 3, 1, K.red).done();
  },
  arcade: () => {
    const p = pen();
    p.box(2, 1, 12, 14, K.purple, K.purpleD).rect(4, 3, 8, 5, K.black).rect(5, 4, 3, 2, K.greenL).px(10, 5, K.pink);
    return p.circle(6, 11, 1.4, K.red).px(10, 11, K.yellow).px(12, 11, K.blueL).done();
  },
  big_tv: () => {
    const p = pen(2, 1);
    p.rect(2, 3, 28, 8, K.black).rect(3, 4, 26, 6, '#3a5a8a').rect(4, 5, 8, 2, '#5a8ac0');
    return p.rect(8, 12, 16, 3, K.wood).done();
  },
  crib: () => {
    const p = pen(2, 1);
    p.box(1, 1, 30, 14, K.white, K.cream).rect(3, 3, 26, 10, K.blueL).rect(4, 4, 7, 4, K.white);
    for (let x = 3; x < 30; x += 3) p.px(x, 1, K.grey).px(x, 14, K.grey);
    return p.done();
  },
  deck_chair: () => {
    const p = pen(1, 2);
    p.rect(3, 1, 10, 30, K.woodL);
    for (let y = 3; y < 30; y += 3) p.rect(3, y, 10, 1, K.wood);
    return p.done();
  },
  mailboxes: () => {
    const p = pen(2, 1);
    p.box(1, 1, 30, 14, K.goldD, K.brownD);
    for (let y = 2; y < 14; y += 4) for (let x = 2; x < 30; x += 4) p.rect(x, y, 3, 3, K.gold).px(x + 2, y + 1, K.brownD);
    return p.done();
  },
  sculpture: () => {
    const p = pen();
    p.rect(2, 2, 12, 12, K.white);
    return p.ring(8, 8, 4.5, 1.5, K.orange).circle(8, 8, 1.5, K.teal).done();
  },
  detergent: () => {
    const p = pen();
    return p.round(4, 4, 8, 10, K.orange).rect(5, 2, 3, 2, K.blue).ring(10, 6, 2, 1, '#c86a1a').rect(5, 8, 6, 3, K.white).done();
  },
  easel: () => {
    const p = pen();
    p.line(4, 14, 7, 1, K.wood).line(12, 14, 9, 1, K.wood).rect(3, 3, 10, 8, K.white);
    return p.px(5, 5, K.red).px(8, 6, K.blue).rect(9, 8, 2, 1, K.yellow).px(6, 9, K.green).done();
  },
  gaming_chair: () => {
    const p = pen();
    return p.round(3, 2, 10, 12, K.black).rect(7, 2, 2, 12, K.red).round(5, 7, 6, 6, K.dark).done();
  },
  stroller: () => {
    const p = pen();
    return p.round(3, 3, 10, 9, K.navy).rect(4, 3, 8, 4, '#4a5a8a').circle(4, 13, 1.6, K.black).circle(12, 13, 1.6, K.black).done();
  },
  high_chair: () => {
    const p = pen();
    return p.rect(3, 2, 10, 4, K.white).round(4, 5, 8, 8, K.cream).rect(5, 7, 6, 4, K.pink).done();
  },
  teddy: () => {
    const p = pen();
    p.circle(5, 4, 1.8, K.brown).circle(11, 4, 1.8, K.brown).circle(8, 6, 3.5, K.wood).ellipse(8, 11, 4, 3.5, K.wood);
    return p.px(7, 5, K.black).px(9, 5, K.black).px(8, 7, K.brownD).done();
  },
  watering_can: () => {
    const p = pen();
    return p.round(3, 6, 8, 8, K.green).line(11, 9, 14, 5, K.greenD).ring(7, 6, 3, 1, K.greenD).done();
  },
  sunflower: () => {
    const p = pen();
    p.round(5, 11, 6, 4, '#c46a3a').rect(7, 7, 2, 4, K.greenD);
    return p.circle(8, 5, 4, K.yellow).circle(8, 5, 1.8, K.brownD).done();
  },

  // ------------------------------------------------------------ Hospital
  hospital_bed: () => {
    const p = pen(1, 2);
    p.box(1, 1, 14, 30, K.white, K.steel).rect(3, 3, 10, 5, K.white).rect(2, 9, 12, 20, K.blueL).rect(2, 9, 12, 2, '#a8d8f0');
    return p.rect(1, 12, 1, 12, K.steelD).rect(14, 12, 1, 12, K.steelD).done();
  },
  operating_table: () => {
    const p = pen(1, 2);
    return p.rect(5, 1, 6, 30, K.dark).rect(4, 4, 8, 22, '#5aa07a').rect(5, 2, 6, 3, K.white).done();
  },
  surgical_lamp: () => {
    const p = pen();
    p.circle(8, 8, 6.5, K.chrome);
    for (let a = 0; a < 6; a++) p.circle(8 + Math.cos(a * 1.047) * 3.6, 8 + Math.sin(a * 1.047) * 3.6, 1.3, '#fff3b0');
    return p.circle(8, 8, 1.3, K.yellow).done();
  },
  xray_machine: () => {
    const p = pen(2, 2);
    p.rect(3, 18, 26, 11, '#d8dce0').rect(5, 20, 22, 7, '#2a3a4a').rect(7, 21, 18, 5, '#5a7a9a');
    return p.rect(14, 4, 4, 14, K.steelD).round(8, 2, 16, 7, K.white).rect(10, 4, 12, 3, K.grey).done();
  },
  medicine_cabinet: () => {
    const p = pen(2, 1);
    p.box(1, 1, 30, 14, K.white, K.grey).rect(3, 7, 26, 1, K.grey).rect(14, 3, 4, 2, K.red).rect(15, 2, 2, 4, K.red);
    for (const x of [4, 8, 20, 24]) p.rect(x, 3, 2, 3, [K.orange, K.blueL, K.greenL, K.pink][x % 4]);
    for (const x of [5, 10, 15, 20, 25]) p.rect(x, 9, 3, 4, [K.white, K.orange, K.blueL][x % 3]);
    return p.done();
  },
  waiting_chairs: () => {
    const p = pen(3, 1);
    p.rect(1, 12, 46, 2, K.steelD);
    for (const x of [2, 18, 34]) p.round(x, 2, 12, 10, K.teal).rect(x + 1, 2, 10, 3, K.tealD);
    return p.done();
  },
  lab_bench: () => {
    const p = pen(2, 1);
    p.box(1, 3, 30, 11, K.black, '#1b1b1f');
    for (const [x, c] of [[5, K.greenL], [10, K.blueL], [15, K.pink], [22, K.yellow]] as [number, string][]) p.rect(x, 5, 3, 6, c).rect(x, 5, 3, 1, K.white);
    return p.done();
  },
  iv_stand: () => {
    const p = pen();
    p.line(4, 15, 8, 12, K.steelD).line(12, 15, 8, 12, K.steelD).rect(8, 3, 1, 10, K.steel);
    return p.round(5, 2, 7, 6, '#bfe4f4').rect(7, 3, 3, 2, K.white).done();
  },
  heart_monitor: () => {
    const p = pen();
    p.rect(2, 3, 12, 9, K.dark).rect(3, 4, 10, 6, K.black);
    p.line(3, 7, 6, 7, K.greenL).line(6, 7, 7, 4, K.greenL).line(7, 4, 8, 9, K.greenL).line(8, 9, 9, 7, K.greenL).line(9, 7, 12, 7, K.greenL);
    return p.rect(6, 12, 4, 3, K.grey).done();
  },
  wheelchair: () => {
    const p = pen();
    return p.rect(1, 3, 3, 11, K.black).rect(12, 3, 3, 11, K.black).round(4, 4, 8, 9, K.blue).rect(4, 4, 8, 2, K.blueD).done();
  },
  pill_bottles: () => {
    const p = pen();
    for (const x of [3, 7, 11]) p.rect(x, 6, 3, 7, K.orange).rect(x, 4, 3, 2, K.white);
    return p.done();
  },
  sharps_bin: () => {
    const p = pen();
    return p.rect(3, 5, 10, 9, K.red).rect(3, 3, 10, 3, K.yellow).rect(6, 4, 4, 1, K.dark).done();
  },
  microscope: () => {
    const p = pen();
    return p.rect(4, 12, 8, 3, K.white).rect(9, 4, 2, 8, K.dark).rect(5, 9, 6, 1, K.grey).rect(7, 2, 3, 3, K.white).done();
  },
  oxygen_tank: () => pen().circle(8, 9, 5, K.greenD).circle(8, 9, 3.5, K.green).rect(7, 2, 2, 4, K.chrome).done(),
  first_aid: () => {
    const p = pen();
    return p.rect(3, 4, 10, 9, K.white).rect(7, 5, 2, 7, K.red).rect(5, 7, 6, 2, K.red).rect(6, 3, 4, 1, K.grey).done();
  },

  // ------------------------------------------------------------ Hotel
  reception_desk: () => {
    const p = pen(3, 1);
    p.rect(1, 3, 46, 11, '#4a2e1c').rect(1, 3, 46, 4, '#ece6da').rect(1, 7, 46, 1, K.gold);
    return p.circle(10, 5, 1.6, K.gold).rect(30, 8, 8, 5, K.black).rect(31, 9, 6, 2, K.blueL).done();
  },
  grand_piano: () => {
    const p = pen(2, 2);
    p.rect(3, 2, 26, 6, K.black);
    for (let x = 4; x < 28; x += 2) p.rect(x, 3, 1, 4, K.white);
    p.rect(3, 8, 26, 10, '#1b1b1f');
    for (let y = 18; y < 30; y++) p.rect(3, y, Math.max(6, 26 - (y - 18) * 1.6), 1, '#1b1b1f');
    return p.line(6, 10, 22, 24, K.dark).done();
  },
  banquet_table: () => {
    const p = pen(2, 2);
    p.circle(16, 16, 13, K.white).ring(16, 16, 13, 1, '#d8d8d8');
    for (let a = 0; a < 6; a++) p.circle(16 + Math.cos(a * 1.047) * 9, 16 + Math.sin(a * 1.047) * 9, 2, '#e8e8e8').px(16 + Math.cos(a * 1.047) * 9, 16 + Math.sin(a * 1.047) * 9, K.gold);
    return p.circle(16, 16, 3, K.pink).circle(16, 16, 1.5, K.greenL).done();
  },
  king_bed: () => {
    const p = pen(2, 2);
    p.rect(1, 1, 30, 4, K.goldD).rect(2, 5, 28, 25, K.purpleD).rect(3, 6, 26, 7, K.white);
    p.rect(4, 7, 11, 5, '#f8f0ff').rect(17, 7, 11, 5, '#f8f0ff').rect(2, 14, 28, 16, K.purple);
    return p.rect(2, 16, 28, 1, K.gold).done();
  },
  hot_tub: () => {
    const p = pen(2, 2);
    p.round(1, 1, 30, 30, K.wood).round(4, 4, 24, 24, '#4ab8d8');
    for (const [x, y] of [[9, 10], [20, 8], [14, 18], [22, 22], [8, 22]]) p.circle(x, y, 1.4, '#bfeaf6');
    return p.done();
  },
  massage_table: () => {
    const p = pen(1, 2);
    p.round(2, 1, 12, 30, '#e8d8c0').circle(8, 4, 2, '#b8a890').rect(3, 20, 10, 4, K.white);
    return p.done();
  },
  card_table: () => {
    const p = pen(2, 1);
    p.round(1, 1, 30, 14, '#5a3a22').round(3, 3, 26, 10, '#2e7a45');
    for (const x of [8, 12, 16]) p.rect(x, 5, 3, 4, K.white).px(x + 1, 6, K.red);
    return p.circle(23, 9, 1.6, K.red).circle(25, 7, 1.6, K.blue).done();
  },
  roulette: () => {
    const p = pen(2, 1);
    p.round(1, 1, 30, 14, '#2e7a45').circle(8, 8, 6, '#5a3a22').ring(8, 8, 5, 2, K.red).ring(8, 8, 5, 1, K.black).circle(8, 8, 2, K.gold);
    for (let x = 16; x < 30; x += 3) for (let y = 3; y < 13; y += 3) p.rect(x, y, 2, 2, (x + y) % 2 ? K.red : K.black);
    return p.done();
  },
  luggage_cart: () => {
    const p = pen();
    p.rect(2, 13, 12, 2, K.gold).rect(2, 2, 1, 12, K.gold).rect(13, 2, 1, 12, K.gold).rect(2, 2, 12, 1, K.gold);
    return p.rect(4, 5, 8, 4, K.red).rect(5, 9, 6, 4, K.navy).done();
  },
  suitcase: () => {
    const p = pen();
    return p.round(2, 5, 12, 9, '#4a6aa8').rect(6, 3, 4, 2, K.dark).rect(2, 9, 12, 1, '#3a5a90').done();
  },
  champagne_bucket: () => {
    const p = pen();
    return p.rect(7, 1, 2, 6, K.greenD).circle(8, 10, 5, K.chrome).circle(8, 10, 3.5, K.ice).circle(8, 9, 1.6, K.greenD).done();
  },
  banquet_chair: () => {
    const p = pen();
    return p.rect(4, 2, 8, 3, K.gold).round(4, 5, 8, 8, K.red).rect(4, 13, 1, 2, K.gold).rect(11, 13, 1, 2, K.gold).done();
  },
  slot_machine: () => {
    const p = pen();
    p.box(2, 1, 12, 14, K.red, K.redD).rect(4, 4, 8, 4, K.white);
    for (const [x, c] of [[5, K.purple], [7, K.yellow], [9, K.green]] as [number, string][]) p.rect(x, 5, 1, 2, c);
    return p.rect(13, 3, 1, 5, K.chrome).circle(13.5, 3, 1.2, K.red).rect(5, 10, 6, 2, K.gold).done();
  },
  chips: () => {
    const p = pen();
    for (const [x, y, c] of [[5, 6, K.red], [11, 7, K.blue], [7, 11, K.black]] as [number, number, string][]) p.circle(x, y, 2.6, c).ring(x, y, 2.6, 0.8, K.white);
    return p.done();
  },
  postcard_rack: () => {
    const p = pen();
    p.circle(8, 8, 6, K.steel);
    for (let a = 0; a < 6; a++) p.rect(8 + Math.cos(a * 1.047) * 3.8 - 1.5, 8 + Math.sin(a * 1.047) * 3.8 - 1.5, 3, 3, [K.blueL, K.yellow, K.pink, K.greenL, K.orange, K.white][a]);
    return p.circle(8, 8, 1, K.dark).done();
  },
  bouquet: () => {
    const p = pen();
    p.round(5, 9, 6, 6, K.blueL);
    for (const [x, y, c] of [[5, 5, K.red], [8, 3, K.yellow], [11, 5, K.pink], [8, 7, K.purple], [4, 8, K.greenL], [12, 8, K.greenL]] as [number, number, string][]) p.circle(x, y, 1.8, c);
    return p.done();
  },

  // ------------------------------------------------------------ Harbor
  container: () => {
    const p = pen(4, 2);
    p.rect(1, 2, 62, 28, '#2f6ea8');
    for (let x = 3; x < 62; x += 3) p.rect(x, 3, 1, 26, '#245888');
    return p.rect(1, 2, 62, 2, '#3f84c4').rect(1, 28, 62, 2, '#1f4a72').rect(56, 10, 4, 12, '#1f4a72').done();
  },
  container_red: () => {
    const p = pen(4, 2);
    p.rect(1, 2, 62, 28, '#b8452e');
    for (let x = 3; x < 62; x += 3) p.rect(x, 3, 1, 26, '#963622');
    return p.rect(1, 2, 62, 2, '#d0583e').rect(1, 28, 62, 2, '#7a2c1c').rect(4, 10, 4, 12, '#7a2c1c').done();
  },
  boat: () => {
    const p = pen(3, 2);
    for (let x = 2; x < 46; x++) {
      const bow = x > 34 ? (x - 34) / 12 : 0, half = 12 * Math.sqrt(Math.max(0, 1 - bow * bow));
      if (half < 1) continue;
      p.rect(x, 16 - half, 1, half * 2, K.white);
      p.rect(x, 16 - half, 1, 1.5, K.blue).rect(x, 16 + half - 1.5, 1, 1.5, K.blue);
      if (half > 3) p.rect(x, 16 - half + 2, 1, half * 2 - 4, '#c49a6c');
    }
    return p.round(10, 9, 14, 14, K.white).rect(12, 11, 10, 3, K.blueL).done();
  },
  ship_wheel: () => {
    const p = pen();
    p.ring(8, 8, 5.5, 1.8, K.wood);
    for (let a = 0; a < 8; a++) p.line(8 + Math.cos(a * 0.785) * 2, 8 + Math.sin(a * 0.785) * 2, 8 + Math.cos(a * 0.785) * 7, 8 + Math.sin(a * 0.785) * 7, K.brown);
    return p.circle(8, 8, 2, K.gold).done();
  },
  fish_stall: () => {
    const p = pen(2, 1);
    p.box(1, 2, 30, 12, K.ice, K.wood);
    for (const [x, y] of [[5, 5], [12, 8], [19, 5], [25, 9]]) p.ellipse(x, y, 3, 1.4, K.steel).px(x + 3, y, K.steelD).px(x - 2, y, K.black);
    return p.done();
  },
  propeller: () => {
    const p = pen();
    for (let a = 0; a < 3; a++) p.ellipse(8 + Math.cos(a * 2.094) * 3.5, 8 + Math.sin(a * 2.094) * 3.5, 3, 3, '#c08a3e');
    return p.circle(8, 8, 2, '#8a5a1e').done();
  },
  nav_desk: () => {
    const p = pen(2, 1);
    p.box(1, 3, 30, 11, '#5a3a22', '#3e2616').rect(3, 5, 14, 7, '#e8dcb8').line(5, 9, 10, 6, K.blue).line(10, 6, 15, 10, K.red);
    return p.rect(20, 5, 8, 6, K.dark).circle(24, 8, 2, K.greenD).done();
  },
  bollard: () => pen().circle(8, 8, 5, K.black).circle(8, 8, 3.2, K.dark).px(7, 7, K.grey).done(),
  rope_coil: () => pen().ring(8, 8, 6, 1.4, K.tan).ring(8, 8, 4, 1.4, '#c4a070').ring(8, 8, 2, 1.2, K.tan).done(),
  anchor: () => {
    const p = pen();
    p.ring(8, 3, 2, 1, K.dark).rect(7, 4, 2, 9, K.dark).rect(4, 6, 8, 1, K.dark);
    return p.line(2, 10, 7, 13, K.dark).line(14, 10, 9, 13, K.dark).px(2, 9, K.dark).px(14, 9, K.dark).done();
  },
  buoy: () => pen().circle(8, 9, 5.5, K.red).rect(3, 8, 11, 2, K.white).rect(7, 2, 2, 3, K.dark).done(),
  fish_crate: () => {
    const p = pen();
    p.box(1, 3, 14, 11, K.woodL, K.wood).rect(2, 4, 12, 9, K.ice);
    for (const y of [6, 10]) p.ellipse(8, y, 4, 1.3, K.steel).px(12, y, K.steelD);
    return p.done();
  },
  lobster_trap: () => {
    const p = pen();
    p.rect(2, 3, 12, 10, K.wood);
    for (let x = 3; x < 14; x += 2) p.rect(x, 4, 1, 8, K.tan);
    return p.rect(3, 7, 10, 1, K.tan).circle(8, 8, 1.4, K.red).done();
  },
  net_pile: () => {
    const p = pen();
    p.ellipse(8, 9, 6.5, 5, K.greenD);
    for (let i = 3; i < 14; i += 2) p.line(i, 5, i + 2, 13, K.green);
    return p.circle(5, 7, 1.3, K.orange).circle(11, 11, 1.3, K.orange).done();
  },
  oar: () => pen().line(3, 13, 10, 6, K.woodL).ellipse(11.5, 4.5, 2.5, 2.5, K.wood).rect(2, 13, 2, 2, K.brownD).done(),
};

/** Kenney tiles used as new objects: [sheet, w, h, cells [col, row, dx, dy]]. */
export const NEW_KENNEY: Record<string, ['indoor' | 'city', number, number, [number, number, number, number][]]> = {
  trash_bag: ['city', 1, 1, [[12, 13, 0, 0]]],
  hydrant: ['city', 1, 1, [[15, 14, 0, 0]]],
  bush: ['city', 1, 1, [[31, 13, 0, 0]]],
  pine_tree: ['city', 1, 2, [[33, 10, 0, 0], [33, 11, 0, 1]]],
  car: ['city', 2, 2, [[31, 18, 0, 0], [32, 18, 1, 0], [31, 19, 0, 1], [32, 19, 1, 1]]],
  candelabra: ['indoor', 1, 1, [[20, 0, 0, 0]]],
};

// New floors, drawn in code: [base, accent].
export const NEW_FLOORS: Record<string, (pen: Pen) => void> = {
  checker: p => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.px(x, y, ((x >> 3) + (y >> 3)) % 2 ? '#b8c2cc' : '#efe8d8'); },
  freezer: p => { p.rect(0, 0, 16, 16, '#7e939e'); for (let i = 0; i < 16; i += 4) p.rect(i, 0, 1, 16, '#718690'); p.px(5, 9, '#a8bcc6').px(13, 3, '#a8bcc6'); },
  asphalt: p => { p.rect(0, 0, 16, 16, '#55585e'); for (const [x, y] of [[3, 4], [11, 2], [7, 12], [14, 9], [1, 13]]) p.px(x, y, '#6a6d74'); },
  dirt: p => { p.rect(0, 0, 16, 16, '#9a7650'); for (const [x, y] of [[2, 3], [10, 6], [6, 12], [13, 13], [4, 8]]) p.px(x, y, '#82603e'); },
  sand: p => { p.rect(0, 0, 16, 16, '#e2cc96'); for (const [x, y] of [[3, 5], [12, 3], [8, 11], [14, 14]]) p.px(x, y, '#cdb47c'); },
  water: p => { p.rect(0, 0, 16, 16, '#3f8fc4'); p.rect(2, 4, 5, 1, '#6cb0dc').rect(9, 11, 5, 1, '#6cb0dc'); },
  darkwood: p => { p.rect(0, 0, 16, 16, '#5a3a22'); for (const y of [3, 7, 11, 15]) p.rect(0, y, 16, 1, '#4a2e1a'); p.rect(5, 0, 1, 3, '#4a2e1a').rect(11, 4, 1, 3, '#4a2e1a').rect(3, 8, 1, 3, '#4a2e1a').rect(9, 12, 1, 3, '#4a2e1a'); },
  marble: p => { p.rect(0, 0, 16, 16, '#ece6da'); p.line(0, 3, 6, 9, '#d6ccbc').line(9, 0, 15, 7, '#d6ccbc'); p.rect(0, 15, 16, 1, '#d6ccbc').rect(15, 0, 1, 16, '#d6ccbc'); },
  rubber: p => { p.rect(0, 0, 16, 16, '#3a3d42'); for (const [x, y] of [[2, 2], [9, 5], [5, 11], [13, 13]]) p.px(x, y, '#5a8ac0'); },
  pooltile: p => { p.rect(0, 0, 16, 16, '#d8eef4'); p.rect(0, 7, 16, 1, '#b8d8e2').rect(7, 0, 1, 16, '#b8d8e2').rect(0, 15, 16, 1, '#b8d8e2').rect(15, 0, 1, 16, '#b8d8e2'); },
  officecarpet: p => { p.rect(0, 0, 16, 16, '#7a8088'); for (let y = 0; y < 16; y += 2) for (let x = (y >> 1) % 2; x < 16; x += 2) p.px(x, y, '#727880'); },
  hosptile: p => { p.rect(0, 0, 16, 16, '#eef2f2'); p.rect(0, 15, 16, 1, '#d4dcdc').rect(15, 0, 1, 16, '#d4dcdc').px(4, 6, '#c8d8e0').px(10, 11, '#c8d8e0'); },
  redcarpet: p => { p.rect(0, 0, 16, 16, '#8a2a2e'); for (const [x, y] of [[3, 3], [11, 11], [11, 3], [3, 11]]) p.rect(x, y, 2, 2, '#b8862e'); },
  deck: p => { p.rect(0, 0, 16, 16, '#8a8f96'); for (let y = 2; y < 16; y += 4) for (let x = (y % 8 === 2 ? 1 : 3); x < 16; x += 4) p.rect(x, y, 2, 1, '#a8adb4'); },
  planks: p => { p.rect(0, 0, 16, 16, '#a8794a'); for (const x of [0, 4, 8, 12]) p.rect(x, 0, 1, 16, '#7e5a34'); p.px(2, 5, '#7e5a34').px(10, 12, '#7e5a34'); },
};

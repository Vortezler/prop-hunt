import Phaser from 'phaser';
import { PROP_TYPES } from '../../maps/props';

export const FLOOR_KEYS: Record<string, string> = {
  '.': 'floor-wood', ',': 'floor-tile', '_': 'floor-carpet', '"': 'floor-grass',
  ':': 'floor-concrete', '=': 'floor-lino', '~': 'floor-rug', '#': 'floor-wall',
  '+': 'floor-checker', 'i': 'floor-freezer', '^': 'floor-asphalt', '%': 'floor-dirt', 's': 'floor-sand',
  'w': 'floor-water', '$': 'floor-darkwood', '*': 'floor-marble', '&': 'floor-rubber', 'p': 'floor-pooltile',
  'o': 'floor-officecarpet', 'h': 'floor-hosptile', 'r': 'floor-redcarpet', 'd': 'floor-deck', 'k': 'floor-planks',
};

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    // One sprite sheet with every prop, floor, character and the pistol (see scripts/make-sprites.ts).
    const base = import.meta.env.BASE_URL + 'assets/';
    this.load.image('sprites', base + 'sprites.png');
    this.load.json('sprite-frames', base + 'sprites.json');
  }

  create() {
    // Cut the sheet into one texture per sprite, under the keys the scenes use ('prop-chair', 'floor-wood', ...).
    const sheet = this.textures.get('sprites').getSourceImage() as HTMLImageElement;
    const frames = this.cache.json.get('sprite-frames') as Record<string, [number, number, number, number]>;
    for (const [key, [x, y, w, h]] of Object.entries(frames)) {
      const tex = this.textures.createCanvas(key, w, h)!;
      tex.context.drawImage(sheet, x, y, w, h, 0, 0, w, h);
      tex.refresh();
    }
    const missing = PROP_TYPES.filter(t => !frames['prop-' + t.id]).map(t => t.id);
    if (missing.length) console.warn('No sprite for', missing.join(', '));

    // The knife (Knife mode) is drawn here: a grey blade and a brown handle, 16 x 6 like the pistol art.
    const g = this.make.graphics({}, false);
    g.fillStyle(0x5a3a22).fillRect(0, 2, 6, 3);
    g.fillStyle(0x2b2b2b).fillRect(6, 1, 1, 5);
    g.fillStyle(0xd8dde3).fillRect(7, 2, 8, 2).fillTriangle(15, 2, 15, 4, 16, 3);
    g.fillStyle(0xffffff).fillRect(7, 2, 8, 1);
    g.generateTexture('knife', 16, 6);
    g.destroy();
    this.game.events.emit('booted');
    this.scene.start('Setup');
  }
}

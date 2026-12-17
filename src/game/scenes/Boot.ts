import Phaser from 'phaser';
import { PROP_TYPES } from '../../maps/props';

export const FLOOR_KEYS: Record<string, string> = {
  '.': 'floor-wood', ',': 'floor-tile', '_': 'floor-carpet', '"': 'floor-grass',
  ':': 'floor-concrete', '=': 'floor-lino', '~': 'floor-rug', '#': 'floor-wall',
};

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    const base = import.meta.env.BASE_URL + 'assets/';
    for (const type of PROP_TYPES) this.load.image('prop-' + type.id, base + 'props/' + type.id + '.png');
    for (const name of ['wood', 'tile', 'carpet', 'grass', 'concrete', 'lino', 'rug', 'wall']) {
      this.load.image('floor-' + name, base + 'floors/' + name + '.png');
    }
    for (let i = 0; i < 6; i++) this.load.image('player' + i, base + 'chars/player' + i + '.png');
    this.load.image('pistol', base + 'pistol.png');
  }

  create() {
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

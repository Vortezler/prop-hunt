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
    this.game.events.emit('booted');
    this.scene.start('Setup');
  }
}

import Phaser from 'phaser';

/** Background behind the DOM setup panel. The panel itself lives in hud.ts. */
export class Setup extends Phaser.Scene {
  constructor() { super('Setup'); }
  create() {
    this.cameras.main.setBackgroundColor('#1b1d24');
    this.game.events.emit('scene', 'Setup');
  }
}

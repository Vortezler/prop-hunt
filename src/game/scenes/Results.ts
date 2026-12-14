import Phaser from 'phaser';

/** Background behind the DOM results panel. The panel itself lives in hud.ts. */
export class Results extends Phaser.Scene {
  constructor() { super('Results'); }
  create() {
    this.cameras.main.setBackgroundColor('#1b1d24');
    this.game.events.emit('scene', 'Results');
  }
}

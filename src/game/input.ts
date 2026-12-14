// Keyboard state for WASD/arrows plus one-shot actions. Works inside the hub
// iframe once it has focus; keys are released when focus leaves.

export class Keys {
  up = false; down = false; left = false; right = false;
  private pressed = new Set<string>();
  scoreboard = false;
  private handlers: [string, EventListener][] = [];

  constructor() {
    const set = (e: KeyboardEvent, on: boolean) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'BUTTON') && e.key !== 'Tab') return;
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': this.up = on; break;
        case 'KeyS': case 'ArrowDown': this.down = on; break;
        case 'KeyA': case 'ArrowLeft': this.left = on; break;
        case 'KeyD': case 'ArrowRight': this.right = on; break;
        case 'Tab': this.scoreboard = on; break;
        default:
          if (on && !e.repeat) this.pressed.add(e.code);
          return;
      }
      if (e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
    };
    this.listen('keydown', e => set(e as KeyboardEvent, true));
    this.listen('keyup', e => set(e as KeyboardEvent, false));
    this.listen('blur', () => this.release());
    this.listen('visibilitychange', () => document.hidden && this.release());
  }

  private listen(type: string, fn: EventListener) {
    const target = type === 'visibilitychange' ? document : window;
    target.addEventListener(type, fn);
    this.handlers.push([type, fn]);
  }

  release() {
    this.up = this.down = this.left = this.right = this.scoreboard = false;
    this.pressed.clear();
  }

  /** True once per key press. */
  take(code: string) {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  destroy() {
    for (const [type, fn] of this.handlers) (type === 'visibilitychange' ? document : window).removeEventListener(type, fn);
  }
}

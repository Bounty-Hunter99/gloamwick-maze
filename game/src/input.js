// Keyboard and mouse, translated into intentions the game loop consumes:
// a held direction, a clicked destination cell, and one-shot commands.

export class Input {
  constructor(canvas, view) {
    this.held = new Set();
    this.lastDirection = null;
    this.clickCell = null;
    this.hoverPoint = null;
    this.commands = [];
    this.dash = false;
    const keyDirs = {
      ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
      ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
      ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
      ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
    };
    window.addEventListener('keydown', (event) => {
      if (keyDirs[event.code]) {
        this.held.add(event.code);
        this.lastDirection = keyDirs[event.code];
        event.preventDefault();
      }
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.dash = true;
      if (event.code === 'Enter' || event.code === 'Space') this.commands.push('confirm');
      if (event.code === 'KeyP' || event.code === 'Escape') this.commands.push('pause');
      if (event.code === 'KeyM') this.commands.push('mute');
      if (event.code === 'KeyR') this.commands.push('restart');
      if (event.code === 'KeyV') this.commands.push('view');
      if (event.code === 'KeyT') this.commands.push('trial');
      if (event.code === 'KeyY') this.commands.push('daily');
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.dash = false;
      const still = [...this.held].map((code) => keyDirs[code]).filter(Boolean);
      this.lastDirection = still.length ? still[still.length - 1] : null;
    });
    const toView = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * view.width,
        y: ((event.clientY - rect.top) / rect.height) * view.height,
      };
    };
    canvas.addEventListener('pointermove', (event) => { this.hoverPoint = toView(event); });
    canvas.addEventListener('pointerdown', (event) => {
      this.clickPoint = toView(event);
      this.commands.push('click');
    });
  }

  takeCommands() {
    const commands = this.commands;
    this.commands = [];
    return commands;
  }
}

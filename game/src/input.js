// Keyboard and mouse input: mouse (or A/D) sets the line, Q/E or the wheel
// sets the handle, holding mouse / Space charges the weight, and holding
// Space or the mouse while the stone slides sweeps the ice.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouseX = 0.5;       // normalised 0..1 across the canvas
    this.mouseY = 0.5;
    this.mouseDown = false;
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, cleared each frame
    this.wheelSteps = 0;

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - rect.left) / rect.width;
      this.mouseY = (e.clientY - rect.top) / rect.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouseDown = true; this.pressed.add('mouse'); }
    });
    window.addEventListener('mouseup', () => { this.mouseDown = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelSteps += Math.sign(e.deltaY);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (!this.keys.has(key)) this.pressed.add(key);
      this.keys.add(key);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  down(...keys) {
    return keys.some((k) => this.keys.has(k));
  }

  wasPressed(...keys) {
    return keys.some((k) => this.pressed.has(k));
  }

  get charging() {
    return this.mouseDown || this.keys.has(' ');
  }

  endFrame() {
    this.pressed.clear();
    this.wheelSteps = 0;
  }
}

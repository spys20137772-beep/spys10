// Keyboard/mouse + touch (left joystick, right drag look, buttons)
export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.run = false;
    this.pressed = new Set(); // one-shot actions: flash, use, pause
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.sens = 1;
    this.enabled = false;
    this.locked = false;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyF') this.pressed.add('flash');
      if (e.code === 'KeyE') this.pressed.add('use');
      if (e.code === 'KeyC' || e.code === 'ControlLeft') this.pressed.add('crouch');
      if (e.code === 'KeyG') this.pressed.add('throw');
      if (e.code === 'Escape' || e.code === 'KeyP') this.pressed.add('pause');
      if (e.code.startsWith('Digit')) this.pressed.add('debug' + e.code.slice(5));
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && this.enabled && !this.touch) this.pressed.add('unlocked');
    });
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.look.x += e.movementX * 0.0022 * this.sens;
      this.look.y += e.movementY * 0.0022 * this.sens;
    });
    addEventListener('mousedown', (e) => { if (this.locked && e.button === 2) this.pressed.add('flash'); });

    if (this.touch) this.#setupTouch(ui);
  }
  lock() {
    if (this.touch) return;
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  unlock() { try { document.exitPointerLock(); } catch (e) {} }

  #setupTouch(ui) {
    const stick = ui.stick, knob = ui.knob;
    let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0;
    const R = 56;
    const zone = ui.touchZone;
    zone.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && stickId === null) {
          stickId = t.identifier; sx = t.clientX; sy = t.clientY;
          stick.style.left = sx - 70 + 'px'; stick.style.top = sy - 70 + 'px'; stick.style.opacity = 0.55;
        } else if (lookId === null) {
          lookId = t.identifier; lx = t.clientX; ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy;
          const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
          knob.style.transform = `translate(${dx}px,${dy}px)`;
          this.move.x = dx / R; this.move.y = -dy / R;
        } else if (t.identifier === lookId) {
          this.look.x += (t.clientX - lx) * 0.0055 * this.sens;
          this.look.y += (t.clientY - ly) * 0.0055 * this.sens;
          lx = t.clientX; ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.move.x = this.move.y = 0; knob.style.transform = ''; stick.style.opacity = 0.25; }
        if (t.identifier === lookId) lookId = null;
      }
    };
    zone.addEventListener('touchend', end); zone.addEventListener('touchcancel', end);
    const btn = (el, fn, up) => {
      el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); fn(); }, { passive: false });
      el.addEventListener('touchend', (e) => { e.preventDefault(); el.classList.remove('on'); up && up(); }, { passive: false });
    };
    btn(ui.bFlash, () => this.pressed.add('flash'));
    btn(ui.bUse, () => { this.pressed.add('use'); this.useHeld = true; }, () => { this.useHeld = false; });
    btn(ui.bRun, () => { this.run = true; }, () => { this.run = false; });
    btn(ui.bPause, () => this.pressed.add('pause'));
    btn(ui.bCrouch, () => this.pressed.add('crouch'));
    btn(ui.bThrow, () => this.pressed.add('throw'));
    btn(ui.bBreath, () => { this.holdBreath = true; }, () => { this.holdBreath = false; });
  }

  frame() {
    if (!this.touch) {
      let x = 0, y = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      const l = Math.hypot(x, y) || 1;
      this.move.x = x / l; this.move.y = y / l;
      this.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      this.holdBreath = this.keys.has('Space');
      this.useHeld = this.keys.has('KeyE');
    }
    const look = { x: this.look.x, y: this.look.y };
    this.look.x = this.look.y = 0;
    const pressed = this.pressed; this.pressed = new Set();
    return { move: this.move, look, run: this.run, pressed, breath: !!this.holdBreath, holdUse: !!this.useHeld };
  }
}

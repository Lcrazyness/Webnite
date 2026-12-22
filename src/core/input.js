// Keyboard, mouse and controller, turned into player commands.
import { emptyCommand } from '../../shared/rules/player.js';
import { settings } from './settings.js';

const KEYS = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', KeyC: 'crouch', KeyQ: 'grapple', KeyV: 'shoulder', Escape: 'pause', F3: 'debug', KeyR: 'reload', KeyT: 'reset',
};
const PAD = { jump: 0, crouch: 1, grapple: 4, reload: 2, fire: 7, aim: 6, pause: 9, sprint: 10, shoulder: 13 };
const LOOK = 0.0022, PAD_LOOK = 3.2, DEAD = 0.16;

export class Input {
  /** @param {HTMLElement} surface Element that captures the mouse. @param {(action: string) => void} onAction */
  constructor(surface, onAction) {
    Object.assign(this, { surface, onAction, held: new Set(), taps: new Set(), toggles: { crouch: false, aim: false }, active: false, dragging: false, locked: false, padBefore: new Set(), padSprint: false });
    this.command = emptyCommand();
    this.lookX = this.lookY = this.lockedAt = 0;
    addEventListener('keydown', (e) => this.#key(e, true));
    addEventListener('keyup', (e) => this.#key(e, false));
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      // Browsers can report one huge jump as the mouse is captured.
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300 || performance.now() - this.lockedAt < 120) return;
      if (this.active && (this.locked || this.dragging)) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    surface.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      // Without pointer lock (some embedded pages refuse it) holding a button looks around.
      if (!this.locked) { this.dragging = true; this.capture(); }
      if (e.button === 0) this.#press('fire');
      if (e.button === 2) this.#press('aim');
    });
    addEventListener('mouseup', (e) => { this.dragging = false; if (e.button === 0) this.held.delete('fire'); if (e.button === 2) this.held.delete('aim'); });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === surface;
      this.lockedAt = performance.now();
      if (was && !this.locked && this.active) this.onAction('pause');
    });
  }

  /** Ask for the mouse. Safe to call where the browser says no. */
  capture() {
    try {
      const asked = this.surface.requestPointerLock?.({ unadjustedMovement: true });
      asked?.catch?.(() => this.surface.requestPointerLock?.()?.catch?.(() => {}));
    } catch { /* Drag to look still works. */ }
  }

  release() {
    this.held.clear(); this.taps.clear();
    this.dragging = this.padSprint = false;
    this.toggles.crouch = this.toggles.aim = false;
  }

  setActive(on) {
    this.active = on;
    this.release();
    if (on) this.capture(); else if (this.locked) document.exitPointerLock();
  }

  #key(e, down) {
    const action = KEYS[e.code];
    if (!action || (e.target instanceof HTMLElement && e.target.matches('input, select') && action !== 'pause' && action !== 'debug')) return;
    if (this.active || action === 'debug') e.preventDefault();
    if (!down) { this.held.delete(action); return; }
    if (e.repeat) return;
    if (action === 'debug' || action === 'pause') { this.onAction(action); return; }
    if (this.active) this.#press(action);
  }

  #press(action) {
    if (action === 'shoulder' || action === 'reset') { this.onAction(action); return; }
    if ((action === 'crouch' && settings.toggleCrouch) || (action === 'aim' && settings.toggleAim)) this.toggles[action] = !this.toggles[action];
    this.held.add(action);
    this.taps.add(action);
  }

  /** Look movement since last asked, in radians. Call once per frame. */
  takeLook(dt, aiming) {
    const speed = aiming ? settings.aimSensitivity : settings.sensitivity, flip = settings.invertLook ? -1 : 1;
    const look = { x: this.lookX * LOOK * speed, y: this.lookY * LOOK * speed * flip };
    this.lookX = this.lookY = 0;
    const pad = this.#pad();
    if (pad) {
      const curve = (v) => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)) ** 1.7);
      look.x += curve(pad.axes[2] ?? 0) * PAD_LOOK * speed * dt;
      look.y += curve(pad.axes[3] ?? 0) * PAD_LOOK * 0.7 * speed * flip * dt;
    }
    return look;
  }

  #pad() { return navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null; }

  /** Controller buttons that act once. Call once per frame, menus included. */
  pollPad() {
    const pad = this.#pad();
    if (!pad) return;
    for (const [action, index] of Object.entries(PAD)) {
      const down = pad.buttons[index]?.pressed, was = this.padBefore.has(action);
      if (down && !was) {
        this.padBefore.add(action);
        if (action === 'pause') this.onAction('pause');
        else if (this.active) { if (action === 'sprint') this.padSprint = true; else this.#press(action); }
      } else if (!down && was) { this.padBefore.delete(action); this.held.delete(action); }
    }
  }

  /** The command for one simulation step. A quick tap always lasts at least one step. */
  sample(yaw, pitch) {
    const c = this.command, on = (a) => this.held.has(a) || this.taps.has(a);
    c.moveX = c.moveZ = 0;
    if (this.active) {
      c.moveX = (on('right') ? 1 : 0) - (on('left') ? 1 : 0);
      c.moveZ = (on('forward') ? 1 : 0) - (on('back') ? 1 : 0);
      const pad = this.#pad();
      if (pad) {
        const [x, y] = pad.axes, l = Math.hypot(x, y);
        if (l > DEAD) { const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l; c.moveX = x * k; c.moveZ = -y * k; }
        else if (!c.moveX && !c.moveZ) this.padSprint = false;
      }
    }
    c.jump = on('jump');
    c.sprint = on('sprint') || this.padSprint;
    c.grapple = on('grapple');
    c.fire = on('fire');
    c.reload = on('reload');
    c.crouch = settings.toggleCrouch ? this.toggles.crouch : on('crouch');
    c.aim = settings.toggleAim ? this.toggles.aim : on('aim');
    if (settings.toggleCrouch && (c.jump || c.sprint) && !this.taps.has('crouch')) this.toggles.crouch = c.crouch = false;
    c.yaw = yaw; c.pitch = pitch;
    this.taps.clear();
    return c;
  }
}

// Keyboard, mouse and controller, turned into player commands and one-off actions.
import { emptyCommand } from '../../shared/rules/player.js';
import { device } from './device.js';
import { ACTIONS, keyOf, settings } from './settings.js';

/** Held for as long as the key is down. Everything else happens once per press. */
const HOLD = new Set(['forward', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'reload', 'use', 'grapple', 'fire', 'aim']);
const FIXED = { Escape: 'pause', F3: 'debug', ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'sprint' };
const PAD = { 0: 'jump', 1: 'crouch', 2: 'reload', 3: 'slot0', 4: 'previous', 5: 'next', 6: 'aim', 7: 'fire', 8: 'map', 9: 'pause', 10: 'sprint', 11: 'shoulder', 12: 'bag', 13: 'emote', 14: 'material', 15: 'build' };
const LOOK = 0.0022, PAD_LOOK = 3.2, DEAD = 0.16;

export class Input {
  /** @param {HTMLElement} surface Element that captures the mouse. @param {(action: string) => void} onAction */
  constructor(surface, onAction) {
    Object.assign(this, { surface, onAction, held: new Set(), taps: new Set(), toggles: { crouch: false, aim: false, sprint: false }, active: false, frozen: false, dragging: false, locked: false, padBefore: new Set(), padSprint: false, usingPad: false });
    this.command = emptyCommand();
    this.command.use = false;
    /** The on-screen stick: x right, z forward, each -1 to 1. */
    this.stick = { x: 0, z: 0, sprint: false };
    this.lookX = this.lookY = this.lockedAt = 0;
    this.rebind();
    addEventListener('keydown', (e) => this.#key(e, true));
    addEventListener('keyup', (e) => this.#key(e, false));
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      // Browsers can report one huge jump as the mouse is captured.
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300 || performance.now() - this.lockedAt < 120) return;
      if (this.active && !this.frozen && (this.locked || this.dragging)) { this.lookX += e.movementX; this.lookY += e.movementY; this.usingPad = false; }
    });
    surface.addEventListener('mousedown', (e) => {
      if (!this.active || this.frozen) return;
      // Without pointer lock (some embedded pages refuse it) holding a button looks around.
      if (!this.locked) { this.dragging = true; this.capture(); }
      if (e.button === 0) this.#press('fire'); else if (e.button === 2) { this.#press('aim'); this.onAction('second'); } else for (const a of this.codes.get(`Mouse${e.button}`) ?? (e.button === 1 ? ['ping'] : [])) this.#start(a);
      if (e.button === 1) e.preventDefault();
    });
    addEventListener('mouseup', (e) => { this.dragging = false; if (e.button === 0) this.held.delete('fire'); if (e.button === 2) this.held.delete('aim'); });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.active && !this.frozen && Math.abs(e.deltaY) > 1) this.onAction(e.deltaY > 0 ? 'next' : 'previous'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === surface;
      this.lockedAt = performance.now();
      if (was && !this.locked && this.active && !this.frozen) this.onAction('pause');
    });
  }

  /** Read the key settings again. */
  rebind() {
    this.codes = new Map(Object.entries(FIXED).map(([k, a]) => [k, [a]]));
    for (const a in ACTIONS) { const k = keyOf(a); this.codes.set(k, [...(this.codes.get(k) ?? []), a]); }
  }

  /** Ask for the mouse. Safe to call where the browser says no. */
  capture() {
    if (device.touch) return;
    try {
      const asked = this.surface.requestPointerLock?.({ unadjustedMovement: true });
      asked?.catch?.(() => this.surface.requestPointerLock?.()?.catch?.(() => {}));
    } catch { /* Drag to look still works. */ }
  }

  release() {
    this.held.clear(); this.taps.clear();
    Object.assign(this.stick, { x: 0, z: 0, sprint: false });
    this.dragging = this.padSprint = false;
    this.toggles.crouch = this.toggles.aim = this.toggles.sprint = false;
  }

  setActive(on) {
    this.active = on; this.frozen = false;
    this.release();
    if (on) this.capture(); else if (this.locked) document.exitPointerLock();
  }

  /** Free the mouse for the map or inventory while the match goes on. Moving still works. */
  freeze(on) {
    if (this.frozen === on) return;
    this.frozen = on;
    this.held.delete('fire'); this.held.delete('aim');
    if (on) { if (this.locked) document.exitPointerLock(); } else this.capture();
  }

  /** For on-screen buttons. */
  press(action) { if (this.active && !this.frozen) { this.held.add(action); this.taps.add(action); } }
  lift(action) { this.held.delete(action); }
  addLook(x, y) { if (this.active && !this.frozen) { this.lookX += x; this.lookY += y; this.usingPad = false; } }

  #start(action) { if (HOLD.has(action)) this.#press(action); else this.onAction(action); }

  #key(e, down) {
    const actions = this.codes.get(e.code);
    if (!actions || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return;
    if (this.active || e.code === 'F3') e.preventDefault();
    for (const action of actions) {
      if (!down) { this.held.delete(action); continue; }
      if (e.repeat) continue;
      if (action === 'pause' || action === 'debug') this.onAction(action); else if (this.active) this.#start(action);
    }
  }

  #press(action) {
    this.held.add(action); this.taps.add(action);
    if (action in this.toggles) this.toggles[action] = !this.toggles[action];
  }

  /** Look movement since last asked, in radians. */
  takeLook(dt, aiming, scoped = false) {
    const speed = settings.sensitivity * (scoped && aiming ? settings.scopeSensitivity : aiming ? settings.aimSensitivity : 1), flip = settings.invertLook ? -1 : 1;
    const look = { x: this.lookX * LOOK * speed, y: this.lookY * LOOK * speed * flip };
    this.lookX = this.lookY = 0;
    const pad = this.active && !this.frozen ? this.#pad() : null;
    if (pad) {
      const curve = (v) => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)) ** 1.7);
      look.x += curve(pad.axes[2] ?? 0) * PAD_LOOK * speed * dt;
      look.y += curve(pad.axes[3] ?? 0) * PAD_LOOK * 0.7 * speed * flip * dt;
    }
    return look;
  }

  #pad() { return navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null; }

  /** Controller buttons. Call once per frame, menus included; `onPad` gets presses while no match is running. */
  pollPad(onPad) {
    const pad = this.#pad();
    if (!pad) return;
    for (const [index, action] of Object.entries(PAD)) {
      const down = pad.buttons[index]?.pressed, was = this.padBefore.has(index);
      if (down && !was) {
        this.padBefore.add(index); this.usingPad = true;
        if (!this.active || this.frozen) { onPad?.(Number(index)); continue; }
        if (action === 'sprint') this.padSprint = true; else this.#start(action);
        if (action === 'reload') this.#press('use');
      } else if (!down && was) { this.padBefore.delete(index); this.held.delete(action); if (action === 'reload') this.held.delete('use'); }
    }
  }

  /** The command for one simulation step. A quick tap always lasts at least one step. */
  sample(yaw, pitch) {
    const c = this.command, on = (a) => this.held.has(a) || this.taps.has(a);
    c.moveX = c.moveZ = 0;
    if (this.active) {
      c.moveX = (on('right') ? 1 : 0) - (on('left') ? 1 : 0);
      c.moveZ = (on('forward') ? 1 : 0) - (on('back') ? 1 : 0);
      const { stick } = this;
      if (stick.x || stick.z) { c.moveX = stick.x; c.moveZ = stick.z; }
      const pad = this.#pad();
      if (pad) {
        const [x, y] = pad.axes, l = Math.hypot(x, y);
        if (l > DEAD) { const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l; c.moveX = x * k; c.moveZ = -y * k; }
        else if (!c.moveX && !c.moveZ) this.padSprint = false;
      }
    }
    if (settings.toggleSprint && !c.moveX && !c.moveZ) this.toggles.sprint = false;
    c.jump = on('jump');
    c.sprint = (settings.toggleSprint ? this.toggles.sprint : on('sprint')) || this.padSprint || this.stick.sprint;
    c.grapple = on('grapple');
    c.fire = on('fire');
    c.reload = on('reload');
    c.use = on('use');
    c.crouch = settings.toggleCrouch && !device.touch ? this.toggles.crouch : on('crouch');
    c.aim = settings.toggleAim && !device.touch ? this.toggles.aim : on('aim');
    if (settings.toggleCrouch && (c.jump || c.sprint) && !this.taps.has('crouch')) this.toggles.crouch = c.crouch = false;
    c.yaw = yaw; c.pitch = pitch;
    this.taps.clear();
    return c;
  }
}

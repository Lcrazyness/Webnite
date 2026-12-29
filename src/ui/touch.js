// On-screen controls: a stick under your left thumb, looking and buttons under your right.
import { device } from '../core/device.js';
import { settings } from '../core/settings.js';
import { h, icon } from './dom.js';

/** Finger movement counts for more than mouse movement: a thumb has far less room. */
const LOOK = 3.1, RIM = 0.97;
const PIECES = ['wall', 'ramp', 'floor', 'roof'];

export class TouchControls {
  /** @param {{input: import('../core/input.js').Input, act: (action: string) => void}} app */
  constructor({ input, act }) {
    Object.assign(this, { input, act, stick: null, looks: new Map(), lifts: new Map() });
    const e = this.e = {}, b = (key, action, label, draw, { hold = false, look = false, cls = '' } = {}) => {
      const el = e[key] = h(`div.tb.${key}${cls}`, { role: 'button', tabindex: 0, 'aria-label': label, 'data-touch': key }, draw);
      el.addEventListener('pointerdown', (ev) => this.#down(ev, el, action, hold, look));
      const keyId = `key:${key}`;
      el.addEventListener('keydown', (ev) => {
        if (ev.repeat || (ev.key !== 'Enter' && ev.key !== ' ')) return;
        ev.preventDefault(); ev.stopPropagation();
        this.#down({ pointerType: 'keyboard', button: 0, pointerId: keyId, clientX: 0, clientY: 0, preventDefault() {}, stopPropagation() {} }, el, action, hold, look);
      });
      const release = () => this.#up({ pointerId: keyId });
      el.addEventListener('keyup', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); release(); } });
      el.addEventListener('blur', release);
      return el;
    };
    this.root = h('div#touch', { hidden: true },
      (e.area = h('div.area')), (e.stick = h('div.stick', (e.knob = h('i')), h('span', icon('sprint')))),
      h('div.tools', b('pause', 'pause', 'Pause', icon('pause')), b('bag', 'bag', 'Inventory', icon('bag')), b('emote', 'emote', 'Emotes', icon('smile')), b('ping', 'ping', 'Ping', icon('target'))),
      h('div.right',
        b('fire', 'fire', 'Shoot', icon('bullet'), { hold: true, look: true }), b('aim', 'aim', 'Aim', icon('scope'), { hold: 'switch', look: true }),
        b('jump', 'jump', 'Jump', icon('up'), { hold: true, look: true }), b('crouch', 'crouch', 'Crouch and slide', icon('down'), { hold: 'switch' }),
        b('reload', 'reload', 'Reload', icon('reload'), { hold: true }), b('grapple', 'grapple', 'Grapple', icon('anchor'), { hold: true, look: true }),
        b('build', 'build', 'Build', icon('hammer')), b('turn', 'turn', 'Turn piece', icon('reload')), b('material', 'material', 'Change material', icon('box')), b('edit', 'edit', 'Edit piece', icon('pencil')),
        PIECES.map((p) => b(p, p, p, icon(p), { cls: '.pc' }))));
    document.body.append(this.root, h('div#sideways', icon('phone'), h('b', 'Turn your phone sideways'), h('span', 'The match waits for you')));
    e.area.addEventListener('pointerdown', (ev) => this.#touch(ev));
    // Fingers are followed on the window, so nothing sticks when one slides off a button.
    addEventListener('pointermove', (ev) => this.#move(ev));
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (ev) => this.#up(ev));
    // Without this phones also send made-up mouse clicks, select text and scroll.
    this.root.addEventListener('touchstart', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
    this.root.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  #touch(ev) {
    if (ev.pointerType === 'mouse') return;
    if (!this.stick && ev.clientX < innerWidth * 0.42) {
      const r = this.e.stick.offsetWidth / 2, x = Math.max(r + 6, ev.clientX), y = Math.min(innerHeight - r - 6, Math.max(r + 6, ev.clientY));
      this.stick = { id: ev.pointerId, x, y, r: r * 0.72 };
      this.e.stick.style.translate = `${x - r}px ${y - r}px`; this.e.stick.classList.add('on');
      this.#tilt(ev);
    } else this.looks.set(ev.pointerId, [ev.clientX, ev.clientY]);
  }

  #tilt(ev) {
    const s = this.stick, dx = ev.clientX - s.x, dy = ev.clientY - s.y, d = Math.hypot(dx, dy), k = Math.min(1, d / s.r), a = d ? 1 / d : 0;
    // Pushing past the ring, mostly forward, runs.
    const fast = d > s.r * RIM * 1.25 && -dy * a > 0.5;
    if (fast && !this.input.stick.sprint) this.input.lift('crouch');
    Object.assign(this.input.stick, { x: k < 0.14 ? 0 : dx * a * k, z: k < 0.14 ? 0 : -dy * a * k, sprint: fast });
    this.e.knob.style.translate = `${dx * a * k * s.r}px ${dy * a * k * s.r}px`; this.e.stick.classList.toggle('fast', fast);
  }

  #down(ev, el, action, hold, look) {
    if (ev.pointerType === 'mouse' && ev.button) return;
    ev.preventDefault(); ev.stopPropagation();
    navigator.vibrate?.(8);
    const { input } = this;
    if (look) this.looks.set(ev.pointerId, [ev.clientX, ev.clientY]);
    el.classList.add('down');
    let lift = () => {};
    if (PIECES.includes(action)) {
      // One tap picks the piece and places it; keep holding to go on placing.
      this.act(action);
      const from = performance.now(); input.press('fire');
      lift = () => setTimeout(() => { if (![...this.lifts.values()].some((l) => l.piece)) input.lift('fire'); }, Math.max(0, 180 - (performance.now() - from)));
      lift.piece = true;
    } else if (hold === 'switch') { if (input.held.has(action)) input.lift(action); else input.press(action); } else if (hold) {
      if (action === 'jump') input.lift('crouch');
      const from = performance.now(); input.press(action);
      // A chest takes half a second to open. A tap is enough for that; reviving still has to be held.
      lift = action === 'use' ? () => setTimeout(() => input.lift(action), Math.max(0, 560 - (performance.now() - from))) : () => input.lift(action);
    } else this.act(action);
    const done = () => { el.classList.remove('down'); lift(); }; done.piece = lift.piece;
    this.lifts.set(ev.pointerId, done);
  }

  /** Let another part of the page act like a button that is held, such as the "Open chest" card. */
  bind(el, actionOf) { el.addEventListener('pointerdown', (ev) => { const [action, hold] = actionOf() ?? []; if (action && device.touch) this.#down(ev, el, action, hold, false); }); el.addEventListener('touchstart', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false }); }

  #move(ev) {
    if (this.stick?.id === ev.pointerId) { this.#tilt(ev); return; }
    const at = this.looks.get(ev.pointerId);
    if (!at) return;
    const k = LOOK * settings.touchLook;
    this.input.addLook((ev.clientX - at[0]) * k, (ev.clientY - at[1]) * k * 0.8);
    at[0] = ev.clientX; at[1] = ev.clientY;
  }

  #up(ev) {
    if (this.stick?.id === ev.pointerId) this.#center();
    this.looks.delete(ev.pointerId);
    const done = this.lifts.get(ev.pointerId); this.lifts.delete(ev.pointerId); done?.();
  }
  #center() { this.stick = null; Object.assign(this.input.stick, { x: 0, z: 0, sprint: false }); this.e.stick.classList.remove('on', 'fast'); this.e.stick.style.translate = this.e.knob.style.translate = ''; }

  /** Drop everything, as when the match pauses or a panel opens. */
  clear() { for (const done of this.lifts.values()) done(); this.lifts.clear(); this.looks.clear(); this.#center(); }

  /** @param {{on: boolean, kind: string, build?: string | null, edit?: boolean, canBuild?: boolean, sky?: boolean, riding?: boolean, gun?: boolean, still?: boolean}} s Which buttons make sense now */
  update(s) {
    const on = s.on && device.touch;
    if (this.root.hidden === on) { this.root.hidden = !on; if (!on) this.clear(); }
    if (!on) return;
    const { e, input } = this, building = !!(s.build || s.edit), royale = s.kind === 'royale', free = !s.riding && !s.sky;
    this.root.style.setProperty('--touch', settings.touchSize);
    const put = (key, want) => { if (e[key].hidden === want) e[key].hidden = !want; };
    put('fire', free && (!building || s.edit)); put('aim', free && !building && s.gun); put('reload', free && !building && s.gun); put('crouch', free && !building);
    put('jump', true); put('grapple', s.kind === 'harbor'); put('bag', royale); put('emote', royale || !!s.chat); put('ping', royale);
    put('build', royale && s.canBuild && free); put('turn', !!s.build); put('material', !!s.build); put('edit', royale && s.canBuild && free && building);
    for (const p of PIECES) { put(p, !!s.build); e[p].classList.toggle('on', s.build === p); }
    e.build.classList.toggle('on', building); e.aim.classList.toggle('on', input.held.has('aim')); e.crouch.classList.toggle('on', input.held.has('crouch'));
    for (const [key, on] of [['build', building], ['aim', input.held.has('aim')], ['crouch', input.held.has('crouch')]]) e[key].setAttribute('aria-pressed', String(on));
  }
}

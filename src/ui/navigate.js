// Moving around the menus with arrow keys or a controller.
const seen = (el) => el.offsetParent !== null && !el.disabled && getComputedStyle(el).visibility !== 'hidden';
const root = () => document.querySelector('.modal') ?? document.querySelector('#summary') ?? document.querySelector('#pause:not([hidden])') ?? document.querySelector('#result:not([hidden])') ?? document.querySelector('#matchchat .talk:not([hidden])') ?? document.querySelector('.wheel:not([hidden])') ?? document.querySelector('.bagsheet:not([hidden])') ?? document.querySelector('#lobby:not([hidden])');

/** Focus the closest control in a direction. @returns {boolean} whether something moved */
export function moveFocus(dx, dy) {
  const host = root();
  if (!host) return false;
  const all = [...host.querySelectorAll('button, input, select, [tabindex="0"]')].filter(seen), now = document.activeElement;
  if (!all.includes(now)) { (host.querySelector('[data-first]') ?? all[0])?.focus(); return true; }
  const a = now.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2;
  let best = null, least = Infinity;
  for (const el of all) {
    if (el === now) continue;
    const b = el.getBoundingClientRect(), x = b.x + b.width / 2 - ax, y = b.y + b.height / 2 - ay, along = x * dx + y * dy, across = Math.abs(x * dy) + Math.abs(y * dx);
    if (along < 6) continue;
    const cost = along + across * 2.4;
    if (cost < least) { least = cost; best = el; }
  }
  best?.focus(); best?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return !!best;
}

/** Controller buttons in menus. @returns {string | null} a page-level action */
export function padMenu(button) {
  const step = { 12: [0, -1], 13: [0, 1], 14: [-1, 0], 15: [1, 0] }[button], now = document.activeElement;
  if (step) {
    if (now?.type === 'range' && step[0]) { step[0] > 0 ? now.stepUp() : now.stepDown(); now.dispatchEvent(new Event('input', { bubbles: true })); } else moveFocus(...step);
    return null;
  }
  if (button === 0) { if (root()?.contains(now)) now.click(); else moveFocus(0, 0); return null; }
  return { 1: 'back', 4: 'previous', 5: 'next', 9: 'start' }[button] ?? null;
}

const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => {
  const d = ARROWS[e.key], type = document.activeElement?.type;
  if (!d || !root() || ['text', 'search'].includes(type) || type === 'select-one' || (type === 'range' && d[0])) return;
  if (moveFocus(...d)) e.preventDefault();
});

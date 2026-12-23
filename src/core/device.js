// Whether you play with fingers. Decided at the start, then follows whatever you last used.
const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
export const device = { touch: coarse || (navigator.maxTouchPoints > 1 && /iPad|iPhone|Android|Mobile/i.test(navigator.userAgent)), listeners: new Set() };
/** A phone or tablet, whatever is plugged into it: starts with lighter graphics. */
export const handheld = device.touch;

const show = () => document.documentElement.classList.toggle('touch', device.touch);
function use(touch) { if (device.touch === touch) return; device.touch = touch; show(); for (const f of device.listeners) f(touch); }
show();
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') use(true); else if (e.pointerType === 'mouse' && e.isTrusted) use(false); }, true);
// iPhones zoom on a pinch or a double tap whatever the page asks for.
for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => { if (device.touch) e.preventDefault(); }, { passive: false });

/** Fill the screen and turn it sideways where the browser lets a page do that. Call from a tap. */
export function fillScreen() {
  if (!device.touch || document.fullscreenElement) return;
  const root = document.documentElement, ask = root.requestFullscreen ?? root.webkitRequestFullscreen;
  try { Promise.resolve(ask?.call(root, { navigationUI: 'hide' })).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* The page stays as it is. */ }
}
export const upright = () => innerHeight > innerWidth;

let lamp = null;
/** Keep the screen from switching off while a match runs. */
export async function stayAwake(on) {
  try { if (on && !lamp) { lamp = await navigator.wakeLock?.request('screen') ?? null; lamp?.addEventListener('release', () => { lamp = null; }); } else if (!on) { await lamp?.release(); lamp = null; } } catch { lamp = null; }
}

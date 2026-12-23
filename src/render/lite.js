// Low detail mode: one switch that every material listens to. Shaders are rebuilt without the costly parts rather than skipping them at run time.
const listeners = new Set();
/** `on` is low detail, `high` is high detail. Never both. */
export const lite = { on: false, high: false };

/** Call `change` now if the mode is on, and whenever it changes. Held weakly, so thrown-away materials can go. */
export function onLite(material, change = () => {}) {
  material.userData.lite = change; listeners.add(new WeakRef(material));
  change(lite.on, lite.high);
}
export function setLite(on, high = false) {
  if (lite.on === on && lite.high === high) return;
  lite.on = on; lite.high = high;
  // `dispose` drops the compiled shader. Without it the renderer can bring back an earlier one but not its settings.
  for (const ref of listeners) { const m = ref.deref(); if (m) { m.userData.lite(on, high); m.dispose(); m.needsUpdate = true; } else listeners.delete(ref); }
}

/** Ink outlines draw every person and item twice. They stay on in the menus, where there is time for them. */
const inks = new Set();
let inked = true;
export function onInk(material) { material.visible = inked; inks.add(new WeakRef(material)); }
export function setInk(on) {
  const was = inked;
  if (on !== was) { inked = on; for (const ref of inks) { const m = ref.deref(); if (m) m.visible = on; else inks.delete(ref); } }
  return was;
}

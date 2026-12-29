// Every setting here changes something at once.
import { play, volumes } from '../../core/audio.js';
import { device } from '../../core/device.js';
import { bind, keyName, keyOf, KEYS, resetSettings, saveSettings, settings } from '../../core/settings.js';
import { ask, toast } from '../dialog.js';
import { h } from '../dom.js';

const pct = (v) => `${Math.round(v * 100)}%`, two = (v) => v.toFixed(2);
const GROUPS = {
  Game: [['sensitivity', 'Look speed', 0.2, 3, 0.05, two], ['aimSensitivity', 'Look speed while aiming', 0.2, 3, 0.05, two], ['scopeSensitivity', 'Look speed with a scope', 0.1, 2, 0.05, two], ['invertLook', 'Invert up and down look'], ['toggleSprint', 'Sprint key switches on and off'], ['toggleCrouch', 'Crouch key switches on and off'], ['toggleAim', 'Aim button switches on and off'], ['autoPickup', 'Pick up weapons and healing when a slot is free'], ['damageNumbers', 'Damage numbers'], ['chat', 'Show chat in online duels']],
  Video: [['lowDetail', 'Low detail mode: no grass, textures, shadows or outlines, for less lag'], ['highDetail', 'High detail mode: realistic light, shadows, water and surfaces. Needs a strong graphics card'], ['culling', 'Culling: skip scenery you cannot see, such as things behind hills.'], ['renderDistance', 'Render distance', 1, 5, 1, (v) => ['Very low', 'Low', 'Medium', 'High', 'Epic'][v - 1]], ['fieldOfView', 'Field of view', 60, 100, 1, (v) => `${v}°`], ['resolution', 'Resolution', 0.5, 1, 0.05, pct], ['autoResolution', 'Lower the resolution by itself when the game runs slowly'], ['detail', 'Scenery detail', 0, 2, 1, (v) => ['Low', 'Medium', 'High'][v]], ['shadows', 'Shadows', 0, 2, 1, (v) => ['Off', 'Low', 'High'][v]], ['hudScale', 'HUD size', 0.75, 1.25, 0.05, pct], ['showFps', 'Show frame rate']],
  Audio: [['master', 'Main volume', 0, 1, 0.05, pct], ['effects', 'Effects', 0, 1, 0.05, pct], ['music', 'Lobby music', 0, 1, 0.05, pct], ['interface', 'Menu sounds', 0, 1, 0.05, pct]],
  Accessibility: [['highContrast', 'High contrast: stronger panel borders and control outlines'], ['largeText', 'Larger menu and HUD text'], ['reducedMotion', 'Reduce interface motion'], ['cameraShake', 'Camera dip and shake', 0, 1, 0.1, pct]],
  Touch: [['touchLook', 'Look speed with a finger', 0.3, 2.5, 0.05, two], ['touchSize', 'Button size', 0.75, 1.3, 0.05, pct], ['aimHelp', 'Slow down over an opponent, to help you aim'], ['autoFire', 'Shoot by itself when an opponent is in the crosshair']],
  Controls: null,
};
let tab = 'Game', waiting = null;
const tabs = () => Object.keys(GROUPS).filter((t) => t !== 'Touch' || device.touch);

/** What low detail mode decides for you. */
const OVERRULED = ['detail', 'shadows'];
function field([key, label, min, max, step, show], changed) {
  const out = show && h('output', show(settings[key])), input = h('input', { type: show ? 'range' : 'checkbox', min, max, step, id: `set-${key}` });
  if ((settings.lowDetail || settings.highDetail) && OVERRULED.includes(key)) { input.disabled = true; if (out) out.textContent = settings.lowDetail ? 'Low detail' : 'High detail'; }
  if (show) input.value = settings[key]; else input.checked = settings[key];
  input.addEventListener('input', () => { settings[key] = show ? Number(input.value) : input.checked; if (out) out.textContent = show(settings[key]); if (settings[key] === true && key === 'lowDetail') settings.highDetail = false; if (settings[key] === true && key === 'highDetail') settings.lowDetail = false; saveSettings(); changed(key); });
  return h('label.field', h('span', label), input, out);
}

/** The settings sheet, used by the lobby and the pause screen. */
export function settingsSheet({ refresh, changed, input }) {
  const apply = (key) => { volumes(); changed(); if (key === 'lowDetail' || key === 'highDetail') { refresh(); document.getElementById(`set-${key}`)?.focus(); } };
  const listen = (action) => {
    waiting = action; refresh();
    const stop = (e) => { if (e.type === 'mousedown' && e.button === 0) return; e.preventDefault(); e.stopImmediatePropagation(); removeEventListener('keydown', stop, true); removeEventListener('mousedown', stop, true); waiting = null; const code = e.type === 'mousedown' ? `Mouse${e.button}` : e.code; if (['Escape', 'F3', 'Mouse2'].includes(code)) toast(code === 'Escape' ? 'Key left as it was' : 'That one cannot be changed'); else { bind(action, code); input.rebind(); play('click', { bus: 'interface' }); } refresh(); };
    addEventListener('keydown', stop, true); addEventListener('mousedown', stop, true);
  };
  if (!tabs().includes(tab)) tab = 'Game';
  const body = GROUPS[tab] ? h('div.fields', GROUPS[tab].map((f) => field(f, apply))) : h('div.keys', { 'data-scroll': 'keys' }, Object.entries(KEYS).map(([name, group]) => h('div', h('h2', name), Object.entries(group).map(([a, [, label]]) => h('div.key', h('span', label), h(`button.btn${waiting === a ? '.on' : ''}`, { 'data-action': a, 'aria-label': `${label}: ${keyName(keyOf(a))}. Change`, onclick: () => listen(a) }, waiting === a ? 'Press a key' : keyName(keyOf(a))))))),
    h('div', h('h2', 'Always'), [['Shoot, build, swing', 'Left button'], ['Aim, change material', 'Right button'], ['Ping', 'Middle button'], ['Next item', 'Wheel'], ['Pause', 'Esc']].map(([a, b]) => h('div.key', h('span', a), h('b', b)))),
    h('div', h('h2', 'Controller'), [['Move and look', 'Sticks'], ['Shoot, aim', 'Triggers'], ['Jump', 'A'], ['Crouch', 'B'], ['Reload, use', 'X'], ['Pickaxe', 'Y'], ['Change item', 'Bumpers'], ['Build', 'Right on the pad'], ['Material', 'Left on the pad'], ['Inventory', 'Up on the pad'], ['Emotes', 'Down on the pad'], ['Map', 'View']].map(([a, b]) => h('div.key', h('span', a), h('b', b)))));
  return h('section.sheet.settings', h('header', h('h1', 'Settings'), h('div.tabs', tabs().map((t) => h(`button.btn${tab === t ? '.on' : ''}`, { onclick: () => { tab = t; refresh(); } }, t)))), body,
    h('footer', h('button.btn', { onclick: async () => { if (await ask({ title: 'Reset all settings?', text: 'Every setting and key goes back to how it came. Your level and items stay.', yes: 'Reset' })) { resetSettings(); input.rebind(); apply(); refresh(); } } }, 'Reset to defaults')));
}
export const settingsPage = (ui) => h('div.page.setpage', { 'aria-label': 'Settings' }, settingsSheet(ui));
settingsPage.place = 'hide';

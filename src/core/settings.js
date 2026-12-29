// Player settings and the one save file, kept in the browser when storage is allowed.
import { cleanDuel, freshDuel } from '../../shared/rules/customDuel.js';
import { cleanProfile } from '../../shared/rules/profile.js';
import { handheld } from './device.js';

const KEY = 'webnite.settings', PROFILE = 'webnite.profile', OLD = 'webnite.progress';

/** Every action and its default key. Actions in different groups may share a key. */
export const KEYS = {
  Move: { forward: ['KeyW', 'Move forward'], back: ['KeyS', 'Move back'], left: ['KeyA', 'Move left'], right: ['KeyD', 'Move right'], sprint: ['ShiftLeft', 'Sprint'], jump: ['Space', 'Jump, climb, open glider'], crouch: ['KeyC', 'Crouch, slide, dive'] },
  Fight: { reload: ['KeyR', 'Reload'], use: ['KeyE', 'Pick up, open, revive'], slot0: ['Digit1', 'Pickaxe'], slot1: ['Digit2', 'Slot 1'], slot2: ['Digit3', 'Slot 2'], slot3: ['Digit4', 'Slot 3'], slot4: ['Digit5', 'Slot 4'], slot5: ['Digit6', 'Slot 5'], shoulder: ['KeyK', 'Swap shoulder'] },
  Build: { wall: ['KeyQ', 'Wall'], ramp: ['KeyF', 'Ramp'], floor: ['KeyG', 'Floor'], roof: ['KeyV', 'Roof'], turn: ['KeyR', 'Turn piece'], material: ['KeyX', 'Change material'], edit: ['KeyT', 'Edit the piece you look at'] },
  Other: { map: ['KeyM', 'Map'], bag: ['Tab', 'Inventory'], emote: ['KeyB', 'Emote wheel'], chat: ['Enter', 'Chat with friends'], ping: ['Mouse1', 'Ping'], view: ['KeyP', 'Toggle first-person'] },
  'Duel and training': { grapple: ['KeyQ', 'Grapple'], reset: ['KeyT', 'Back to start'] },
};
export const ACTIONS = Object.assign({}, ...Object.values(KEYS));

export const RENDER_DISTANCE_SCALE = [0, 0.35, 0.5, 0.65, 0.82, 1];

const DEFAULTS = {
  start: 'harbor', mode: 'solo', noBuild: false, foe: 'any', duel: freshDuel(), bestSwing: 0, bestDive: 0, fieldOfView: 80, sensitivity: 1, aimSensitivity: 0.7, scopeSensitivity: 0.45, invertLook: false,
  toggleCrouch: false, toggleAim: false, toggleSprint: false, cameraShake: 1, resolution: 1, shadows: handheld ? 1 : 2, showFps: false, hudScale: 1, damageNumbers: true, chat: true, autoPickup: handheld,
  // Phones start light and may lower their own resolution. Everything can be changed.
  detail: handheld ? 1 : 2, lowDetail: false, highDetail: false, culling: true, renderDistance: 5, autoResolution: handheld, touchLook: 1, touchSize: 1, aimHelp: true, autoFire: false,
  highContrast: false, largeText: false, reducedMotion: false,
  master: 0.8, effects: 0.9, music: 0.45, interface: 0.7, keys: {},
};

function read(key) { try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; } }
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Kept for this visit only. */ } }

function clean(saved) {
  const out = structuredClone(DEFAULTS);
  for (const k in DEFAULTS) if (k !== 'keys' && typeof saved[k] === typeof DEFAULTS[k] && !Number.isNaN(saved[k])) out[k] = saved[k];
  out.renderDistance = Math.min(5, Math.max(1, Math.round(out.renderDistance)));
  out.duel = cleanDuel(saved.duel);
  if (out.mode === 'zero') { out.mode = 'solo'; out.noBuild = true; } // Zero Build used to be its own mode.
  if (saved.keys && typeof saved.keys === 'object') for (const a in saved.keys) if (ACTIONS[a] && typeof saved.keys[a] === 'string') out.keys[a] = saved.keys[a];
  if (out.keys.ping === 'KeyP') out.keys.ping = 'Mouse1';
  return out;
}

const savedSettings = read(KEY);
export const settings = clean(savedSettings);
if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
  if (savedSettings.cameraShake === undefined) settings.cameraShake = 0;
  if (savedSettings.reducedMotion === undefined) settings.reducedMotion = true;
}
/** Keep the document classes in step with the saved settings, including the first visit. */
export function applyAccessibility() {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('high-contrast', settings.highContrast);
  document.documentElement.classList.toggle('large-text', settings.largeText);
  document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);
}
applyAccessibility();
export const saveSettings = () => { write(KEY, settings); applyAccessibility(); };
export const keyOf = (action) => settings.keys[action] ?? ACTIONS[action]?.[0];
/** A key's name as printed on it. */
export function keyName(code = '') {
  return { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Enter: 'Enter', Mouse1: 'Middle', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5' }[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ');
}
/** Bind a key. Another action in the same group that used it swaps over. */
export function bind(action, code) {
  const group = Object.values(KEYS).find((g) => g[action]), other = Object.keys(group).find((a) => a !== action && keyOf(a) === code), was = keyOf(action);
  if (other) settings.keys[other] = was;
  settings.keys[action] = code;
  saveSettings();
}
export function resetSettings() { Object.assign(settings, structuredClone(DEFAULTS), { bestSwing: settings.bestSwing, bestDive: settings.bestDive, duel: settings.duel }); saveSettings(); }

/** The save file. Progress from before the battle royale moves in once. */
export function readProfile() { const saved = read(PROFILE); if (!saved.version) saved.progress = read(OLD); return cleanProfile(saved); }
export const writeProfile = (profile) => write(PROFILE, profile);

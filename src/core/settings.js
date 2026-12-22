// Player settings, saved in the browser when storage is allowed.
const KEY = 'webnite.settings';
const DEFAULTS = {
  salvager: 'odile', start: 'harbor', mode: 'casual', foe: 'any', bestSwing: 0, bestDive: 0, fieldOfView: 70, sensitivity: 1, aimSensitivity: 0.7, invertLook: false,
  toggleCrouch: false, toggleAim: false, cameraShake: 1, resolution: 1,
};

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

function clean(saved) {
  const out = { ...DEFAULTS };
  for (const k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k] && !Number.isNaN(saved[k])) out[k] = saved[k];
  return out;
}

export const settings = clean(read());
if (matchMedia('(prefers-reduced-motion: reduce)').matches && read().cameraShake === undefined) settings.cameraShake = 0;

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* The game works without saving. */ }
}

/** Level and rank live beside the settings. A ranked duel left unfinished is remembered. */
const PROGRESS = 'webnite.progress';
export function readProgress() { try { return JSON.parse(localStorage.getItem(PROGRESS)) ?? {}; } catch { return {}; } }
export function writeProgress(progress) { try { localStorage.setItem(PROGRESS, JSON.stringify(progress)); } catch { /* Kept for this visit only. */ } }

// Title, salvager choice, settings and pause.
import { saveSettings, settings } from '../core/settings.js';
import { testGrounds } from '../../shared/world/harbor.js';
import { SALVAGERS } from '../render/salvager.js';

const $ = (id) => document.getElementById(id);
const ABOUT = {
  odile: 'Pearl diver. Quick, dry and cheerful.', bartholomew: 'Lighthouse keeper. Slow to speak, warm once he does.',
  juno: 'Ferry mechanic. Loud and sure of it.', tobin: 'Mapmaker. Soft voice, exact answers.',
};
const FIELDS = [
  ['fieldOfView', 'Field of view', 60, 100, 1, (v) => `${v}\u00b0`],
  ['sensitivity', 'Look speed', 0.2, 3, 0.05, (v) => v.toFixed(2)],
  ['aimSensitivity', 'Look speed while aiming', 0.2, 3, 0.05, (v) => v.toFixed(2)],
  ['cameraShake', 'Camera dip and shake', 0, 1, 0.1, (v) => `${Math.round(v * 100)}%`],
  ['resolution', 'Resolution', 0.5, 1, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['invertLook', 'Invert up and down look'], ['toggleCrouch', 'Crouch key switches on and off'], ['toggleAim', 'Aim button switches on and off'],
];

export class Menu {
  /** @param {{play: () => void, choose: (who: string) => void, place: () => void, change: () => void}} on */
  constructor(on) {
    this.on = on;
    this.started = false;
    for (const [id, name] of Object.entries(SALVAGERS)) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.who = id; b.textContent = name;
      b.addEventListener('click', () => { settings.salvager = id; saveSettings(); this.#mark(); on.choose(id); });
      $('salvagers').append(b);
    }
    for (const [id, { name }] of Object.entries(testGrounds.starts)) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.start = id; b.textContent = name;
      b.addEventListener('click', () => { settings.start = id; saveSettings(); this.#mark(); on.place(); });
      $('starts').append(b);
    }
    for (const f of FIELDS) $('settings').append(this.#field(...f));
    $('play').addEventListener('click', () => on.play());
    this.#mark();
  }

  #mark() {
    for (const b of $('salvagers').children) b.setAttribute('aria-pressed', String(b.dataset.who === settings.salvager));
    for (const b of $('starts').children) b.setAttribute('aria-pressed', String(b.dataset.start === settings.start));
    $('about').textContent = ABOUT[settings.salvager] ?? '';
  }

  #field(key, label, min, max, step, show) {
    const row = document.createElement('label'), input = document.createElement('input'), name = document.createElement('span');
    name.textContent = label;
    row.append(name, input);
    if (show) {
      Object.assign(input, { type: 'range', min, max, step, value: settings[key] });
      const value = document.createElement('output');
      value.textContent = show(settings[key]);
      input.addEventListener('input', () => { settings[key] = Number(input.value); value.textContent = show(settings[key]); saveSettings(); this.on.change(); });
      row.append(value);
    } else {
      Object.assign(input, { type: 'checkbox', checked: settings[key] });
      input.addEventListener('change', () => { settings[key] = input.checked; saveSettings(); this.on.change(); });
    }
    return row;
  }

  progress(k) { $('bar').style.transform = `scaleX(${k})`; $('loading').setAttribute('aria-valuenow', String(Math.round(k * 100))); }

  ready() { $('loading').hidden = true; $('play').hidden = false; $('play').focus(); }

  fail(message) { $('loading').hidden = true; $('problem').hidden = false; $('problem').textContent = message; }

  show(open) {
    $('menu').hidden = !open;
    $('hud').hidden = open;
    if (!open) { this.started = true; $('play').textContent = 'Resume'; $('title-note').textContent = 'Paused'; } else if (this.started) $('play').focus();
  }
}

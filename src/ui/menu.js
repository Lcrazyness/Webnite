// Title, salvager and mode choice, settings and pause.
import { PEOPLE } from '../../shared/ai/persona.js';
import { botSkill, needed, rankOf, tierOf } from '../../shared/rules/progress.js';
import { testGrounds } from '../../shared/world/grounds.js';
import { saveSettings, settings } from '../core/settings.js';
import { SALVAGERS } from '../render/salvager.js';

const $ = (id) => document.getElementById(id);
const ABOUT = {
  odile: 'Pearl diver. Quick, dry and cheerful.', bartholomew: 'Lighthouse keeper. Slow to speak, warm once he does.',
  juno: 'Ferry mechanic. Loud and sure of it.', tobin: 'Mapmaker. Soft voice, exact answers.',
};
export const MODES = { casual: 'Casual duel', ranked: 'Ranked duel', explore: 'Explore' };
const FIELDS = [
  ['fieldOfView', 'Field of view', 60, 100, 1, (v) => `${v}\u00b0`],
  ['sensitivity', 'Look speed', 0.2, 3, 0.05, (v) => v.toFixed(2)],
  ['aimSensitivity', 'Look speed while aiming', 0.2, 3, 0.05, (v) => v.toFixed(2)],
  ['cameraShake', 'Camera dip and shake', 0, 1, 0.1, (v) => `${Math.round(v * 100)}%`],
  ['resolution', 'Resolution', 0.5, 1, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['invertLook', 'Invert up and down look'], ['toggleCrouch', 'Crouch key switches on and off'], ['toggleAim', 'Aim button switches on and off'],
];

/** One row of buttons where exactly one is pressed. */
function choices(host, options, key, changed) {
  for (const [id, name] of options) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = id; b.textContent = name;
    b.addEventListener('click', () => { settings[key] = id; saveSettings(); changed(id); });
    host.append(b);
  }
}

export class Menu {
  /** @param {{play: () => void, leave: () => void, choose: (who: string) => void, place: () => void, change: () => void}} on */
  constructor(on) {
    this.on = on;
    this.started = false;
    this.progress = null;
    choices($('salvagers'), Object.entries(SALVAGERS), 'salvager', (who) => { on.choose(who); this.mark(); });
    choices($('modes'), Object.entries(MODES), 'mode', () => this.mark());
    choices($('starts'), Object.entries(testGrounds.starts).map(([id, s]) => [id, s.name]), 'start', () => { this.mark(); on.place(); });
    $('foe').addEventListener('change', () => { settings.foe = $('foe').value; saveSettings(); this.mark(); });
    for (const f of FIELDS) $('settings').append(this.#field(...f));
    $('play').addEventListener('click', () => on.play());
    $('leave').addEventListener('click', () => on.leave());
    if (!MODES[settings.mode]) settings.mode = 'casual';
    this.mark();
  }

  /** Bring every button and line up to date. */
  mark(progress = this.progress) {
    this.progress = progress;
    for (const [host, key] of [['salvagers', 'salvager'], ['modes', 'mode'], ['starts', 'start']]) for (const b of $(host).children) b.setAttribute('aria-pressed', String(b.dataset.id === settings[key]));
    $('about').textContent = ABOUT[settings.salvager] ?? '';
    const foes = Object.keys(SALVAGERS).filter((w) => w !== settings.salvager);
    if (settings.foe !== 'any' && !foes.includes(settings.foe)) settings.foe = 'any';
    $('foe').replaceChildren(...[['any', 'Surprise me'], ...foes.map((w) => [w, SALVAGERS[w]])].map(([v, t]) => new Option(t, v, false, v === settings.foe)));
    const duel = settings.mode !== 'explore';
    $('duel-setup').hidden = !duel;
    $('explore-setup').hidden = duel;
    if (!progress) return;
    const person = PEOPLE[settings.foe], skill = tierOf(botSkill(progress, settings.mode === 'ranked')), rank = rankOf(progress.points);
    $('foe-about').textContent = `${person ? `${person.style}. ${person.about}` : 'One of the other three, each with their own way of fighting.'} Skill: ${skill}.`;
    if (!this.started) $('title-note').textContent = `Level ${progress.level}, ${progress.xp} of ${needed(progress.level)} XP.  ${rank.name} ${rank.within} of ${rank.size}`;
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

  loading(k) { $('bar').style.transform = `scaleX(${k})`; $('loading').setAttribute('aria-valuenow', String(Math.round(k * 100))); }

  ready() { $('loading').hidden = true; $('play').hidden = false; $('play').focus(); }

  fail(message) { $('loading').hidden = true; $('problem').hidden = false; $('problem').textContent = message; }

  /** Show the menu as a title screen or, once playing, as a pause screen. */
  show(open, leaveCosts = false) {
    $('menu').hidden = !open;
    $('hud').hidden = open;
    $('setup').hidden = this.started;
    $('leave').hidden = !this.started;
    $('leave').textContent = leaveCosts ? 'Leave, and lose this ranked duel' : 'Main menu';
    $('play').textContent = this.started ? 'Resume' : 'Play';
    if (this.started) $('title-note').textContent = 'Paused';
    if (open) { this.mark(); $('play').focus(); }
  }
}

// Turns a skill number and a personality into the numbers a fighter plays by.
import config from '../../config/bots.json' with { type: 'json' };
import { clamp, lerp } from '../sim/math.js';

export const PEOPLE = config.people;

/** A personality with small seeded differences, so no two bots play exactly alike. */
export function createPersona(who, random) {
  const out = { who };
  for (const [name, value] of Object.entries(PEOPLE[who])) out[name] = typeof value === 'number' ? value * (1 + (random() * 2 - 1) * config.vary) : value;
  for (const share of ['nerve', 'cover', 'jump', 'slide', 'flank', 'aims', 'crouch']) out[share] = clamp(out[share], 0, 1);
  return out;
}

/** @param {number} skill 0 to 1 */
export function createAbility(skill) {
  const k = clamp(skill, 0, 1);
  return Object.fromEntries(Object.entries(config.skill).map(([name, [low, high]]) => [name, lerp(low, high, k)]));
}

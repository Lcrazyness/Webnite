// Fills a match with bots whose skill spreads around a level.
import royale from '../../config/royale.json' with { type: 'json' };
import { createAbility, createPersona, PEOPLE } from '../ai/persona.js';
import { clamp } from '../sim/math.js';
import { createRandom } from '../sim/random.js';
import { Bot } from './bot.js';
import { names } from './names.js';

/** @param {(n: number) => object | null} person Online: joins the person who has place `n`, or answers null for a bot. */
export function fillWithBots(match, skill, person = () => null) {
  const random = createRandom(match.seed * 31 + 7), list = names(match.size, random), people = Object.keys(PEOPLE).filter((who) => !PEOPLE[who].hero); // Heroes are too finely made to draw by the dozen.
  while (match.players.length < match.size) {
    if (person(match.players.length)) continue;
    const n = match.players.length, spread = (random() + random() - 1) * 2 * royale.bots.skillSpread * Math.min(1, 0.35 + skill * 1.6), withPerson = !match.mode.objective && match.players.some((p) => !p.brain && p.team === Math.floor(n / match.mode.team)), k = withPerson ? clamp(0.8 + spread, 0.7, 1) : clamp(skill + spread, 0.02, 1); // Your own teammates are always good company.
    let bot;
    const player = match.join(`bot${n}`, list[n], (p, dt) => bot.step(p, dt));
    player.persona = people[Math.floor(random() * people.length)];
    player.look = Math.floor(random() * 1e6);
    bot = new Bot({ match, player, skill: k, ability: createAbility(k), persona: createPersona(player.persona, random), random });
  }
}

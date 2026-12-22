// Runs a duel in the page: puts a bot in the yard, follows the rounds and records the result.
import { Fighter } from '../../shared/ai/fighter.js';
import { createAbility, createPersona } from '../../shared/ai/persona.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { Duel } from '../../shared/rules/duel.js';
import { applyResult, botSkill, tierOf } from '../../shared/rules/progress.js';
import { createRandom } from '../../shared/sim/random.js';
import { yard } from '../../shared/world/yard.js';
import { writeProgress } from '../core/settings.js';

const STILL = emptyCommand();

export class DuelMode {
  /** @param {{sim: object, you: object, foe: object, nav: object, progress: object}} parts Actors for you and the bot. */
  constructor(parts) {
    Object.assign(this, parts, { duel: null, brain: null, ranked: false });
    this.seat = this.sim.actors.get('foe');
    this.seat.active = false;
    this.seat.think = () => this.brain?.step(this.duel.frozen) ?? STILL;
    this.sim.events.on('roundReady', () => this.brain?.reset());
    this.sim.events.on('duelOver', ({ winner }) => this.#finish(winner === 0));
    /** Called with the result once a duel is done. */
    this.onDone = () => {};
  }

  get active() { return !!this.duel; }
  get frozen() { return !!this.duel?.frozen; }

  /** @param {string} who Which salvager to face. */
  start(who, ranked) {
    this.stop();
    this.ranked = ranked;
    this.skill = botSkill(this.progress, ranked);
    this.tier = tierOf(this.skill);
    const random = createRandom((Date.now() ^ (this.progress.wins * 7919 + this.progress.losses)) >>> 0);
    this.persona = createPersona(who, random);
    if (this.foe.who !== who) this.foe.wear(who);
    this.seat.active = true;
    this.brain = new Fighter({ player: this.foe.player, foe: this.you.player, nav: this.nav, events: this.sim.events, ability: createAbility(this.skill), persona: this.persona, random });
    if (ranked) this.#save({ ...this.progress, unfinished: true });
    this.duel = new Duel(this.sim, [this.you.player, this.foe.player], yard);
  }

  step() { this.duel?.step(); }

  #save(progress) { this.progress = progress; writeProgress(progress); }

  #finish(won, left = false) {
    const [mine] = this.duel.stats, score = [...this.duel.score];
    const outcome = applyResult(this.progress, { won, ranked: this.ranked, damage: mine.damage, roundsWon: score[0], roundsLost: score[1] });
    const before = this.progress;
    this.#save({ ...outcome.progress, unfinished: false });
    if (!left) this.onDone({ ...outcome, before, won, score, stats: mine, ranked: this.ranked, who: this.foe.who, tier: this.tier, nextTier: tierOf(botSkill(this.progress, this.ranked)) });
  }

  /** Leave before the end. Only ranked duels count it. */
  forfeit() {
    if (this.duel && this.duel.phase !== 'over' && this.ranked) this.#finish(false, true);
    this.stop();
  }

  stop() {
    this.duel?.cancel();
    this.brain?.dispose();
    this.duel = this.brain = null;
    this.seat.active = false;
  }
}

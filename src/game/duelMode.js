// Runs a duel in the page: puts bots in the yard, follows the rounds and records the result.
import { Fighter } from '../../shared/ai/fighter.js';
import { createAbility, createPersona } from '../../shared/ai/persona.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { gunItem, skillOf } from '../../shared/rules/customDuel.js';
import { Duel } from '../../shared/rules/duel.js';
import { applyCustom, applyResult, botSkill, tierOf } from '../../shared/rules/progress.js';
import { createRandom } from '../../shared/sim/random.js';
import { yard } from '../../shared/world/yard.js';

const STILL = emptyCommand();

export class DuelMode {
  /** @param {{sim: object, you: object, foe: object, addBot: () => object, pickWho: () => string, nav: object, progress: object}} parts Actors for you and the first bot, and a way to make more. */
  constructor(parts) {
    Object.assign(this, parts, { duel: null, ranked: false, custom: null });
    /** Every bot made so far. They are kept and used again. */
    this.bots = [];
    this.#enlist(this.foe);
    this.sim.events.on('roundReady', () => { for (const b of this.playing) b.brain.reset(); });
    this.sim.events.on('duelOver', ({ winner }) => { if (this.duel) this.#finish(winner === 0); });
    /** Called with the result once a duel is done. */
    this.onDone = () => {};
  }

  #enlist(actor) {
    const seat = this.sim.actors.get(actor.player.id), bot = { actor, seat, brain: null };
    seat.active = false; actor.player.body.collider.setEnabled(false);
    seat.think = () => bot.brain?.step(this.duel.frozen) ?? STILL;
    this.bots.push(bot);
    return bot;
  }

  get active() { return !!this.duel; }
  get frozen() { return !!this.duel?.frozen; }
  /** The bots in this duel. */
  get playing() { return this.bots.filter((b) => b.brain); }
  get brain() { return this.bots[0].brain; }
  /** Everyone drawn in this duel, you first. */
  get actors() { return [this.you, ...this.playing.map((b) => b.actor)]; }
  get mates() { return this.actors.filter((a) => a !== this.you && a.player.team === 0); }

  /**
   * @param {string} who Which salvager to face in a one-on-one.
   * @param {null | import('../../shared/rules/customDuel.js').freshDuel} custom The teams of a custom duel.
   */
  start(who, ranked, custom = null) {
    this.stop();
    this.ranked = ranked; this.custom = custom;
    this.skill = botSkill(this.progress, ranked);
    this.tier = tierOf(this.skill);
    const random = createRandom((Date.now() ^ (this.progress.wins * 7919 + this.progress.losses)) >>> 0), { you, sim } = this;
    // The first opponent takes the first seat, so a plain duel uses the same bot every time.
    const roster = custom ? [...custom.foes.map((b) => [b, 1]), ...custom.mates.map((b) => [b, 0])] : [[{ who, skill: 'level', gun: 'rivet' }, 1]];
    const bots = roster.map(([plan, side], i) => ({ ...(this.bots[i] ?? this.#enlist(this.addBot())), i, plan, side })), team = (side) => bots.filter((b) => b.side === side).map((b) => b.actor.player);
    const mine = [you.player, ...team(0)], theirs = team(1);
    you.player.weapon.equip(gunItem(custom?.gun ?? 'rivet'));
    for (const b of bots) {
      const { actor, plan, side } = b, face = plan.who === 'any' ? this.pickWho(random) : plan.who, foes = side ? mine : theirs, persona = createPersona(face, random);
      if (actor.who !== face) actor.wear(face);
      actor.label = null;
      actor.player.weapon.equip(gunItem(plan.gun));
      if (['shotgun', 'smg'].includes(actor.player.weapon.spec.class)) persona.range *= 0.55; // Short guns go in close.
      this.bots[b.i].seat.active = true;
      this.bots[b.i].brain = new Fighter({ player: actor.player, foes, nav: this.nav, events: sim.events, ability: createAbility(skillOf(plan, this.skill)), persona, random });
      if (!b.i) this.persona = persona;
    }
    if (ranked) this.#save({ ...this.progress, unfinished: true });
    this.duel = new Duel(sim, [mine, theirs], yard, custom ? { roundsToWin: custom.rounds, roundSeconds: custom.seconds } : {});
  }

  step() { this.duel?.step(); }

  #save(progress) { this.progress = progress; this.save(progress); }

  #finish(won, left = false) {
    const [mine] = this.duel.stats, score = [...this.duel.score], { ranked, custom } = this;
    const outcome = custom ? applyCustom(this.progress, mine) : applyResult(this.progress, { won, ranked, damage: mine.damage, roundsWon: score[0], roundsLost: score[1] });
    const before = this.progress, sides = this.duel.sides.map((s) => s.length);
    this.#save({ ...outcome.progress, unfinished: false });
    this.record({ mode: custom ? 'custom' : ranked ? 'rankedDuel' : 'casual', won, score, sides, ...mine, seconds: this.duel.seconds, xp: outcome.gained, at: Date.now() });
    if (!left) this.onDone({ ...outcome, before, won, score, stats: mine, ranked, custom: !!custom, sides, who: this.foe.who, tier: this.tier, nextTier: custom ? this.tier : tierOf(botSkill(this.progress, ranked)) });
  }

  /** Leave before the end. Only ranked duels count it. */
  forfeit() {
    if (this.duel && this.duel.phase !== 'over' && this.ranked) this.#finish(false, true);
    this.stop();
  }

  stop() {
    this.duel?.cancel();
    for (const b of this.bots) { b.brain?.dispose(); b.brain = null; b.seat.active = false; b.actor.player.body.collider.setEnabled(false); }
    this.duel = null; this.you.player.team = -1;
  }
}

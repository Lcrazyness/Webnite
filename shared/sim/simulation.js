// The whole game state for one session, stepped at a fixed rate. Used by the page and by tests.
import config from '../../config/movement.json' with { type: 'json' };
import { createPhysics } from '../world/physics.js';
import { Player } from '../rules/player.js';
import { Weapon } from '../rules/weapon.js';
import { Events } from './events.js';
import { createRandom } from './random.js';

export const STEP = 1 / config.stepsPerSecond;

export class Simulation {
  constructor(level, seed = 1) {
    this.level = level;
    this.events = new Events();
    this.world = createPhysics(level);
    /** Sea level in metres. The tide will move this. */
    this.water = { height: level.water ?? -Infinity };
    /** @type {Map<string, {player: Player, think: () => import('../rules/player.js').Command, active: boolean}>} */
    this.actors = new Map();
    this.ticks = 0;
    this.random = createRandom(seed);
    this.byCollider = new Map();
    this.find = (handle) => this.byCollider.get(handle);
  }

  /** @param {() => object} think Supplies one command per step, whoever is in control. */
  add(id, spawn, think) {
    const player = new Player(id, this.world, this.events, spawn, this.water);
    player.others = this.find;
    this.byCollider.set(player.body.collider.handle, player);
    this.actors.set(id, { player, think, active: true });
    return player;
  }

  /** Hand a player a gun. */
  arm(player) { player.weapon = new Weapon(this.world, this.random); }

  step() {
    for (const actor of this.actors.values()) if (actor.active) actor.player.step(actor.think(), STEP);
    this.world.step();
    this.ticks++;
  }
}

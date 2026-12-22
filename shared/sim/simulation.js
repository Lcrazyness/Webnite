// The whole game state for one session, stepped at a fixed rate. Used by the page and by tests.
import config from '../../config/movement.json' with { type: 'json' };
import { createPhysics } from '../world/physics.js';
import { Player } from '../rules/player.js';
import { Events } from './events.js';

export const STEP = 1 / config.stepsPerSecond;

export class Simulation {
  constructor(level) {
    this.level = level;
    this.events = new Events();
    this.world = createPhysics(level);
    /** Sea level in metres. The tide will move this. */
    this.water = { height: level.water ?? -Infinity };
    /** @type {Map<string, {player: Player, think: () => import('../rules/player.js').Command}>} */
    this.actors = new Map();
    this.ticks = 0;
  }

  /** @param {() => object} think Supplies one command per step, whoever is in control. */
  add(id, spawn, think) {
    const player = new Player(id, this.world, this.events, spawn, this.water);
    this.actors.set(id, { player, think });
    return player;
  }

  step() {
    for (const { player, think } of this.actors.values()) player.step(think(), STEP);
    this.world.step();
    this.ticks++;
  }
}

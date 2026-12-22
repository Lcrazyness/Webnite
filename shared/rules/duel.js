// A one-on-one match: countdown, rounds, score and stats. No rendering here.
import config from '../../config/combat.json' with { type: 'json' };
import { STEP } from '../sim/simulation.js';

const rules = config.duel;

export class Duel {
  /**
   * @param {import('../sim/simulation.js').Simulation} sim
   * @param {[import('./player.js').Player, import('./player.js').Player]} players
   * @param {{spawns: Array<{position: number[], yaw: number}>, inside: (p: object) => boolean}} yard
   */
  constructor(sim, players, yard) {
    this.sim = sim;
    this.players = players;
    this.yard = yard;
    this.score = [0, 0];
    this.stats = players.map(() => ({ damage: 0, shots: 0, hits: 0, heads: 0 }));
    this.round = 0;
    this.outside = [0, 0];
    this.stop = sim.events.on('playerHurt', ({ player, from, taken }) => {
      const i = players.indexOf(from);
      if (i >= 0 && player !== from) this.stats[i].damage += taken;
    });
    this.#nextRound();
  }

  #nextRound() {
    this.round++;
    /** @type {'ready'|'fight'|'after'|'over'} */
    this.phase = 'ready';
    this.clock = rules.countdownSeconds;
    this.outside = [0, 0];
    this.players.forEach((p, i) => {
      // Sides swap each round, so neither end is an advantage.
      const { position, yaw } = this.yard.spawns[(i + this.round - 1) % 2];
      p.refresh();
      p.teleport(position, yaw);
    });
    this.sim.events.emit('roundReady', { round: this.round });
  }

  /** Nobody can move or shoot during the countdown. */
  get frozen() { return this.phase === 'ready'; }

  /** @param {number} winner 0, 1, or -1 for a draw */
  #endRound(winner, reason) {
    if (winner >= 0) this.score[winner]++;
    this.players.forEach((p, i) => { for (const k of ['shots', 'hits', 'heads']) this.stats[i][k] += p.weapon[k]; });
    this.phase = 'after';
    this.clock = rules.afterSeconds;
    this.sim.events.emit('roundOver', { winner, reason });
  }

  step() {
    if (this.phase === 'over') return;
    this.clock -= STEP;
    if (this.phase === 'ready') {
      if (this.clock <= 0) { this.phase = 'fight'; this.clock = rules.roundSeconds; this.sim.events.emit('roundStarted', {}); }
      return;
    }
    if (this.phase === 'after') {
      if (this.clock > 0) return;
      if (Math.max(...this.score) >= rules.roundsToWin) {
        this.phase = 'over';
        this.stop();
        this.sim.events.emit('duelOver', { winner: this.score[0] > this.score[1] ? 0 : 1 });
      } else this.#nextRound();
      return;
    }
    const [a, b] = this.players;
    this.players.forEach((p, i) => {
      this.outside[i] = this.yard.inside(p.position) ? 0 : this.outside[i] + STEP;
      if (this.outside[i] > rules.outsideSeconds) p.hurt(1e4, { pierce: true });
    });
    if (!a.alive || !b.alive) this.#endRound(a.alive ? 0 : b.alive ? 1 : -1, 'down');
    else if (this.clock <= 0) {
      const d = a.health.share - b.health.share;
      this.#endRound(Math.abs(d) < 0.01 ? -1 : d > 0 ? 0 : 1, 'time');
    }
  }

  cancel() { this.phase = 'over'; this.stop(); }
}
